import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { toQuickBooksCsv, toReviewCsv, toXeroCsv } from './exporters.js';
import { processStatement } from './pipeline.js';

// Usage: npm run convert -- <statement.pdf> [--out dir] [--engine auto|claude|rules] [--day-first]
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && a.toLowerCase().endsWith('.pdf'));
if (!file) {
  console.error('Usage: npm run convert -- <statement.pdf> [--out dir] [--engine auto|claude|rules] [--day-first]');
  process.exit(2);
}
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const outDir = flag('--out') ?? 'out';
const engine = (flag('--engine') ?? 'auto') as 'auto' | 'claude' | 'rules';
const dayFirst = args.includes('--day-first');

const res = await processStatement(new Uint8Array(readFileSync(file)), { engine, dayFirst });
mkdirSync(outDir, { recursive: true });
const stem = basename(file, '.pdf');
const flagged = new Set(res.check.issues.filter((i) => i.row !== null).map((i) => i.row!));
writeFileSync(join(outDir, `${stem}.quickbooks.csv`), toQuickBooksCsv(res.statement, dayFirst ? 'DMY' : 'MDY'));
writeFileSync(join(outDir, `${stem}.xero.csv`), toXeroCsv(res.statement));
writeFileSync(join(outDir, `${stem}.review.csv`), toReviewCsv(res.statement, flagged));
writeFileSync(join(outDir, `${stem}.json`), JSON.stringify(res, null, 2));

const s = res.statement;
console.log(`${stem}: ${s.transactions.length} transactions via ${res.engine}`);
console.log(`  opening ${s.openingBalance?.toFixed(2)}  closing ${s.closingBalance?.toFixed(2)}  computed ${res.check.computedClosing?.toFixed(2)}`);
console.log(`  status: ${res.check.ok ? 'RECONCILED' : 'NEEDS REVIEW'}`);
for (const i of [...res.check.issues, ...res.crossCheck]) console.log(`  [${i.severity}] ${i.message}`);
if (res.usage) console.log(`  tokens in/out ${res.usage.input}/${res.usage.output}, est. $${res.usage.estCostUsd.toFixed(4)}`);
process.exitCode = res.check.ok ? 0 : 1;
