// 音はすべて録音・設計された素材を鳴らす(その場で作る電子音は使わない)。
// 効果音: Lumina SFX で書き出したもの(assets/sfx/*-01〜03)。曲と金の効果音: マイキャリの素材。
let ctx = null, master = null, bus = null, meta = null, muted = false;
const buffers = new Map();
let spinTimer = null, bgmSrc = null, bgmGain = null, rushOn = false;
const BGM_DB = -23;
// 聞き比べで選んだ音(1 = 効果音を重ねたもの / 2・3 = 新しく書いた音)
// 聞き比べで選んだ音(各3つ)。初期値は、参考音の特徴から作った「キュイン」を使う候補
// 2026-11-28 ユーザーが聞き比べて確定した音。見本メニュー(?demo)のときだけ選び直せる
const choice = { red: 1, gold: 2, rainbow: 2, reach: 1, rush: 3, bgm: 2, cut: 2, slot: 1 };
const IS_DEMO = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) && new URLSearchParams(location.search).has("demo");
// 当たり以外の場面で使う効果音(Lumina SFX)と、追加の場面の音
const USED = ["hologram-scan-ping", "energy-blade-ignite", "capacitor-charge-up", "electrical-arc-snap", "data-visualization-rising-accent", "coin-counter-coin-index", "craft-item-complete",
  "score-relay-objective-secured", "menu-unavailable-double-contact", "checkpoint-save-cue", "cinematic-chapter-card-thump", "quest-completed-chime", "quest-accepted-chime",
  "coin-counter-count-batch", "coin-counter-payout-settle", "coin-counter-change-release", "coin-pickup-chime", "fictional-arc-blade-emergency-power-down", "radio-stack-power-down",
  "amber-guidance-console-loses-power", "flash-charge-explosion-empty-corridor", "deep-quarry-explosion-rock-slap", "grenade-explosion", "close-lightning-thunder",
  "spark-shower-across-steel-grating", "energy-shield-collapse", "wide-product-reveal-swell", "bright-feature-highlight", "equipment-wheel-loadout-confirm",
  "clean-title-reveal-with-soft-hit", "coin-counter-deposit-accept", "rune-puzzle-solved"];
const FIXED = ["v3-step", "v3-lose", "v3-drum", "v3-call", "v3-retire", "v3-start"];
// 読み込む順(先頭ほど先)。はじめの画面と最初の1年で使う音を先に、RUSH の曲など後の場面の音を後に。ここに無い音はその後
const FIRST = [`v3-slot${choice.slot}-tick`, "v3-start", `v3-slot${choice.slot}-lever`, ...[0, 1, 2, 3].map(t => `v3-slot${choice.slot}-stop${t}`),
  "coin-counter-coin-index", "craft-item-complete", "score-relay-objective-secured", "checkpoint-save-cue", "menu-unavailable-double-contact",
  "hologram-scan-ping", "energy-blade-ignite", "capacitor-charge-up", "electrical-arc-snap", "data-visualization-rising-accent",
  `v3-red-${choice.red}`, `v3-reach-${choice.reach}`, `v3-cut-${choice.cut}`, `v3-gold-${choice.gold}`, `v3-rainbow-${choice.rainbow}`,
  "cinematic-chapter-card-thump", "quest-accepted-chime", "quest-completed-chime", "v3-lose", "v3-step", "v3-drum", "v3-call", "v3-retire",
  `v3-rush-${choice.rush}`, `v3-bgm-${choice.bgm}`, "wide-product-reveal-swell", "bright-feature-highlight", "equipment-wheel-loadout-confirm"];
if (IS_DEMO) { try { Object.assign(choice, JSON.parse(localStorage.getItem("cs_sfx4") || "{}")); } catch { /* 保存がなくても動く */ } }
const cand = (ev, db) => { play(`v3-${ev}-${choice[ev]}`, { db }); return true; };

