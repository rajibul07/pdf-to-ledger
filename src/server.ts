import express from 'express';
import multer from 'multer';
import { toQuickBooksCsv, toReviewCsv, toXeroCsv } from './exporters.js';
import { processStatement } from './pipeline.js';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

app.post('/api/convert', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Upload a PDF in the "file" field.' });
  try {
    const dayFirst = req.body?.dayFirst === 'true';
    const result = await processStatement(new Uint8Array(req.file.buffer), { dayFirst });
    const flagged = new Set(result.check.issues.filter((i) => i.row !== null).map((i) => i.row!));
    res.json({
      ...result,
      files: {
        quickbooks: toQuickBooksCsv(result.statement, dayFirst ? 'DMY' : 'MDY'),
        xero: toXeroCsv(result.statement),
        review: toReviewCsv(result.statement, flagged),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(422).json({ error: (err as Error).message });
  }
});

app.get('/', (_req, res) => res.type('html').send(PAGE));

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`PDF-to-Ledger demo on http://localhost:${port}`));

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PDF-to-Ledger</title>
<style>
:root{--ink:#1d1d1b;--quiet:#6b6a66;--line:#e4e2dc;--bad:#b3261e;--badbg:#fbeceb;--good:#1e6b3a;--goodbg:#e8f3ec;--accent:#2f5bd3}
*{box-sizing:border-box}body{font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:var(--ink);margin:0;background:#faf9f6}
main{max-width:1000px;margin:0 auto;padding:32px 20px}h1{font-size:22px;margin:0 0 4px}p.sub{color:var(--quiet);margin:0 0 24px}
.drop{display:block;border:1.5px dashed #bdbab2;border-radius:10px;padding:28px;text-align:center;background:#fff;cursor:pointer}
.drop.over{border-color:var(--accent);background:#f3f6fe}
.row{display:flex;gap:12px;align-items:center;margin:12px 0;flex-wrap:wrap}
.status{padding:10px 14px;border-radius:8px;font-weight:600}.ok{background:var(--goodbg);color:var(--good)}.bad{background:var(--badbg);color:var(--bad)}
.issues{margin:12px 0;padding-left:18px}.issues li{margin:4px 0}.issues .error{color:var(--bad)}.issues .warning{color:#8a5a00}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:8px;font-size:13.5px}
th,td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:left}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
tr.flag td{background:var(--badbg)}button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #c9c6be;background:#fff;cursor:pointer}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff}.meta{color:var(--quiet);font-size:13px}
</style></head><body><main>
<h1>PDF-to-Ledger</h1><p class="sub">Bank statement PDF in, reconciled QuickBooks / Xero file out. Every row is checked against the printed running balance.</p>
<label class="drop" id="drop"><input type="file" id="file" accept="application/pdf" hidden><span id="dropText">Drop a statement PDF here, or click to choose</span></label>
<div class="row"><label><input type="checkbox" id="dayFirst"> Dates are day-first (UK/AU/India)</label></div>
<div id="out"></div>
</main><script>
const $=s=>document.querySelector(s);const drop=$('#drop'),file=$('#file');
['dragover','dragenter'].forEach(e=>drop.addEventListener(e,ev=>{ev.preventDefault();drop.classList.add('over')}));
['dragleave','drop'].forEach(e=>drop.addEventListener(e,ev=>{ev.preventDefault();drop.classList.remove('over')}));
drop.addEventListener('drop',ev=>{if(ev.dataTransfer.files[0])send(ev.dataTransfer.files[0])});
file.addEventListener('change',()=>file.files[0]&&send(file.files[0]));
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const money=n=>n==null?'':Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
function dl(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));a.download=name;a.click()}
async function send(f){
  $('#dropText').textContent='Reading '+f.name+'...';$('#out').innerHTML='';
  const fd=new FormData();fd.append('file',f);fd.append('dayFirst',$('#dayFirst').checked);
  const r=await fetch('/api/convert',{method:'POST',body:fd});const d=await r.json();
  $('#dropText').textContent='Drop another statement, or click to choose';
  if(!r.ok){$('#out').innerHTML='<p class="status bad">'+esc(d.error)+'</p>';return}
  const s=d.statement,c=d.check,flag=new Set(c.issues.filter(i=>i.row!==null).map(i=>i.row));
  const stem=f.name.replace(/\\.pdf$/i,'');window._files=d.files;window._stem=stem;
  const all=[...c.issues,...d.crossCheck];
  $('#out').innerHTML=
   '<div class="row"><span class="status '+(c.ok?'ok':'bad')+'">'+(c.ok?'Reconciled: safe to import':'Needs review before import')+'</span>'+
   '<span class="meta">'+s.transactions.length+' transactions · '+esc(s.bankName||'')+' · read by '+d.engine+(d.usage?' · cost $'+d.usage.estCostUsd.toFixed(4):'')+'</span></div>'+
   '<p class="meta">Opening '+money(s.openingBalance)+' · Closing on statement '+money(s.closingBalance)+' · Closing computed '+money(c.computedClosing)+'</p>'+
   (all.length?'<ul class="issues">'+all.map(i=>'<li class="'+i.severity+'">'+esc(i.message)+'</li>').join('')+'</ul>':'')+
   '<div class="row"><button class="primary" onclick="dl(_stem+\\'.quickbooks.csv\\',_files.quickbooks)">QuickBooks CSV</button><button onclick="dl(_stem+\\'.xero.csv\\',_files.xero)">Xero CSV</button><button onclick="dl(_stem+\\'.review.csv\\',_files.review)">Review sheet</button></div>'+
   '<table><thead><tr><th>#</th><th>Date</th><th>Description</th><th class="n">Amount</th><th class="n">Balance</th></tr></thead><tbody>'+
   s.transactions.map((t,i)=>'<tr class="'+(flag.has(i)?'flag':'')+'"><td>'+(i+1)+'</td><td>'+t.date+'</td><td>'+esc(t.description)+'</td><td class="n">'+money(t.amount)+'</td><td class="n">'+money(t.balance)+'</td></tr>').join('')+
   '</tbody></table>';
}
</script></body></html>`;
