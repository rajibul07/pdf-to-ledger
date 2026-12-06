import { parseMoney, toIsoDate } from './money.js';
import type { Statement, Transaction } from './types.js';

const DATE = String.raw`(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})`;
const MONEY = String.raw`(\(?-?[$£€₹]?[\d,]+\.\d{2}\)?(?:\s?(?:CR|DR))?)`;
// date  description  amount  balance
const TXN = new RegExp(String.raw`^${DATE}\s+(.+?)\s{2,}${MONEY}\s+${MONEY}\s*$`, 'i');
// date  OPENING/CLOSING BALANCE  balance   (date optional)
const BAL = new RegExp(String.raw`^(?:${DATE}\s+)?(OPENING|BEGINNING|CLOSING|ENDING)\s+BALANCE\s+${MONEY}\s*$`, 'i');

/**
 * Deterministic parser for statements laid out as
 * "date | description | signed amount | running balance".
 * Used offline and as a cross-check on the model's extraction.
 */
export function ruleParse(lines: { page: number; text: string }[], dayFirst = false): Statement {
  const st: Statement = {
    bankName: null,
    accountName: null,
    periodStart: null,
    periodEnd: null,
    openingBalance: null,
    closingBalance: null,
    transactions: [],
  };
  const firstLine = lines.find((l) => l.text.trim());
  if (firstLine) st.bankName = firstLine.text.split(/\s{2,}| - /)[0].trim();

  for (const { page, text } of lines) {
    const t = text.trim();
    const period = t.match(new RegExp(`Period:\\s*${DATE}\\s*(?:to|-)\\s*${DATE}`, 'i'));
    if (period) {
      st.periodStart = toIsoDate(period[1], dayFirst);
      st.periodEnd = toIsoDate(period[2], dayFirst);
    }
    const acct = t.match(/Account:\s*(.+?)(?:\s{2,}|$)/i);
    if (acct && !st.accountName) st.accountName = acct[1].trim();

    const bal = t.match(BAL);
    if (bal) {
      const value = parseMoney(bal[3]);
      if (/OPENING|BEGINNING/i.test(bal[2])) st.openingBalance = value;
      else st.closingBalance = value;
      continue;
    }
    const m = t.match(TXN);
    if (!m) continue;
    const date = toIsoDate(m[1], dayFirst);
    const amount = parseMoney(m[3]);
    if (!date || amount === null) continue;
    const tx: Transaction = {
      date,
      description: m[2].replace(/\s+/g, ' ').trim(),
      amount,
      balance: parseMoney(m[4]),
      page,
    };
    st.transactions.push(tx);
  }
  return st;
}