async function boot() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || ctx) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
  bus = ctx.createGain(); bus.connect(comp); comp.connect(master); master.connect(ctx.destination);
  try {
    meta = await (await fetch("assets/sfx/sfx.json")).json();
    if (!IS_DEMO) {   // 本番は使う音だけ読む(確認用メニューのときは全部)
      const used = new Set([...USED.flatMap(n => [1, 2, 3].map(t => `${n}-0${t}`)), ...FIXED, ...["red", "gold", "rainbow", "reach", "rush", "bgm", "cut"].map(k => `v3-${k}-${choice[k]}`), ...["lever", "tick", "stop0", "stop1", "stop2", "stop3"].map(p => `v3-slot${choice.slot}-${p}`)]);
      for (const k of Object.keys(meta)) if (!used.has(k)) delete meta[k];
    }
    // 一斉に全部を取りに行かず、早く使う音から順に、同時に数個ずつ読む(読み終わるまで鳴らないのは今までと同じ)
    const keys = Object.keys(meta), rank = k => { const i = FIRST.findIndex(n => k === n || k.startsWith(n + "-0")); return i < 0 ? FIRST.length : i; };
    const queue = keys.map((k, i) => [rank(k), i, k]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    const load = async k => { try { const ab = await (await fetch(`assets/sfx/${k}.${meta[k].ext}`)).arrayBuffer(); buffers.set(k, await ctx.decodeAudioData(ab)); } catch { /* 1つ欠けても続ける */ } };
    await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await load(queue.shift()); }));
  } catch { meta = {}; }
}
boot();

function init() { if (ctx && ctx.state === "suspended") ctx.resume(); return !!ctx; }

// db = 鳴らしたい大きさ(素材ごとの大きさの差を測定値で打ち消す)
function play(name, { db = -20, rate = 1, t = 0, take = 0 } = {}) {
  if (!ctx || !meta) return;
  const key = meta[name] ? name : `${name}-0${take || 1 + Math.floor(Math.random() * 3)}`;
  const b = buffers.get(key); if (!b) return;
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = Math.min(2, Math.pow(10, (db - meta[key].rms) / 20));
  s.connect(g); g.connect(bus); s.start(ctx.currentTime + t);
}
function coins(n, span, db = -23) {
  const kinds = ["coin-counter-count-batch", "coin-counter-payout-settle", "coin-counter-change-release", "coin-pickup-chime"];
  for (let i = 0; i < n; i++) play(kinds[i % kinds.length], { db: db + Math.random() * 3, rate: 0.9 + Math.random() * 0.7, t: 0.08 + Math.random() * span });
}
function arp(rates, gap, db, t0 = 0) { rates.forEach((r, i) => play("coin-pickup-chime", { db, rate: r, t: t0 + i * gap })); }

