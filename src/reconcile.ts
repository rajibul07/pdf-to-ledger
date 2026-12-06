import { fromCents, toCents } from './money.js';
import type { Issue, ReconcileResult, Statement } from './types.js';

const fmt = (c: number) => fromCents(c).toFixed(2);

/**
 * Arithmetic checks that catch extraction errors before anything is posted:
 * 1. each row: previous balance + amount = printed balance
 * 2. whole statement: opening + sum(amounts) = closing
 * 3. duplicates, dates outside the period, dates going backwards
 */
export function reconcile(st: Statement): ReconcileResult {
  const issues: Issue[] = [];
  const tx = st.transactions;

  let prev = st.openingBalance !== null ? toCents(st.openingBalance) : null;
  let rowsWithBalance = 0;
  tx.forEach((t, i) => {
    if (t.balance === null) {
      prev = prev === null ? null : prev + toCents(t.amount);
      return;
    }
    rowsWithBalance++;
    const printed = toCents(t.balance);
    if (prev !== null) {
      const expected = prev + toCents(t.amount);
      if (expected !== printed) {
        const implied = printed - prev;
        issues.push({
          type: 'running_balance',
          severity: 'error',
          row: i,
          message: `Row ${i + 1} (${t.date} ${t.description}): amount ${t.amount.toFixed(2)} gives balance ${fmt(expected)} but statement shows ${fmt(printed)}. The balance movement implies ${fmt(implied)}.`,
        });
      }
    }
    prev = printed; // re-anchor so one bad row is reported once
  });
  if (tx.length && rowsWithBalance === 0) {
    issues.push({
      type: 'missing_balances',
      severity: 'warning',
      row: null,
      message: 'No running balances on this statement, so only the total check is possible.',
    });
  }

  const sum = tx.reduce((s, t) => s + toCents(t.amount), 0);
  let computedClosing: number | null = null;
  if (st.openingBalance !== null) {
    computedClosing = toCents(st.openingBalance) + sum;
    if (st.closingBalance !== null && computedClosing !== toCents(st.closingBalance)) {
      issues.push({
        type: 'total_mismatch',
        severity: 'error',
        row: null,
        message: `Opening ${st.openingBalance.toFixed(2)} + transactions ${fmt(sum)} = ${fmt(computedClosing)}, but closing balance is ${st.closingBalance.toFixed(2)} (difference ${fmt(toCents(st.closingBalance) - computedClosing)}).`,
      });
    }
  } else {
    issues.push({ type: 'missing_balances', severity: 'warning', row: null, message: 'Opening balance not found.' });
  }

  const seen = new Map<string, number>();
  tx.forEach((t, i) => {
    const key = `${t.date}|${toCents(t.amount)}|${t.description.toUpperCase()}`;
    if (seen.has(key)) {
      issues.push({
        type: 'duplicate',
        severity: 'warning',
        row: i,
        message: `Row ${i + 1} looks identical to row ${seen.get(key)! + 1}. Check it is a genuine repeat.`,
      });
    } else seen.set(key, i);
    if (st.periodStart && st.periodEnd && (t.date < st.periodStart || t.date > st.periodEnd)) {
      issues.push({ type: 'out_of_period', severity: 'warning', row: i, message: `Row ${i + 1} date ${t.date} is outside the statement period.` });
    }
    if (i > 0 && t.date < tx[i - 1].date) {
      issues.push({ type: 'date_order', severity: 'warning', row: i, message: `Row ${i + 1} is dated before the row above it.` });
    }
  });

  return {
    ok: !issues.some((x) => x.severity === 'error'),
    computedClosing: computedClosing === null ? null : fromCents(computedClosing),
    issues,
  };
}
