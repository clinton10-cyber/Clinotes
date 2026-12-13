/* PDF export: handwritten pages (pictures of the notebook pages) and a typed version with real text. */
(function () {
  'use strict';
  const A4 = [595.28, 841.89];

  const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const urlBytes = url => { const s = atob(url.slice(url.indexOf(',') + 1)), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

  /* The notebook pages as a PDF, one A4 page each. Returns base64. */
  async function handwritten(id, text, onPage) {
    const doc = await PDFLib.PDFDocument.create();
    doc.setCreator('Clinotes by Clinton Tech'); doc.setProducer('Clinotes');
    await Hand.render(id, text, async (cv, k, total) => {
      if (onPage) onPage(k + 1, total);
      const img = await doc.embedJpg(urlBytes(cv.toDataURL('image/jpeg', 0.9)));
      doc.addPage(A4).drawImage(img, { x: 0, y: 0, width: A4[0], height: A4[1] });
    });
    return toB64(await doc.save());
  }

  /* A clean typed PDF with selectable text. Returns base64. */
  async function typed(text, dateStr) {
    const doc = await PDFLib.PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setCreator('Clinotes by Clinton Tech'); doc.setProducer('Clinotes');
    const [rb, bb] = await Promise.all(['fonts/DejaVuSans.ttf', 'fonts/DejaVuSans-Bold.ttf'].map(u => fetch(u).then(r => r.arrayBuffer())));
    const reg = await doc.embedFont(rb, { subset: true }), bold = await doc.embedFont(bb, { subset: true });
    const M = 56, W = A4[0] - M * 2, TOP = A4[1] - 72, BOTTOM = 70;
    const clean = s => s.replace(/\t/g, '    ').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');

    /* build the lines first, then place them page by page */
    const items = [];
    for (const raw of clean(text).replace(/\r/g, '').split('\n')) {
      const line = raw.trim();
      if (!line) { if (items.length && items[items.length - 1].gap == null) items.push({ gap: 8 }); continue; }
      const bullet = /^[-•*]\s+/.test(line), body = bullet ? line.replace(/^[-•*]\s+/, '') : line;
      const head = !bullet && ((/:$/.test(line) && line.length <= 70) || (/^topic:/i.test(line) && line.length <= 90));
      const font = head ? bold : reg, size = head ? 14 : 11.5, lh = head ? 21 : 17.5, ind = bullet ? 16 : 0, max = W - ind;
      if (head && items.length && items[items.length - 1].gap == null) items.push({ gap: 8 });
      let cur = '', first = true;
      const push = t => { items.push({ t, font, size, lh, x: M + ind, bullet: bullet && first }); first = false; };
      for (const w of body.split(/\s+/)) {
        const tryS = cur ? cur + ' ' + w : w;
        if (cur && font.widthOfTextAtSize(tryS, size) > max) { push(cur); cur = w; } else cur = tryS;
      }
      if (cur) push(cur);
    }
    const pages = [[]]; let y = TOP;
    for (const it of items) {
      const h = it.gap != null ? it.gap : it.lh;
      if (y - h < BOTTOM && pages[pages.length - 1].length) { pages.push([]); y = TOP; }
      if (it.gap != null && !pages[pages.length - 1].length) continue;
      pages[pages.length - 1].push({ it, y: y - (it.gap != null ? 0 : it.size) });
      y -= h;
    }
    const grey = PDFLib.rgb(0.45, 0.45, 0.45), ink = PDFLib.rgb(0.1, 0.12, 0.2);
    pages.forEach((p, i) => {
      const pg = doc.addPage(A4);
      pg.drawText(dateStr, { x: M, y: A4[1] - 42, size: 9, font: reg, color: grey });
      const label = (i + 1) + ' / ' + pages.length;
      pg.drawText(label, { x: A4[0] / 2 - reg.widthOfTextAtSize(label, 9) / 2, y: 36, size: 9, font: reg, color: grey });
      p.forEach(({ it, y }) => {
        if (it.gap != null) return;
        if (it.bullet) pg.drawText('•', { x: it.x - 12, y, size: it.size, font: it.font, color: ink });
        pg.drawText(it.t, { x: it.x, y, size: it.size, font: it.font, color: ink });
      });
    });
    return toB64(await doc.save());
  }

  window.Pdf = { handwritten, typed };
})();
