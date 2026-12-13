/* Handwritten pages: draws a note on A4 notebook paper (ruled lines, red margin) in a handwriting font. */
(function () {
  'use strict';
  const PW = 1654, PH = 2339, GY = 62, TX = 250, RX = PW - 96, Y0 = 124, INK = '24,36,96';
  const HFONT = "'Caveat Note','Segoe Print','Bradley Hand',cursive";
  const lastRule = Math.floor((PH - 90 - Y0) / GY);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* Breaks the note into lines that fit the page. Headings end with a colon; lines starting with "-" are bullets. */
  function layout(ctx, text) {
    const out = [];
    const pushBlank = () => { if (out.length && !out[out.length - 1].blank) out.push({ blank: true }); };
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      const line = raw.trim();
      if (!line) { pushBlank(); continue; }
      const bullet = /^[-•*]\s+/.test(line), body = bullet ? line.replace(/^[-•*]\s+/, '') : line;
      const head = !bullet && ((/:$/.test(line) && line.length <= 70) || (/^topic:/i.test(line) && line.length <= 90));
      if (head) pushBlank();
      const size = head ? 54 : 46; ctx.font = (head ? '600 ' : '400 ') + size + 'px ' + HFONT;
      const sp = size * 0.3, x0 = TX + (bullet ? 46 : 0), max = RX - x0;
      const ws = body.split(/\s+/).map(t => ({ t, w: ctx.measureText(t).width }));
      let cur = [], w = 0, first = true;
      const flush = () => { out.push({ head, size, x0, words: cur, bullet: bullet && first, sp }); cur = []; w = 0; first = false; };
      for (const wd of ws) {
        if (cur.length && w + sp + wd.w > max) flush();
        cur.push(wd); w += (cur.length > 1 ? sp : 0) + wd.w;
      }
      if (cur.length) flush();
    }
    while (out.length && out[out.length - 1].blank) out.pop();
    return out;
  }

  function paper(ctx, r) {
    const g = ctx.createRadialGradient(PW / 2, PH / 2, PH * 0.2, PW / 2, PH / 2, PH * 0.75);
    g.addColorStop(0, '#fcfaf2'); g.addColorStop(1, '#f1ecdc'); ctx.fillStyle = g; ctx.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 7000; i++) {
      ctx.fillStyle = 'rgba(' + (110 + r() * 40 | 0) + ',' + (95 + r() * 30 | 0) + ',70,' + (0.025 + r() * 0.04).toFixed(3) + ')';
      ctx.fillRect(r() * PW, r() * PH, 1 + r() * 1.6, 1 + r() * 1.2);
    }
    const sh = ctx.createLinearGradient(0, 0, 46, 0); sh.addColorStop(0, 'rgba(0,0,0,0.07)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh; ctx.fillRect(0, 0, 46, PH);
    ctx.lineWidth = 2.4;
    for (let i = 0; i <= lastRule; i++) {
      const y = Y0 + i * GY; ctx.strokeStyle = 'rgba(92,136,196,' + (0.46 + r() * 0.08).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(PW, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(206,64,64,0.78)'; ctx.lineWidth = 2.6;
    [210, 217].forEach(x => { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, PH); ctx.stroke(); });
    ctx.strokeStyle = 'rgba(206,64,64,0.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(PW - 66, 0); ctx.lineTo(PW - 66, PH); ctx.stroke();
    [0.17, 0.5, 0.83].forEach(f => {
      const hg = ctx.createRadialGradient(86, PH * f, 4, 86, PH * f, 27);
      hg.addColorStop(0, '#9a968a'); hg.addColorStop(0.8, '#b9b5a8'); hg.addColorStop(1, '#d6d1c2');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(86, PH * f, 26, 0, 7); ctx.fill();
    });
  }

  function word(ctx, s, x, y, size, weight, r) {
    ctx.save(); ctx.translate(x, y + (r() - 0.5) * 3.4); ctx.rotate((r() - 0.5) * 0.04);
    ctx.font = weight + ' ' + (size * (0.965 + r() * 0.07)).toFixed(1) + 'px ' + HFONT;
    ctx.fillStyle = 'rgba(' + INK + ',' + (0.82 + r() * 0.15).toFixed(2) + ')';
    ctx.shadowColor = 'rgba(' + INK + ',0.35)'; ctx.shadowBlur = 1.3;
    ctx.fillText(s, 0, 0); ctx.restore();
  }

  function stroke(ctx, x1, x2, y, r, w) {
    ctx.save(); ctx.strokeStyle = 'rgba(' + INK + ',0.7)'; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y + (r() - 0.5) * 3);
    for (let x = x1; x < x2; x += 50) ctx.quadraticCurveTo(x + 25, y + (r() - 0.5) * 5, Math.min(x + 50, x2), y + (r() - 0.5) * 3);
    ctx.stroke(); ctx.restore();
  }

  function drawPage(cv, lines, pg, total, dateStr, seed) {
    const ctx = cv.getContext('2d'), r = rng(seed + pg * 7919);
    ctx.clearRect(0, 0, PW, PH);
    paper(ctx, r);
    const date = total > 1 ? dateStr + '    ' + pg + '/' + total : dateStr;
    ctx.font = '400 40px ' + HFONT; const dw = ctx.measureText(date).width;
    word(ctx, date, RX - dw, Y0 - 11, 40, 400, r);
    lines.forEach((ln, k) => {
      if (ln.blank) return;
      const base = Y0 + (k + 1) * GY - 11 + Math.sin(k * 0.55 + seed % 7) * 1.6;
      let x = ln.x0 + (r() - 0.5) * 6; const x00 = x;
      ln.words.forEach((w, i) => { if (i) x += ln.sp * (0.85 + r() * 0.5); word(ctx, w.t, x, base, ln.size, ln.head ? 600 : 400, r); x += w.w; });
      if (ln.head) stroke(ctx, x00, x, base + 9, r, 2.6);
      if (ln.bullet) stroke(ctx, ln.x0 - 34, ln.x0 - 14, base - 16, r, 3.4);
    });
  }

  const dateText = d => d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  const stamp = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');

  /* Draws every page of the note in turn and hands each one to onPage(canvas, index, total, stamp). Returns the page count. */
  async function render(id, text, onPage) {
    try { await Promise.all([document.fonts.load("400 46px 'Caveat Note'", text), document.fonts.load("600 54px 'Caveat Note'", text)]); } catch (e) {}
    const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH;
    const all = layout(cv.getContext('2d'), text), pages = [];
    for (let i = 0; i < all.length; i += lastRule) pages.push(all.slice(i, i + lastRule));
    pages.forEach(p => { while (p.length && p[0].blank) p.shift(); });
    const d = new Date(), ds = dateText(d), st = stamp(d), seed = hashS(id);
    for (let k = 0; k < pages.length; k++) {
      await new Promise(r => setTimeout(r, 30));
      drawPage(cv, pages[k], k + 1, pages.length, ds, seed);
      await onPage(cv, k, pages.length, st);
    }
    return pages.length;
  }

  window.Hand = { render, dateText, stamp, layout, drawPage, hashS, PW, PH, lastRule };
})();
