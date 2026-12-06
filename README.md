# PDF-to-Ledger

Bank statement PDFs in, **reconciled** QuickBooks Online / Xero import files out.

Bookkeepers still retype statements that bank feeds miss: older months, closed accounts, small banks, scanned PDFs. Off-the-shelf converters read the numbers. This pipeline also **proves** them: every row is checked against the running balance printed on the statement, so a misread figure is flagged before it reaches the ledger.

![Review screen: a mistyped amount is caught on row 18](docs-screenshot.png)

## What it does

1. **Reads the PDF** with positional text extraction, so columns stay aligned.
2. **Extracts transactions** two ways:
   - **Claude** (Haiku 5.5, structured tool output) when `ANTHROPIC_API_KEY` is set. It handles varied layouts, split debit/credit columns and messy descriptions.
   - **Layout rules** as an offline fallback and as an independent cross-check on Claude's reading.
3. **Reconciles**:
   - row by row: previous balance + amount = printed balance
   - whole statement: opening + all amounts = closing
   - duplicates, dates outside the period, dates out of order
4. **Exports**: QuickBooks 3-column CSV, Xero bank statement CSV and a review sheet for Excel.
5. **Review screen**: upload, see flagged rows in red, download files.

## Run it

```bash
npm install
npm test                                  # 5 tests on the sample statements
npm run convert -- samples/tampered.pdf   # CLI: writes CSV + JSON to ./out
npm start                                 # web UI on http://localhost:3000
```

Use Claude for extraction:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
export CLAUDE_MODEL=claude-haiku-5-5      # optional; default
npm run convert -- path/to/statement.pdf
npm run convert -- statement.pdf --day-first   # UK / AU / India dates
```

Without a key it runs on the layout parser only (works for date | description | amount | balance layouts).

## Cost per statement

At Haiku 5.5 list prices ($0.10 per million input tokens, $0.50 per million output), a 5-page statement of about 150 transactions uses roughly 8,000 input and 6,000 output tokens: **under half a US cent**. The CLI prints the actual token count and cost for every file.

## Architecture

```
PDF ─► pdfText (positional lines) ─┬─► claudeExtract (tool-use JSON, zod-validated) ─┐
                                   └─► ruleParser (deterministic)  ── cross-check ───┤
                                                                                     ▼
                                              reconcile (integer cents) ─► exporters (QBO / Xero / review)
```

| File | Role |
| --- | --- |
| `src/pdfText.ts` | Groups PDF text items into printed lines, keeping column gaps |
| `src/claudeExtract.ts` | Claude call with a strict schema; instructs the model to copy numbers, never fix them |
| `src/ruleParser.ts` | Regex parser for common layouts; offline mode and cross-check |
| `src/reconcile.ts` | Running-balance, total, duplicate and date checks in integer cents |
| `src/exporters.ts` | QuickBooks Online, Xero and review CSV output |
| `src/server.ts` | Express upload API + single-page review UI |
| `scripts/make_samples.py` | Generates the fictional sample statements |

## Design choices

- **The model never does the arithmetic.** Claude only transcribes; code checks the sums. This is what makes AI extraction safe for financial data.
- **Two independent readings.** When Claude and the layout parser disagree on row count or total, the file goes to review.
- **Integer cents everywhere** to avoid floating-point drift.
- **Client data stays put.** The demo keeps files in memory only. Production deployments use the client's own storage, and the Claude API's commercial terms bar training on customer data.

## Production roadmap (per client)

- Email-in intake and a queue (BullMQ + Postgres) for batch processing
- Per-client vendor/category rules for coded imports
- Direct posting through the QuickBooks / Xero APIs after approval
- Scanned-PDF support (OCR or Claude vision), multi-account statements
- Health checks and alerts so failures are never silent

Sample statements are fictional. Bank, company and figures are invented.
