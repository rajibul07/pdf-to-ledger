import { claudeExtract } from './claudeExtract.js';
import { toCents } from './money.js';
import { pdfToLines } from './pdfText.js';
import { reconcile } from './reconcile.js';
import { ruleParse } from './ruleParser.js';
import type { Issue, ReconcileResult, Statement } from './types.js';

export interface PipelineResult {
  engine: 'claude' | 'rules';
  statement: Statement;
  check: ReconcileResult;
  crossCheck: Issue[];
  usage?: { input: number; output: number; estCostUsd: number };
}

// Haiku 5.5 list price per million tokens (prompts up to 100k): $0.10 in, $0.50 out.
const PRICE_IN = 0.1 / 1e6;
const PRICE_OUT = 0.5 / 1e6;

export async function processStatement(
  pdf: Uint8Array,
  opts: { engine?: 'auto' | 'claude' | 'rules'; dayFirst?: boolean } = {},
): Promise<PipelineResult> {
  const lines = await pdfToLines(pdf);
  const rules = ruleParse(lines, opts.dayFirst);
  const wantClaude =
    opts.engine === 'claude' || (opts.engine !== 'rules' && Boolean(process.env.ANTHROPIC_API_KEY));

  if (!wantClaude) {
    return { engine: 'rules', statement: rules, check: reconcile(rules), crossCheck: [] };
  }

  const { statement, usage } = await claudeExtract(lines, { dayFirst: opts.dayFirst });
  const crossCheck: Issue[] = [];
  // Two independent readings of the same page should agree. If they don't, a human looks.
  if (rules.transactions.length > 0) {
    if (rules.transactions.length !== statement.transactions.length) {
      crossCheck.push({
        type: 'total_mismatch',
        severity: 'warning',
        row: null,
        message: `Model found ${statement.transactions.length} rows; layout parser found ${rules.transactions.length}.`,
      });
    }
    const sumA = statement.transactions.reduce((s, t) => s + toCents(t.amount), 0);
    const sumB = rules.transactions.reduce((s, t) => s + toCents(t.amount), 0);
    if (sumA !== sumB) {
      crossCheck.push({
        type: 'total_mismatch',
        severity: 'warning',
        row: null,
        message: `Model total ${(sumA / 100).toFixed(2)} differs from layout-parser total ${(sumB / 100).toFixed(2)}.`,
      });
    }
  }
  return {
    engine: 'claude',
    statement,
    check: reconcile(statement),
    crossCheck,
    usage: { ...usage, estCostUsd: usage.input * PRICE_IN + usage.output * PRICE_OUT },
  };
}
