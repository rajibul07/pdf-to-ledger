// pdf.js v4 legacy build: runs on Node 20+ (the v5+ builds need Node 22.13+).
import './nodeCompat.js';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Extract text from a PDF while keeping each printed line together.
 * Items are grouped by their y position and sorted by x, with wide gaps
 * kept as runs of spaces so column boundaries survive.
 */
export async function pdfToLines(data: Uint8Array): Promise<{ page: number; text: string }[]> {
  // pdf.js takes ownership of the buffer, so pass a copy.
  const pdf = await getDocument({
    data: new Uint8Array(data),
    useSystemFonts: true,
    isEvalSupported: false,
    verbosity: 0,
  }).promise;
  const out: { page: number; text: string }[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; w: number; s: string }[]>();
    for (const item of content.items as any[]) {
      if (!('str' in item) || !item.str.trim()) continue;
      const y = Math.round(item.transform[5]);
      const key = [...rows.keys()].find((k) => Math.abs(k - y) <= 2) ?? y;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key)!.push({ x: item.transform[4], w: item.width ?? 0, s: item.str });
    }
    const ys = [...rows.keys()].sort((a, b) => b - a);
    for (const y of ys) {
      const parts = rows.get(y)!.sort((a, b) => a.x - b.x);
      let line = '';
      let end = 0;
      for (const part of parts) {
        const gap = part.x - end;
        if (line) line += gap > 12 ? '    ' : ' ';
        line += part.s.trim();
        end = part.x + part.w;
      }
      out.push({ page: p, text: line });
    }
  }
  await pdf.destroy();
  return out;
}
