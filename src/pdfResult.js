/**
 * A4 vector PDF result sheet with Bengali text.
 * Uses pdf-lib + fontkit (not jsPDF): fontkit applies the font's shaping rules,
 * so Bengali conjuncts (ক্ষ, ত্র ...) and vowel signs render correctly. jsPDF has no shaping.
 * Fonts must exist at public/fonts/ (see deployment guide).
 */
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const FONT_REGULAR = '/fonts/NotoSansBengali-Regular.ttf';
const FONT_BOLD = '/fonts/NotoSansBengali-Bold.ttf';

async function loadFont(url) {
  const r = await fetch(url);
  const type = r.headers.get('content-type') || '';
  if (!r.ok || type.includes('text/html')) {
    throw new Error(`ফন্ট ফাইল পাওয়া যায়নি: ${url} (public/fonts ফোল্ডারে বাংলা ফন্ট রাখুন)`);
  }
  return r.arrayBuffer();
}

const fit = (font, size, text, maxW) => {
  let t = String(text ?? '');
  while (t.length > 1 && font.widthOfTextAtSize(t, size) > maxW) t = t.slice(0, -1);
  return t;
};

export async function buildResultPdf({ institution, className, tests, rows, fullTotal, preparedBy }) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const reg = await pdf.embedFont(await loadFont(FONT_REGULAR), { subset: true });
  const bold = await pdf.embedFont(await loadFont(FONT_BOLD), { subset: true });

  const landscape = tests.length > 5;
  const [W, H] = landscape ? [841.89, 595.28] : [595.28, 841.89];
  const M = 28, ROW = 18, HEAD = 30;

  // columns
  const tail = [['total', 'মোট', 46], ['pct', '%', 42], ['grade', 'Grade', 38]];
  const tailW = tail.reduce((s, c) => s + c[2], 0);
  const tw = tests.length ? Math.min(56, 220 / tests.length + 20) : 0;
  const testsW = tests.length * tw;
  const rankW = 34, rollW = 34;
  const nameW = W - 2 * M - rankW - rollW - testsW - tailW;
  const xs = [M, M + rankW, M + rankW + rollW, M + rankW + rollW + nameW];
  tests.forEach((_, i) => xs.push(xs[3] + (i + 1) * tw));
  let x = xs[xs.length - 1];
  tail.forEach((c) => { x += c[2]; xs.push(x); });
  const tableW = xs[xs.length - 1] - M;

  const put = (page, text, x0, y, w, { font = reg, size = 9, align = 'left' } = {}) => {
    const t = fit(font, size, text, w - 4);
    const width = font.widthOfTextAtSize(t, size);
    const px = align === 'center' ? x0 + (w - width) / 2 : align === 'right' ? x0 + w - width - 3 : x0 + 3;
    page.drawText(t, { x: px, y, size, font });
  };

  const perPage = Math.floor((H - 2 * M - 110 - HEAD) / ROW);
  const chunks = [];
  for (let i = 0; i < Math.max(rows.length, 1); i += perPage) chunks.push(rows.slice(i, i + perPage));

  chunks.forEach((chunk, pi) => {
    const page = pdf.addPage([W, H]);
    let y = H - M - 14;

    put(page, institution?.name || '', M, y, W - 2 * M, { font: bold, size: 16, align: 'center' });
    y -= 16;
    put(page, `EIIN: ${institution?.eiin || '-'}`, M, y, W - 2 * M, { size: 9, align: 'center' });
    y -= 18;
    put(page, `${className} — ফলাফল পত্র`, M, y, W - 2 * M, { font: bold, size: 12, align: 'center' });
    y -= 14;
    put(page, `পূর্ণমান: ${fullTotal}`, M, y, W - 2 * M, { size: 9, align: 'center' });
    y -= 14;

    // header row
    const top = y;
    page.drawRectangle({ x: M, y: top - HEAD, width: tableW, height: HEAD, color: rgb(0.93, 0.95, 0.98) });
    put(page, 'Rank', xs[0], top - 18, rankW, { font: bold, size: 8, align: 'center' });
    put(page, 'Roll', xs[1], top - 18, rollW, { font: bold, size: 8, align: 'center' });
    put(page, 'নাম', xs[2], top - 18, nameW, { font: bold, size: 9 });
    tests.forEach((t, i) => {
      put(page, t.subject, xs[3 + i], top - 12, tw, { font: bold, size: 8, align: 'center' });
      put(page, `(${t.full_marks})`, xs[3 + i], top - 24, tw, { size: 7, align: 'center' });
    });
    tail.forEach((c, i) => put(page, c[1], xs[3 + tests.length + i], top - 18, c[2], { font: bold, size: 8, align: 'center' }));

    // body
    chunk.forEach((r, ri) => {
      const ry = top - HEAD - (ri + 1) * ROW + 5;
      put(page, r.rank, xs[0], ry, rankW, { align: 'center' });
      put(page, r.roll, xs[1], ry, rollW, { align: 'center' });
      put(page, r.name, xs[2], ry, nameW);
      r.per.forEach((p, i) => put(page, p.absent ? 'Abs' : p.value ?? '-', xs[3 + i], ry, tw, { align: 'center' }));
      put(page, r.total, xs[3 + tests.length], ry, tail[0][2], { font: bold, align: 'center' });
      put(page, r.pct.toFixed(1), xs[4 + tests.length], ry, tail[1][2], { align: 'center' });
      put(page, r.grade, xs[5 + tests.length], ry, tail[2][2], { font: bold, align: 'center' });
    });

    // grid lines
    const bottom = top - HEAD - chunk.length * ROW;
    const line = (x1, y1, x2, y2) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.5, color: rgb(0.6, 0.6, 0.65) });
    line(M, top, M + tableW, top);
    line(M, top - HEAD, M + tableW, top - HEAD);
    for (let i = 1; i <= chunk.length; i++) line(M, top - HEAD - i * ROW, M + tableW, top - HEAD - i * ROW);
    xs.forEach((vx) => line(vx, top, vx, bottom));

    // footer
    put(page, `Result Prepared By: ${preparedBy || ''}`, M, M + 14, W / 2, { font: bold, size: 9 });
    put(page, `Page ${pi + 1}/${chunks.length}`, W - M - 100, M + 14, 100, { size: 8, align: 'right' });
    put(page, 'Developed by Nonigopal Ray', M, M, W - 2 * M, { size: 8, align: 'center' });
  });

  return pdf.save();
}

const toUrl = (bytes) => URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));

/** Direct download */
export async function downloadResultPdf(opts) {
  const url = toUrl(await buildResultPdf(opts));
  const a = document.createElement('a');
  a.href = url;
  a.download = `result-${opts.fileTag || 'sheet'}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

/** Open in a new tab so the user can print (Ctrl+P) */
export async function openResultPdf(opts) {
  const w = window.open('', '_blank'); // open synchronously to avoid popup blocking
  try {
    const url = toUrl(await buildResultPdf(opts));
    if (w) w.location.href = url; else window.location.href = url;
  } catch (e) { w?.close(); throw e; }
}
