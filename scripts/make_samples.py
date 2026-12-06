"""Generate two fake bank statement PDFs for testing.

clean.pdf    - every row reconciles.
tampered.pdf - one amount mistyped, so the running balance breaks on that row.
All names, numbers and the bank are invented.
"""
import random
import sys
from datetime import date, timedelta
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

PAYEES = [
    ("CARD PURCHASE STAPLES #2231", -1), ("ACH DEPOSIT STRIPE PAYOUT", 1),
    ("ONLINE TRANSFER TO SAVINGS", -1), ("CHECK 1042", -1),
    ("ACH DEBIT GUSTO PAYROLL", -1), ("CARD PURCHASE AMAZON MKTPLACE", -1),
    ("MOBILE DEPOSIT", 1), ("ACH DEBIT INTUIT QBOOKS", -1),
    ("CARD PURCHASE SHELL OIL 5531", -1), ("WIRE IN ACME SUPPLY CO", 1),
    ("MONTHLY SERVICE FEE", -1), ("ACH DEBIT COMCAST BUSINESS", -1),
]


def rows(seed):
    random.seed(seed)
    d = date(2026, 10, 1)
    out = []
    for _ in range(38):
        d += timedelta(days=random.choice([0, 0, 1, 1]))
        desc, sign = random.choice(PAYEES)
        amt = round(random.uniform(12, 900 if sign < 0 else 4200), 2) * sign
        out.append((d, desc, round(amt, 2)))
    return out


def draw(path, tamper_index=None):
    data = rows(7)
    opening = 18452.37
    c = canvas.Canvas(path, pagesize=A4)
    w, h = A4

    def header(page):
        c.setFont("Helvetica-Bold", 13)
        c.drawString(40, h - 50, "Riverside Community Bank  -  Business Checking Statement")
        c.setFont("Helvetica", 9)
        c.drawString(40, h - 66, "Account: Bluegate Plumbing LLC   Account no. ****4821   Period: 10/01/2026 to 10/31/2026")
        c.drawString(40, h - 80, f"Page {page}")
        c.setFont("Helvetica-Bold", 9)
        c.drawString(40, h - 104, "Date")
        c.drawString(110, h - 104, "Description")
        c.drawRightString(440, h - 104, "Amount")
        c.drawRightString(540, h - 104, "Balance")
        c.setFont("Helvetica", 9)

    page = 1
    header(page)
    y = h - 122
    c.drawString(40, y, "10/01/2026")
    c.drawString(110, y, "OPENING BALANCE")
    c.drawRightString(540, y, f"{opening:,.2f}")
    y -= 16
    bal = opening
    for i, (d, desc, amt) in enumerate(data):
        bal = round(bal + amt, 2)
        shown_amt = amt
        if tamper_index is not None and i == tamper_index:
            # Simulate a typo / OCR misread: amount shown does not match balance movement.
            shown_amt = round(amt + 90.00, 2)
        if y < 70:
            c.showPage()
            page += 1
            header(page)
            y = h - 122
        c.drawString(40, y, d.strftime("%m/%d/%Y"))
        c.drawString(110, y, desc)
        c.drawRightString(440, y, f"{shown_amt:,.2f}")
        c.drawRightString(540, y, f"{bal:,.2f}")
        y -= 16
    y -= 8
    c.setFont("Helvetica-Bold", 9)
    c.drawString(110, y, "CLOSING BALANCE")
    c.drawRightString(540, y, f"{bal:,.2f}")
    c.save()


if __name__ == "__main__":
    outdir = sys.argv[1] if len(sys.argv) > 1 else "samples"
    draw(f"{outdir}/clean.pdf")
    draw(f"{outdir}/tampered.pdf", tamper_index=17)
    print("ok")
