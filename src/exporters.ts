import type { Statement } from './types.js';

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows: (string | number)[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

function fmtDate(iso: string, order: 'MDY' | 'DMY') {
  const [y, m, d] = iso.split('-');
  return order === 'MDY' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

/** QuickBooks Online bank upload, 3-column format: Date, Description, Amount. */
export function toQuickBooksCsv(st: Statement, dateOrder: 'MDY' | 'DMY' = 'MDY') {
  return toCsv([
    ['Date', 'Description', 'Amount'],
    ...st.transactions.map((t) => [fmtDate(t.date, dateOrder), t.description, t.amount.toFixed(2)]),
  ]);
}

/** Xero bank statement import (precoded CSV columns). */
export function toXeroCsv(st: Statement, dateOrder: 'MDY' | 'DMY' = 'DMY') {
  return toCsv([
    ['*Date', '*Amount', 'Payee', 'Description', 'Reference'],
    ...st.transactions.map((t) => [fmtDate(t.date, dateOrder), t.amount.toFixed(2), '', t.description, '']),
  ]);
}

/** Plain review sheet with the printed balance, for Excel users. */
export function toReviewCsv(st: Statement, flaggedRows: Set<number>) {
  return toCsv([
    ['Row', 'Date', 'Description', 'Amount', 'Printed balance', 'Check'],
    ...st.transactions.map((t, i) => [
      i + 1,
      t.date,
      t.description,
      t.amount.toFixed(2),
      t.balance === null ? '' : t.balance.toFixed(2),
      flaggedRows.has(i) ? 'REVIEW' : 'ok',
    ]),
  ]);
}
