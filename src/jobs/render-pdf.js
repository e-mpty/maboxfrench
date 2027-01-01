// Isolated child process. Only emit page count to stdout.
import { readFile, writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const assets = fileURLToPath(new URL('../../', import.meta.resolve('pdfjs-dist/legacy/build/pdf.mjs')));
const icon = await loadImage(fileURLToPath(new URL('../../frontend/public/favicon_io/android-chrome-512x512.png', import.meta.url)));
const task = getDocument({
  data: new Uint8Array(await readFile('original')),
  isEvalSupported: false,
  standardFontDataUrl: assets + 'standard_fonts/',
  cMapUrl: assets + 'cmaps/',
  cMapPacked: true,
  useSystemFonts: false,
  stopAtErrors: true,
  maxImageSize: 20000000,
  verbosity: 0,
  disableFontFace: true,
  useWasm: false,
});
task.onPassword = () => process.exit(2);
const doc = await task.promise;
if (
  !doc.numPages ||
  doc.numPages > 150 ||
  (await doc.getAttachments()) ||
  (await doc.hasJSActions()) ||
  doc.isPureXfa
)
  throw Error('Unsupported PDF');
let bytes = 0;
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  if (
    (await page.getJSActions()) ||
    (await page.getAnnotations()).some((a) => a.file || a.actions || a.hasJSActions)
  )
    throw Error('Active document');
  const size = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 3200 / Math.max(size.width, size.height) });
  if (!(Math.min(viewport.width, viewport.height) >= 200)) throw Error('Page dimensions');
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
  // Embed the brand icon before encoding so it stays part of the page.
  const ctx = canvas.getContext('2d');
  const side = Math.round(Math.min(canvas.width, canvas.height) * 0.055);
  const inset = Math.round(side * 0.3);
  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 0.55;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(icon, inset, canvas.height - inset - side, side, side);
  ctx.restore();
  const data = await canvas.encode('jpeg', 96);
  if ((bytes += data.length) > 400 * 1024 * 1024) throw Error('Output limit');
  await writeFile('output/' + i + '.branded.jpg', data);
  canvas.width = 1;
  page.cleanup();
}
console.log(doc.numPages);
await task.destroy();