export const Sound = {
  init,
  get muted() { return muted; },
  toggle() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02); return muted; },
  press() { play(`v3-slot${choice.slot}-lever`, { db: -17 }); },
  spinStart(slow) {
    this.spinStop();
    spinTimer = setInterval(() => play(`v3-slot${choice.slot}-tick`, { db: -31, rate: 0.94 + Math.random() * 0.14 }), slow ? 110 : 58);
  },

  spinStop() { if (spinTimer) { clearInterval(spinTimer); spinTimer = null; } },
  yokoku(level) { // 2青 3緑 4赤 5金 6虹
    for (let i = 0; i < Math.min(4, level - 1); i++) play("hologram-scan-ping", { db: -24 + level, rate: 0.8 + level * 0.12 + i * 0.12, t: i * 0.08 });
    if (level >= 4) play("energy-blade-ignite", { db: -17 });
    if (level >= 5) play("capacitor-charge-up", { db: -15 });
    if (level >= 6) { play("electrical-arc-snap", { db: -14 }); play("data-visualization-rising-accent", { db: -14 }); }
  },
  cutIn() { play(`v3-cut-${choice.cut}`, { db: -12 }); },
  reachStart(long) { if (cand("reach", -14)) return this.spinStart(true); play(long ? "capacitor-charge-up" : "power-core-spool-up", { db: long ? -12 : -14, rate: long ? 1.02 : 0.86 }); this.spinStart(true); },
  reachStop() { this.spinStop(); },
  stop(tier, idx = 0) {
    // 灰・白・青・緑は、選んだスロットの音の「停止」をそのまま鳴らす。赤以上は停止の音に当たりの音を重ねる
    const stop = `v3-slot${choice.slot}-stop`;
    if (tier <= 3) return play(stop + tier, { db: [-25, -22, -19, -17][tier], rate: 1 + idx * 0.012 });
    play(stop + "1", { db: -23 });
    if (tier === 4 && cand("red", -17)) return;
    if (tier === 4) { play("quest-accepted-chime", { db: -15 }); play("score-relay-streak-release", { db: -18 }); play("cinematic-chapter-card-thump", { db: -18 }); coins(4, 0.4, -24); }
    if (tier === 5) this.gold();
    if (tier === 6) this.rainbow();
  },
  gold() {
    if (cand("gold", -12)) return;
    play("mycari-gold", { db: -11 }); play("quest-completed-chime", { db: -13 }); play("bright-feature-highlight", { db: -15 });
    play("cinematic-chapter-card-thump", { db: -13 }); arp([1, 1.26, 1.5, 2], 0.07, -20, 0.1); coins(12, 0.9);
  },
  rainbow() {
    if (cand("rainbow", -8)) return;
    play("rune-puzzle-solved", { db: -11 }); play("healing-spell-bloom", { db: -13, t: 0.08 }); play("portal-unfold", { db: -14 });
    play("wide-product-reveal-swell", { db: -11 }); play("thunder-at-a-quarry-floor-sharp-clap-and-return", { db: -13 }); play("mycari-gold", { db: -13, t: 0.25 });
    arp([1, 1.26, 1.5, 2, 2.52, 3, 4], 0.06, -19, 0.12); arp([1.5, 2, 2.52, 3, 4], 0.06, -21, 0.62); coins(22, 1.7, -22);
  },
  count(k = 0) { play("coin-counter-coin-index", { db: -31, rate: 1 + k * 0.6 }); },
  gradeUp(i = 0) { play("craft-item-complete", { db: -18, rate: 1 + i * 0.05 }); },
  role(up) { play(up ? "score-relay-objective-secured" : "menu-unavailable-double-contact", { db: up ? -15 : -21 }); if (up) play("checkpoint-save-cue", { db: -19, t: 0.1 }); },
  word() { play("cinematic-chapter-card-thump", { db: -11 }); play("glass-edge-whip-cut", { db: -18 }); },
  rushIn(noBgm) {
    cand("rush", -9); rushOn = !noBgm;
    if (!noBgm) setTimeout(() => { if (rushOn) this.bgm(true); }, 2600); // 突入の音が鳴り終わるころに曲を入れる
  },
  rushKeep() { play("quest-completed-chime", { db: -12, rate: 1.12 }); play("score-relay-objective-secured", { db: -15 }); play("cinematic-chapter-card-thump", { db: -14 }); coins(6, 0.6); },
  rushEnd() { rushOn = false; this.bgm(false); play("fictional-arc-blade-emergency-power-down", { db: -15 }); },
  // 成長期RUSH中の曲(生成AIで作ったもの。繰り返し再生)
  bgm(on) {
    if (!ctx) return;
    if (bgmSrc) { const src = bgmSrc, g = bgmGain; bgmSrc = null; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); setTimeout(() => { try { src.stop(); } catch { /* 止まっていれば何もしない */ } }, 600); }
    if (!on) return;
    const key = `v3-bgm-${choice.bgm}`, b = buffers.get(key); if (!b) return;
    bgmSrc = ctx.createBufferSource(); bgmSrc.buffer = b; bgmSrc.loop = true; bgmSrc.loopEnd = Math.min(b.duration, meta[key].dur);
    bgmGain = ctx.createGain(); bgmGain.gain.value = 0; bgmGain.gain.setTargetAtTime(Math.pow(10, (BGM_DB - meta[key].rms) / 20), ctx.currentTime + 0.05, 0.3);
    bgmSrc.connect(bgmGain); bgmGain.connect(bus); bgmSrc.start();
  },
  bgmDuck(on) { if (bgmSrc && bgmGain) bgmGain.gain.setTargetAtTime(on ? 0 : Math.pow(10, (BGM_DB - meta[`v3-bgm-${choice.bgm}`].rms) / 20), ctx.currentTime, on ? 0.02 : 0.3); },
  // プツン(電源が落ちる)
  cut() { this.spinStop(); this.bgmDuck(true); play("radio-stack-power-down", { db: -9 }); play("amber-guidance-console-loses-power", { db: -13 }); },
  // 無音からの大爆発
  boom(tier = 6) {
    play("flash-charge-explosion-empty-corridor", { db: -7 }); play("deep-quarry-explosion-rock-slap", { db: -9 }); play("grenade-explosion", { db: -10, t: 0.05 });
    play("close-lightning-thunder", { db: -12, t: 0.1 }); play("spark-shower-across-steel-grating", { db: -15, t: 0.2 }); play("energy-shield-collapse", { db: -14 });
    setTimeout(() => { if (tier >= 6) this.rainbow(); else if (tier === 5) this.gold(); else this.stop(4); this.bgmDuck(false); }, 260);
  },
  forkIn() { play("wide-product-reveal-swell", { db: -12 }); play("bright-feature-highlight", { db: -14 }); play("quest-accepted-chime", { db: -15, t: 0.18 }); play("cinematic-chapter-card-thump", { db: -15, t: 0.18 }); coins(6, 0.8, -25); },
  pick() { play("equipment-wheel-loadout-confirm", { db: -17 }); play("cinematic-chapter-card-thump", { db: -12 }); play("quest-completed-chime", { db: -14, t: 0.05 }); },
  cardIn(tier) {
    play("data-visualization-rising-accent", { db: -14, rate: 1.3 });
    setTimeout(() => {
      play("clean-title-reveal-with-soft-hit", { db: -11 }); play("cinematic-chapter-card-thump", { db: -13 });
      if (tier === "ssr" || tier === "ur") this.rainbow(); else if (tier === "sr") this.gold(); else if (tier === "r") play("quest-accepted-chime", { db: -15 }); else play("checkpoint-save-cue", { db: -18 });
    }, 780);
  },
  pip(i, last, high) { play("coin-counter-deposit-accept", { db: -20, rate: 1 + i * 0.12 }); if (last) { play(high ? "rune-puzzle-solved" : "quest-accepted-chime", { db: high ? -13 : -16 }); if (high) coins(8, 0.7); } },
  stopAll() { rushOn = false; this.spinStop(); this.bgm(false); },
  // 完成版で足した場面の音
  tap() { play(`v3-slot${choice.slot}-tick`, { db: -24 }); },
  start() { play("v3-start", { db: -11 }); },
  cupTick() { play(`v3-slot${choice.slot}-stop0`, { db: -24, rate: 1.3 }); },
  step(i = 0) { play("v3-step", { db: -17, rate: 1 + Math.min(i, 8) * 0.07 }); },
  lose() { play("v3-lose", { db: -14 }); },
  drum() { play("v3-drum", { db: -15 }); },
  call() { play("v3-call", { db: -10 }); },
  retire() { play("v3-retire", { db: -14 }); },
  season() { play(`v3-slot${choice.slot}-stop1`, { db: -25 }); },
  choice,
  // 聞き比べ: その音を選んで、ゲームと同じ鳴らし方で鳴らす
  audition(ev, n) {
    if (n) { choice[ev] = n; try { localStorage.setItem("cs_sfx4", JSON.stringify(choice)); } catch { /* 保存できなくても選べる */ } }
    this.bgm(false);
    if (ev === "red") this.stop(4); else if (ev === "gold") this.gold(); else if (ev === "rainbow") this.rainbow();
    else if (ev === "reach") { this.reachStart(true); setTimeout(() => this.reachStop(), 1300); }
    else if (ev === "rush") this.rushIn(true); else if (ev === "bgm" && n) this.bgm(true);
    else if (ev === "cut") this.cutIn();
    else if (ev === "slot") { this.press(); this.spinStart(); [1, 2, 3].forEach((t, i) => setTimeout(() => { if (i === 2) this.spinStop(); this.stop(t, i); }, 600 + i * 330)); }
  },

};
