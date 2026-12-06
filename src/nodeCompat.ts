// Node < 20.16 lacks process.getBuiltinModule, which pdf.js uses to load
// optional helpers. Provide it before pdf.js is imported so older Node 20
// releases run without warnings. Must be imported before pdfjs-dist.
import { createRequire } from 'node:module';

const proc = process as unknown as { getBuiltinModule?: (id: string) => unknown };
if (typeof proc.getBuiltinModule !== 'function') {
  const require = createRequire(import.meta.url);
  proc.getBuiltinModule = (id: string) => require(id);
}
