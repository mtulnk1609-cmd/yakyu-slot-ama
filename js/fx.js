// 粒の演出。動いている粒がなくなったら描画を止める。
export function createFx(canvas) {
  const g = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1, raf = 0, last = 0;
  const P = [];
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now;
    g.clearRect(0, 0, W, H);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.t += dt;
      if (p.t >= p.life) { P.splice(i, 1); continue; }
      const k = p.t / p.life;
      if (p.kind === "ring") {
        g.globalCompositeOperation = "lighter"; g.globalAlpha = (1 - k) * 0.9; g.strokeStyle = p.c; g.lineWidth = p.w * (1 - k) + 1;
        g.beginPath(); g.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - k, 3)), 0, 6.283); g.stroke(); continue;
      }
      p.vy += p.gr * dt; p.vx *= p.dr; p.vy *= p.dr; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.kind === "spark") {
        g.globalCompositeOperation = "lighter"; g.globalAlpha = 1 - k * k; g.fillStyle = p.c;
        const s = p.s * 0.8 * (1 - k * 0.6);
        g.beginPath(); g.arc(p.x, p.y, s, 0, 6.283); g.fill();
        g.globalAlpha *= 0.28; g.beginPath(); g.arc(p.x, p.y, s * 2.1, 0, 6.283); g.fill();
      } else if (p.kind === "star") {
        g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.sin(Math.min(1, k * 1.2) * 3.14); g.fillStyle = p.c;
        const s = p.s; g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        g.beginPath(); for (let a = 0; a < 4; a++) { g.lineTo(0, -s); g.rotate(0.785); g.lineTo(0, -s * 0.22); g.rotate(0.785); } g.fill(); g.restore();
      } else {
        g.globalCompositeOperation = "source-over"; g.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1; g.fillStyle = p.c;
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.t * p.flip)); g.fillRect(-p.s, -p.s * 0.55, p.s * 2, p.s * 1.1); g.restore();
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    raf = P.length ? requestAnimationFrame(tick) : 0;
  }
  function kickoff() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  const pick = a => a[Math.floor(Math.random() * a.length)];

  const api = {
    resize,
    burst(x, y, { n = 24, colors = ["#fff"], speed = 420, life = 0.8, size = 3, gravity = 700, kind = "spark", spread = 6.283, dir = -1.57 } = {}) {
      if (calm) n = Math.ceil(n / 4);
      for (let i = 0; i < n; i++) {
        const a = dir + (Math.random() - 0.5) * spread, v = speed * (0.35 + Math.random() * 0.75);
        P.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gr: gravity, dr: 0.985, s: size * (0.6 + Math.random() * 0.9), c: pick(colors), t: 0, life: life * (0.6 + Math.random() * 0.7), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, flip: 6 + Math.random() * 10 });
      }
      kickoff();
    },
    ring(x, y, c = "#fff", r1 = 160, w = 10) { P.push({ kind: "ring", x, y, c, r0: 8, r1, w, t: 0, life: 0.55 }); kickoff(); },
    rain(colors, n = 90, kind = "confetti") {
      if (calm) n = Math.ceil(n / 4);
      for (let i = 0; i < n; i++) P.push({ kind, x: Math.random() * W, y: -20 - Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 120, vy: 180 + Math.random() * 260, gr: 240, dr: 0.995, s: 3 + Math.random() * 4, c: pick(colors), t: 0, life: 2.2 + Math.random() * 1.4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 9, flip: 5 + Math.random() * 9 });
      kickoff();
    },
    clear() { P.length = 0; },
    get size() { return { W, H }; },
  };
  resize();
  window.addEventListener("resize", resize);
  return api;
}

export const RAINBOW = ["#ff3d6e", "#ff9a3d", "#ffe14a", "#3dff9a", "#3dc8ff", "#9a6bff", "#ffffff"];
export const GOLDS = ["#fff7c9", "#ffe066", "#ffc93c", "#ffa20d", "#ffffff"];
