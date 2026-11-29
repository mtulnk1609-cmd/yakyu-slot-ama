// 結果カードを1枚の画像(PNG)にする。画面のカードと同じ並びを、キャンバスに描き直す。
// (押した瞬間に共有できるよう、結果を出した時点で先に作っておく)
const W = 1080, CW = 335, CH = 486, K = W / CW, H = Math.round(CH * K);
const MIN = "'Shippori Mincho','Hiragino Mincho ProN',serif", UI = "'Zen Maru Gothic','Hiragino Maru Gothic ProN',sans-serif", NUM = "'Rajdhani','Avenir Next Condensed',sans-serif";
const TIER = { n: ["#d5dcec", "#74809c"], r: ["#bfe4ff", "#2f8fe0"], sr: ["#ffedb8", "#b18a45"], ssr: ["#ffffff", "#dfe8ff"], ur: ["#ffffff", "#dfe8ff"] };
const RAINBOW = ["#ff3d6e", "#ff9a3d", "#ffe14a", "#3dff9a", "#3dc8ff", "#9a6bff", "#ff3d6e"];
const img = src => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ng; i.src = src; });

export async function renderCardPNG(d) {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"); g.scale(K, K);
  const [c1, c2] = TIER[d.tier] || TIER.r, rainbow = d.tier === "ssr" || d.tier === "ur", bg = d.tier === "ur" ? "#000000" : "#040814";
  const allText = [d.title, d.name, d.pos, "野球人生スロット回目の人生総合同学年人中位素質設定成長の型", ...d.abil.map(a => a.label), ...d.hist.flat(), d.stat.label, ...d.stat.items.flat(), d.gtype].join("");
  await Promise.all([`800 30px ${MIN}`, `700 12px ${UI}`, `900 12px ${UI}`, `700 40px ${NUM}`, `600 16px ${NUM}`].map(f => document.fonts.load(f, allText).catch(() => {})));
  const [art, emblem] = await Promise.all([img(`assets/cover-${d.role === "pitcher" ? "pitcher" : "fielder"}.webp`), img("assets/emblem.webp")]);

  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const lin = (x0, y0, x1, y1, stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => q.addColorStop(o, c)); return q; };
  const paint = (x, y0, y1, w) => rainbow ? lin(x, 0, x + w, 0, RAINBOW.map((c, i) => [i / (RAINBOW.length - 1), c])) : lin(0, y0, 0, y1, [[0, "#ffffff"], [0.5, c1], [1, c2]]);
  const text = (s, x, y, font, fill, align = "left") => { g.font = font; g.textAlign = align; g.fillStyle = fill; g.fillText(s, x, y); return g.measureText(s).width; };
  const shadowed = (fn) => { g.save(); g.shadowColor = "rgba(0,0,0,.85)"; g.shadowOffsetY = 2 * K; g.shadowBlur = 0; fn(); g.restore(); };

  // 地と絵(角の外側が透明にならないよう、先に全体を塗る)
  g.fillStyle = "#040a16"; g.fillRect(0, 0, CW, CH);
  g.save(); rr(0, 0, CW, CH, 12); g.clip();
  g.fillStyle = bg; g.fillRect(0, 0, CW, CH);
  const ih = CH * 0.62, iw = ih * art.width / art.height;
  if (d.tier === "ur") g.filter = "grayscale(1) contrast(1.2) brightness(.8)";
  g.drawImage(art, (CW - iw) * 0.78, (CH - ih) * 0.12, iw, ih); g.filter = "none";
  const rgb = d.tier === "ur" ? "0,0,0" : "4,8,20";
  g.fillStyle = lin(0, 0, CW, 0, [[0, `rgba(${rgb},.94)`], [0.44, `rgba(${rgb},.5)`], [0.72, `rgba(${rgb},0)`]]); g.fillRect(0, 0, CW, CH);
  g.fillStyle = lin(0, 0, 0, CH, [[0, `rgba(${rgb},.5)`], [0.14, `rgba(${rgb},0)`], [0.3, `rgba(${rgb},0)`], [0.47, `rgba(${rgb},.93)`], [0.6, bg], [1, bg]]); g.fillRect(0, 0, CW, CH);
  g.restore();

  const X = 20, R = CW - 20, four = d.hist.length >= 4;
  // 上の行
  text("野球人生スロット", X, 38, `800 12px ${MIN}`, c1); g.letterSpacing = "0px";
  g.font = `700 11px ${UI}`; const lw = g.measureText(`${d.life}回目の人生`).width + 18;
  rr(R - lw, 26, lw, 18, 2); g.fillStyle = "rgba(6,14,24,.7)"; g.fill(); g.strokeStyle = "rgba(225,191,121,.6)"; g.lineWidth = 1; g.stroke();
  text(`${d.life}回目の人生`, R - lw / 2, 39, `700 11px ${UI}`, "#fbe7b6", "center");

  // 称号と名前
  const y0 = four ? 96 : 108;
  g.save(); if (d.tier === "n") g.filter = "grayscale(1) brightness(.85)"; else if (d.tier === "r") g.filter = "hue-rotate(170deg) saturate(.9)";
  g.drawImage(emblem, X - 3, y0, 49, 49 * emblem.height / emblem.width); g.restore();
  const ts = Math.min(30, (0.6 * 375) / Math.max(4, d.title.length));
  g.font = `800 ${ts}px ${MIN}`; const tw = g.measureText(d.title).width;
  shadowed(() => text(d.title, X + 57, y0 + 30, `800 ${ts}px ${MIN}`, paint(X + 57, y0 + 4, y0 + 34, tw)));
  const nw = text(d.name, X + 57, y0 + 49, `700 12.5px ${UI}`, "#ffffff");
  g.font = `700 11px ${UI}`; const pw = g.measureText(d.pos).width + 14;
  rr(X + 57 + nw + 8, y0 + 37, pw, 16, 2); g.strokeStyle = "rgba(225,191,121,.6)"; g.stroke(); text(d.pos, X + 57 + nw + 8 + pw / 2, y0 + 49, `700 11px ${UI}`, "#fbe7b6", "center");

  // 総合｜順位
  const sy = y0 + 64, sh = 68, mid = X + (R - X) * 0.38;
  g.fillStyle = `rgba(${rgb},.55)`; g.fillRect(X, sy, R - X, sh);
  g.strokeStyle = "rgba(225,191,121,.34)"; g.lineWidth = 1; g.beginPath(); g.moveTo(X, sy); g.lineTo(R, sy); g.moveTo(X, sy + sh); g.lineTo(R, sy + sh); g.moveTo(mid, sy); g.lineTo(mid, sy + sh); g.stroke();
  text("総合", X + 8, sy + 15, `700 10.5px ${UI}`, "#c8d2e8"); text("同学年 41,000人中", mid + 12, sy + 15, `700 10.5px ${UI}`, "#c8d2e8");
  const rk = Number(d.rank).toLocaleString("ja-JP");
  g.font = `700 50px ${NUM}`; const w1 = g.measureText(String(d.total)).width, w2 = g.measureText(rk).width;
  shadowed(() => { text(String(d.total), X + 8, sy + 61, `700 50px ${NUM}`, paint(X + 8, sy + 22, sy + 62, w1)); text(rk, mid + 12, sy + 61, `700 50px ${NUM}`, paint(mid + 12, sy + 22, sy + 62, w2)); });
  text("位", mid + 12 + w2 + 4, sy + 60, `900 15px ${UI}`, rainbow ? "#ffffff" : c1);

  // 能力の形と一覧
  const my = sy + sh + (four ? 6 : 10), rad = four ? 38 : 46, cx = X + 52, cy = my + rad + 4, n = d.abil.length;
  const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const poly = r => { g.beginPath(); for (let i = 0; i < n; i++) { const [x, y] = pt(i, r); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
  g.lineWidth = 1; g.strokeStyle = "rgba(225,191,121,.2)"; [1, 0.75, 0.5, 0.25].forEach(f => { poly(rad * f); g.stroke(); });
  g.beginPath(); d.abil.forEach((a, i) => { const [x, y] = pt(i, rad * (0.11 + 0.89 * Math.min(1, a.v / 85))); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
  g.fillStyle = rainbow ? lin(cx - rad, cy - rad, cx + rad, cy + rad, RAINBOW.map((c, i) => [i / 6, c])) : c2; g.globalAlpha = rainbow ? 0.75 : 0.38; g.fill(); g.globalAlpha = 1; g.strokeStyle = rainbow ? "#fff" : c1; g.lineWidth = 2; g.stroke();
  const lx = X + 120, cols = n === 5 ? 1 : 2, rows = Math.ceil(n / cols), colW = (R - lx - (cols - 1) * 12) / cols, rowH = (rad * 2 + 8) / rows;
  d.abil.forEach((a, i) => {
    const c = i % cols, r = Math.floor(i / cols), x = lx + c * (colW + 12), y = my + rowH * r + rowH * 0.72;
    text(a.label, x, y, `700 11px ${UI}`, "#d6deef"); text(a.show, x + colW, y, `600 16px ${NUM}`, "#ffffff", "right");
    text(a.letter, x + colW - (cols === 1 ? 50 : 30), y, `700 ${four ? 19 : 22}px ${NUM}`, a.color, "right");
    g.strokeStyle = "rgba(225,191,121,.18)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x + colW, y + 5); g.stroke();
  });

  // 経歴と通算成績(成績の帯は下から位置を決め、経歴はその上の空きに等間隔で並べる)
  const fy = CH - 24, bh = 30, by = fy - 22 - bh;
  const top = my + rad * 2 + 10, hstep = Math.min(22, (by - 6 - top) / Math.max(1, d.hist.length)), hf = four ? 11.5 : 12, labW = four ? 46 : 40;
  let hy = top + hstep / 2 + 4;
  d.hist.forEach(([a, b, c]) => {
    rr(X, hy - 12, labW, 16, 2); g.strokeStyle = "rgba(225,191,121,.34)"; g.lineWidth = 1; g.stroke();
    text(a, X + labW / 2, hy, `700 11px ${UI}`, "#fbe7b6", "center"); text(b, X + labW + 8, hy, `700 ${hf}px ${UI}`, "#eef4ff"); text(c, R, hy, `700 11px ${UI}`, rainbow ? "#ffffff" : c1, "right");
    hy += hstep;
  });
  g.fillStyle = "rgba(225,191,121,.06)"; g.fillRect(X, by, R - X, bh); g.strokeStyle = "rgba(225,191,121,.34)"; g.beginPath(); g.moveTo(X, by); g.lineTo(R, by); g.moveTo(X, by + bh); g.lineTo(R, by + bh); g.stroke();
  let sx = X + 10 + text(d.stat.label, X + 10, by + bh - 10, `700 11px ${UI}`, "#fbe7b6") + 12;
  d.stat.items.forEach(([k, v]) => { sx += text(String(v), sx, by + bh - 8, `700 22px ${NUM}`, "#ffffff") + 3; sx += text(k, sx, by + bh - 10, `700 11px ${UI}`, "#c8d2e8") + 12; });

  // 素質と成長の型
  let fxp = X + text("素質", X, fy, `700 11px ${UI}`, "#9fb0cc") + 6;
  for (let i = 0; i < 6; i++) { g.save(); g.transform(1, 0, -0.25, 1, 0, 0); g.fillStyle = i < d.talent ? (rainbow ? RAINBOW[i] : lin(0, fy - 12, 0, fy + 1, [[0, c1], [1, c2]])) : "rgba(255,255,255,.14)"; g.fillRect(fxp + i * 11 + fy * 0.25, fy - 12, 8, 13); g.restore(); }
  text(`設定${d.talent}`, fxp + 72, fy, `900 13px ${UI}`, "#ffffff"); text(`成長の型　${d.gtype}`, R, fy, `700 11px ${UI}`, "#c8d2e8", "right");

  // 枠
  rr(1.25, 1.25, CW - 2.5, CH - 2.5, 11); g.lineWidth = rainbow ? 3.5 : 2.5;
  g.strokeStyle = rainbow ? lin(0, 0, CW, CH, RAINBOW.map((c, i) => [i / 6, c])) : lin(0, 0, CW, CH, [[0, c1], [0.3, c2], [0.52, c1], [0.76, c2], [1, c1]]); g.stroke();
  return new Promise((ok, ng) => cv.toBlob(b => b ? ok(b) : ng(new Error("toBlob")), "image/png"));
}
