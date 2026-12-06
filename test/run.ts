import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toQuickBooksCsv, toXeroCsv } from '../src/exporters.js';
import { parseMoney, toIsoDate } from '../src/money.js';
import { processStatement } from '../src/pipeline.js';

let passed = 0;
const t = async (name: string, fn: () => unknown) => {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
};

await t('money parsing handles signs, brackets, CR/DR', () => {
  assert.equal(parseMoney('1,234.56'), 1234.56);
  assert.equal(parseMoney('-88.32'), -88.32);
  assert.equal(parseMoney('(45.00)'), -45);
  assert.equal(parseMoney('12.50 DR'), -12.5);
  assert.equal(parseMoney('12.50 CR'), 12.5);
  assert.equal(parseMoney('abc'), null);
});

await t('dates: US default, day-first option, unambiguous swap', () => {
  assert.equal(toIsoDate('10/02/2026'), '2026-10-02');
  assert.equal(toIsoDate('10/02/2026', true), '2026-02-10');
  assert.equal(toIsoDate('25/10/2026'), '2026-10-25');
});

const clean = await processStatement(new Uint8Array(readFileSync('samples/clean.pdf')), { engine: 'rules' });
const bad = await processStatement(new Uint8Array(readFileSync('samples/tampered.pdf')), { engine: 'rules' });

await t('clean statement reconciles with no errors', () => {
  assert.equal(clean.statement.transactions.length, 38);
  assert.equal(clean.check.ok, true);
  assert.equal(clean.check.computedClosing, clean.statement.closingBalance);
});

await t('tampered statement is caught on the exact row', () => {
  assert.equal(bad.check.ok, false);
  const rowErr = bad.check.issues.find((i) => i.type === 'running_balance');
  assert.equal(rowErr?.row, 17);
  assert.ok(bad.check.issues.some((i) => i.type === 'total_mismatch'));
});

await t('exports have the importer headers', () => {
  assert.ok(toQuickBooksCsv(clean.statement).startsWith('Date,Description,Amount\r\n'));
  assert.ok(toXeroCsv(clean.statement).startsWith('*Date,*Amount,Payee,Description,Reference\r\n'));
});

console.log(`\n${passed} tests passed`);
