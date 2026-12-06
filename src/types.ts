export interface Transaction {
  /** ISO date, YYYY-MM-DD */
  date: string;
  description: string;
  /** Signed amount: money in is positive, money out is negative. */
  amount: number;
  /** Running balance printed on the statement after this row, if shown. */
  balance: number | null;
  page: number | null;
}

export interface Statement {
  bankName: string | null;
  accountName: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  transactions: Transaction[];
}

export type IssueType =
  | 'running_balance'
  | 'total_mismatch'
  | 'missing_balances'
  | 'duplicate'
  | 'out_of_period'
  | 'date_order';

export interface Issue {
  type: IssueType;
  severity: 'error' | 'warning';
  /** Zero-based transaction index, when the issue is tied to a row. */
  row: number | null;
  message: string;
}

export interface ReconcileResult {
  ok: boolean;
  computedClosing: number | null;
  issues: Issue[];
}
