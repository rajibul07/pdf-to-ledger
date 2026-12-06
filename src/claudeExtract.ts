import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { Statement } from './types.js';

const TxnSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string(),
  amount: z.number(),
  balance: z.number().nullable(),
  page: z.number().int().nullable(),
});

const StatementSchema = z.object({
  bankName: z.string().nullable(),
  accountName: z.string().nullable(),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  openingBalance: z.number().nullable(),
  closingBalance: z.number().nullable(),
  transactions: z.array(TxnSchema),
});

const TOOL: Anthropic.Tool = {
  name: 'record_statement',
  description: 'Record every transaction and balance found on the bank statement.',
  input_schema: {
    type: 'object',
    properties: {
      bankName: { type: ['string', 'null'] },
      accountName: { type: ['string', 'null'], description: 'Account holder name, not the number' },
      periodStart: { type: ['string', 'null'], description: 'YYYY-MM-DD' },
      periodEnd: { type: ['string', 'null'], description: 'YYYY-MM-DD' },
      openingBalance: { type: ['number', 'null'] },
      closingBalance: { type: ['number', 'null'] },
      transactions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            date: { type: 'string', description: 'YYYY-MM-DD' },
            description: { type: 'string' },
            amount: {
              type: 'number',
              description: 'Signed: deposits/credits positive, withdrawals/debits negative',
            },
            balance: { type: ['number', 'null'], description: 'Running balance printed on that row, else null' },
            page: { type: ['integer', 'null'] },
          },
          required: ['date', 'description', 'amount', 'balance', 'page'],
        },
      },
    },
    required: ['bankName', 'accountName', 'periodStart', 'periodEnd', 'openingBalance', 'closingBalance', 'transactions'],
  },
};

const SYSTEM = `You extract bank statement data for bookkeepers.
Rules:
- Copy numbers exactly as printed. Never correct, round or infer a figure; arithmetic checks happen later in code.
- One entry per transaction row, in statement order. Skip opening/closing balance lines, subtotals and page headers.
- If debits and credits are in separate columns, convert to one signed amount (credits positive).
- Dates as YYYY-MM-DD. The statement's country decides day/month order: {{DATE_HINT}}.
- If a field is not on the statement, use null.`;

export async function claudeExtract(
  lines: { page: number; text: string }[],
  opts: { model?: string; dayFirst?: boolean } = {},
): Promise<{ statement: Statement; usage: { input: number; output: number } }> {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY
  const model = opts.model ?? process.env.CLAUDE_MODEL ?? 'claude-haiku-5-5';
  const text = lines.map((l) => `[p${l.page}] ${l.text}`).join('\n');
  const res = await client.messages.create({
    model,
    max_tokens: 16000,
    system: SYSTEM.replace('{{DATE_HINT}}', opts.dayFirst ? 'day first (DD/MM)' : 'month first (MM/DD) unless clearly otherwise'),
    tools: [TOOL],
    tool_choice: { type: 'tool', name: 'record_statement' },
    messages: [{ role: 'user', content: `Statement text (layout preserved, [pN] = page):\n\n${text}` }],
  });
  const block = res.content.find((b) => b.type === 'tool_use');
  if (!block || block.type !== 'tool_use') throw new Error('Model returned no structured result');
  const statement = StatementSchema.parse(block.input);
  return { statement, usage: { input: res.usage.input_tokens, output: res.usage.output_tokens } };
}
