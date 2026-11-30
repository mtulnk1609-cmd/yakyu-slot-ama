// 野球人生スロット: 画面を持たない計算部分(2026-11-28)
// 乱数はすべて L.rng() を使う。DOM は使わない(Node でも動く)。
// 小1〜高3は app.js の計算をそのまま移したもの。係数の調整結果は tables.js(calibrate.mjs が書き出す)。
import { TABLES, COEF as COEF_TABLE, CALIB as CALIB_TABLE } from "./tables.js";

/* ---------- 決まりごと(app.js と同じ) ---------- */
export const ABIL = {
  fielder: [["contact", "ミート"], ["power", "パワー"], ["speed", "走力"], ["arm", "肩力"], ["defense", "守備力"], ["mental", "精神"]],
  pitcher: [["velocity", "球速"], ["control", "コントロール"], ["stamina", "スタミナ"], ["breaking", "変化球"], ["mental", "精神"]],
};
export const YEARS = ["小学1年", "小学2年", "小学3年", "小学4年", "小学5年", "小学6年", "中学1年", "中学2年", "中学3年", "高校1年", "高校2年", "高校3年"];
export const GRADES = [[90, "S", "#ff5ec8"], [80, "A", "#d94ae0"], [70, "B", "#e8402e"], [60, "C", "#f08018"], [50, "D", "#e0b400"], [40, "E", "#3fae4a"], [20, "F", "#42a8e8"], [0, "G", "#9aa8bd"]];
export function gradeOf(v) { return GRADES.find(g => v >= g[0]); }
const VEL = [[0, 45], [10, 70], [20, 90], [30, 108], [40, 122], [50, 133], [60, 141], [70, 148], [80, 153], [90, 158], [100, 165]];
export function kmh(v) { for (let i = 1; i < VEL.length; i++) if (v <= VEL[i][0]) { const [a, x] = VEL[i - 1], [b, y] = VEL[i]; return Math.round(x + (y - x) * (v - a) / (b - a)); } return 165; }
export const COHORT = 41000;
export const TYPES = ["早熟", "普通", "晩成"];
export const POS = ["捕手", "一塁手", "二塁手", "三塁手", "遊撃手", "左翼手", "中堅手", "右翼手"];
// 架空の球団名(マイキャリ本体 scenario-codex/public/scenario/pro-career.js の12球団と同じ)
export const TEAMS = ["北海道ウォリアーズ", "東北クロウズ", "東京タイタンズ", "神奈川ベイコメッツ", "愛知ワイバーンズ", "大阪チーターズ", "千葉セイラーズ", "埼玉パンサーズ", "東京カモメーズ", "大阪バイソンズ", "瀬戸内シャークス", "博多イエローズ"];

const BASE = [6.712, 35.011, 28.99, 16.715, 7.986, 3.372, 0.739], LO = [0, 1, 3, 5, 7, 10, 15], HI = [0, 2, 4, 6, 9, 13, 20];
const TAL_P = [0.076531, 0.091837, 0.076531, 0.039796, 0.015306, 0.7], TAL_M = [0.80, 0.91, 1.0, 1.10, 1.22, 1.36];
const STAGE = [0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1.15, 1.15, 1.15, 1.05, 1.05, 1.05];
const TYPE_P = [0.25, 0.5, 0.25];
const RUSH_IN = [
  [.03, .03, .12, .12, .25, .25, .15, .15, .15, .05, .05, .05],
  [.01, .01, .04, .04, .12, .12, .28, .28, .28, .12, .12, .12],
  [0, 0, .02, .02, .05, .05, .15, .15, .15, .30, .30, .30]];
const SEI = ["佐藤", "鈴木", "高橋", "田中", "伊藤", "渡辺", "山本", "中村", "小林", "加藤", "吉田", "山田"];
const MEI = ["陽翔", "蓮", "湊", "悠真", "大和", "颯太", "樹", "陸", "翔", "健太"];

/* ---------- 係数の初期値(calibrate.mjs が tables.js の COEF で上書きする) ---------- */
export const DEFAULT_COEF = {
  // 立場: [最上級生の基準, 下級生1年ぶんの上乗せ]。値は「同じ環境の中での位置」がこれ以上なら、の境目
  roleSchool: {
    public: { reg: [0.45, 0.22], bench: [0.05, 0.25], star: [0.90, 0.04] },
    elite: { reg: [0.80, 0.22], bench: [0.55, 0.25], star: [0.97, 0.01] },
  },
  roleCollege: { reg: [0.70, 0.07], bench: [0.35, 0.15], star: [0.95, 0.01] },
  roleCorp: { reg: [0.45, 0.12], bench: [0.15, 0.15], star: [0.90, 0.02] },
  offer: { jh: 0.85, hs: 0.88 },
  // 環境の伸びの倍率(app.js と同じ 1.15/1.20)。eliteBench は強豪私立で高2・高3の年にスタメンでない人の倍率
  env: { club: 1.15, elite: 1.20, eliteBench: 1.0 },
  // 大学・社会人・独立の伸び(年代の倍率)と RUSH 突入率(早熟/普通/晩成)
  growth: { college: [0.95, 0.95, 0.92, 0.92], corp: [0.85, 0.85, 0.85], indy: [0.88, 0.88, 0.88] },
  rushCollege: [[.03, .03, .02, .02], [.06, .05, .04, .04], [.20, .20, .15, .15]],
  rushCorp: [[.02, .02, .02], [.04, .04, .04], [.12, .12, .12]],
  // スカウトの評価 = 総合 + いちばん高い能力 + 立場 + 大会 + 運
  scout: {
    best: 0.35, luck: 2.0, tour: 2.0, top: 1.5, eliteShift: -3.0,
    role: { public: { star: 2.5, reg: 1.5, bench: 0, stand: -2, rookie: -2 }, elite: { star: 3.0, reg: 2.0, bench: -3, stand: -5, rookie: -5 } },
    roleCol: { star: 2.5, reg: 1.5, bench: -1, stand: -3, rookie: -3 },
    roleCorp: { star: 2.5, reg: 1.5, bench: -1, stand: -3, rookie: -3 },
  },
  // 役割ごとの境目(calibrate.mjs が合わせる)
  role: {
    fielder: {
      hs: { mu: 48, sd: 8, tShihai: 76, tIkusei: 73, c0: -2.2, c1: 1.2, k0: -5.5, k1: 1.5, cand: 3, socialShare: 0.5 },
      col: { mu: 58, sd: 7, tShihai: 80, tIkusei: 78, k0: -3.0, k1: 1.5, cand: 3 },
      corp: { mu: 60, sd: 6, tDraft: 75, ikuseiSocial: 0.1, ikuseiIndy: 0.8, cand: 3 },
      pro: { mu: 70, sd: 4 },
      share: { college: 0.17, corp: 0.04, pro: 0.0029 },
    },
    pitcher: {
      hs: { mu: 48, sd: 8, tShihai: 76, tIkusei: 73, c0: -2.2, c1: 1.2, k0: -5.5, k1: 1.5, cand: 3, socialShare: 0.5 },
      col: { mu: 58, sd: 7, tShihai: 80, tIkusei: 78, k0: -3.0, k1: 1.5, cand: 3 },
      corp: { mu: 60, sd: 6, tDraft: 75, ikuseiSocial: 0.1, ikuseiIndy: 0.8, cand: 3 },
      pro: { mu: 70, sd: 4 },
      share: { college: 0.17, corp: 0.04, pro: 0.0029 },
    },
  },
  // 大会: チームの強さ θ = base[環境] + 自分の上乗せ + sd×運。1試合の勝率 = 1/(1+exp(-(θ - 相手)))
  tour: {
    e: { base: { all: 0, elite: 0, public: 0 }, sd: 1.0, self: 0.8, star: 0.3, o0: 0, step: 0.25, n0: 2.0, nstep: 0.25 },
    j: { base: { all: 0, elite: 1.8, public: 0 }, sd: 1.0, self: 0.8, star: 0.3, o0: 0, step: 0.25, n0: 2.4, nstep: 0.25 },
    h: { base: { all: 0, elite: 2.6, public: 0 }, sd: 1.0, self: 0.8, star: 0.3, o0: 0, step: 0.22, n0: 2.8, nstep: 0.2 },
  },
  pro: {
    growth: [[22, 1.1], [26, 0.6], [29, 0.15], [32, -0.4], [35, -0.7], [99, -1.4]],
    growNoise: 1.0, typeShift: [-2, 0, 2],
    formSd: 0.55, zIchi: -0.05, zReg: 1.4, zCloser: 1.9, zPromote: 0.0,
    keep0: -0.18, keepYr: 0.12, keepAge: 0.12, keepMax: 0.9, cutP: 0.55, grace: [4, 3],
    ikuseiCutYears: 3, ikuseiCutP: 0.6, retireAge: 34, retireP: 0.12, retireStar: 0.1, wpK: 0.18, decShare: 0.85,
    zMLB: 2.15, pMLB: 0.3, mlbAgeLo: 25, mlbAgeHi: 32, mlbGap: 1.0, mlbOff: 5,
    ref: 83, refP: 86.5, refPow: 90, so0: 7.0, avgK: 0.0028, avgSd: 0.02, hrDiv: 7, farmGap: 6, farmHr: 6, hr0: 0.02, sb0: 0.06, hrCap: 0.065, sbCap: 0.2, sbDiv: 10, titleShift: -0.4, titleShiftP: -0.2, eraK: 0.1, staGap: 4,
    leader: { avg: [0.334, 0.006], hr: [30, 4], rbi: [95, 10], sb: [30, 6], hits: [165, 8], w: [15, 2], era: [2.2, 0.22], so: [170, 18], sv: [38, 4] },
  },
};

function merge(base, over) {
  if (!over || typeof over !== "object" || Array.isArray(over)) return over === undefined ? base : over;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k of Object.keys(over)) out[k] = (base && typeof base[k] === "object" && !Array.isArray(base[k])) ? merge(base[k], over[k]) : over[k];
  return out;
}
// 実際に使う係数(初期値 + tables.js の調整結果)。calibrate.mjs はこれを書き換える
export const COEF = merge(JSON.parse(JSON.stringify(DEFAULT_COEF)), COEF_TABLE);
export { TABLES };
// 調整の結果(確率と出典の画面に出す)
export const CALIB = CALIB_TABLE;

/* ---------- 小さな道具 ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sigm = x => 1 / (1 + Math.exp(-x));
const rnd = (L, a, b) => a + Math.floor(L.rng() * (b - a + 1));
const pickW = (L, w) => { let s = 0; for (const x of w) s += x; let u = L.rng() * s; for (let i = 0; i < w.length; i++) { u -= w[i]; if (u < 0) return i; } return w.length - 1; };
const pick = (L, a) => a[Math.floor(L.rng() * a.length)];
const gauss = L => { let u = L.rng(); if (u < 1e-12) u = 1e-12; return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * L.rng()); };
const fmt = n => Math.round(n).toLocaleString("ja-JP");
const fmtAvg = x => x >= 1 ? x.toFixed(3) : x.toFixed(3).slice(1);
const fmtEra = (er, ip) => ip > 0 ? (er * 9 / ip).toFixed(2) : "---";

export function createRng(seed) {
  let a = Number(seed) >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let seedCounter = 0;
function autoSeed() { seedCounter++; const now = typeof performance !== "undefined" && performance.now ? Math.floor(performance.now() * 1000) : 0; return ((Date.now() ^ now) + Math.imul(seedCounter, 0x9E3779B1)) >>> 0; }

const blankStats = () => ({ g: 0, ab: 0, h: 0, hr: 0, sb: 0, rbi: 0, ip: 0, er: 0, w: 0, l: 0, so: 0 });
const valsObj = L => Object.fromEntries(L.abil.map(([k], i) => [k, L.vals[i]]));

/* ---------- 新しい人生 ---------- */
export function newLife({ role = "fielder", pos, name, rng } = {}) {
  role = role === "pitcher" ? "pitcher" : "fielder";
  const r = typeof rng === "function" ? rng : createRng(rng == null ? autoSeed() : rng);
  const abil = ABIL[role], n = abil.length;
  const L = { role, rng: r };
  const good = rnd(L, 0, n - 1);
  const vals = abil.map(() => rnd(L, 3, 8));
  const talent = pickW(L, TAL_P), gtype = pickW(L, TYPE_P);
  const bad = (good + rnd(L, 1, n - 1)) % n;
  const coach = (L.rng() - 0.5) * 0.12;
  const p = pos || (role === "pitcher" ? "投手" : pick(L, POS));
  const nm = name || (pick(L, SEI) + " " + pick(L, MEI));
  Object.assign(L, {
    pos: p, name: nm, abil, n, vals, talent, gtype, good, bad, coach,
    year: 0, stage: "school", rush: 0, jh: "school", hs: "public", lamps: [], rushYears: [], kind: "rookie", snap: {},
    stageYear: 0, reach: "school", corpKind: null, corpYears: 0, corpFrom: null,
    offer: {}, tour: {}, tourIn: {}, uniform: null, scout: {}, draft: null, pro: null, proMeta: null, after: null,
    stats: { hs: blankStats(), college: blankStats(), corp: blankStats() },
    counts: { gold: 0, rainbow: 0, rushIn: 0, revive: 0, freeze: 0, bloom: 0 }, countsSchool: null,
  });
  return L;
}

export function mean(L) { let s = 0; for (const v of L.vals) s += v; return s / L.n; }
export function total(L) { return Math.round(mean(L) * 6); }
const sumOf = L => { let s = 0; for (const v of L.vals) s += v; return s; };

/* ---------- 表示名 ---------- */
export function yearLabel(L) {
  if (L.stage === "school") return YEARS[Math.min(11, L.year)];
  if (L.stage === "college") return `大学${Math.min(4, L.stageYear + 1)}年`;
  if (L.stage === "corp") return `${L.corpKind}${Math.min(L.corpYears, L.stageYear + 1)}年目`;
  if (L.stage === "pro") return "プロ1年目";
  return L.reach === "pro" ? "引退" : "その後";
}
export function teamLabel(L) {
  const st = L.stage === "done" ? L.reach : L.stage;
  if (st === "school") { const y = L.year; return y < 6 ? "少年野球チーム" : y < 9 ? (L.jh === "club" ? "強豪クラブ" : "中学の野球部") : (L.hs === "elite" ? "強豪私立" : "地元の公立"); }
  if (st === "college") return "大学の野球部";
  if (st === "corp") return L.corpKind === "独立リーグ" ? "独立リーグ" : "社会人チーム";
  if (st === "pro") return L.draft ? L.draft.team : "プロ野球";
  return "";
}
export function yearsInStage(L) {
  if (L.stage === "school") return Math.max(0, 12 - L.year);
  if (L.stage === "college") return Math.max(0, 4 - L.stageYear);
  if (L.stage === "corp") return Math.max(0, L.corpYears - L.stageYear);
  return 0;
}

/* ---------- 同学年の中での位置 ---------- */
// 表が無いとき(調整の1回目)だけ使う、app.js と同じ近似式
const meanAt = y => y <= 6 ? 5.5 + (20.5 - 5.5) * y / 6 : y <= 9 ? 20.5 + (32.1 - 20.5) * (y - 6) / 3 : 32.1 + (42.6 - 32.1) * (y - 9) / 3;
function approxPct(m, y) {
  y = Math.max(1, Math.min(12, y));
  const mm = meanAt(y), sd = 6.9 * Math.pow(mm / 42.6, 0.85) * (m > mm ? 1.18 + (12 - y) * 0.13 : 1);
  const z = (m - mm) / sd, t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2), q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - q : q;
}
const cumCache = new WeakMap();
function tablePct(role, key, sum) {
  const T = TABLES[role] && TABLES[role].cdf && TABLES[role].cdf[key];
  if (!T || !T.n) return null;
  let cum = cumCache.get(T);
  if (!cum) { cum = new Float64Array(T.c.length + 1); for (let i = 0; i < T.c.length; i++) cum[i + 1] = cum[i] + T.c[i]; cumCache.set(T, cum); }
  const i = sum - T.lo;
  if (i < 0) return 0.5 / T.n;
  if (i >= T.c.length) return 1 - 0.5 / T.n;
  return (cum[i] + 0.5 * T.c[i]) / T.n;
}
export function tableKey(L) {
  const st = L.stage === "done" ? L.reach : L.stage;
  if (st === "school") return "y" + L.year;
  if (st === "college") return "col" + L.stageYear;
  if (st === "corp") return "corp" + L.stageYear;
  return L.pro ? "pro" : "pro0";
}
export function envKey(L) {
  const st = L.stage === "done" ? L.reach : L.stage;
  if (st === "school") { const y = L.year; return y >= 10 ? `hs_${L.hs}_${y}` : y >= 7 ? `jh_${L.jh}_${y}` : "y" + y; }
  return tableKey(L);
}
// 進んだ人の中での位置(大学・社会人・プロ)。学校の間は同学年の中での位置
function innerPct(L) {
  const k = tableKey(L), p = tablePct(L.role, k, sumOf(L));
  if (p != null) return p;
  return approxPct(mean(L), k[0] === "y" ? L.year : 12);
}
export function percentile(L) {
  const st = L.stage === "done" ? L.reach : L.stage, pin = innerPct(L);
  if (st === "school") return pin;
  const sh = COEF.role[L.role].share, share = st === "college" ? sh.college : st === "corp" ? sh.corp : sh.pro;
  return 1 - (1 - pin) * share;
}
function envPercentile(L) {
  const k = envKey(L);
  if (k === tableKey(L)) return innerPct(L);
  const p = tablePct(L.role, k, sumOf(L));
  return p != null ? p : innerPct(L);
}
export function rank(L) { return clamp(Math.round((1 - percentile(L)) * COHORT), 1, COHORT); }
const refMean = L => { const m = TABLES[L.role] && TABLES[L.role].meanAt && TABLES[L.role].meanAt[tableKey(L)]; return m != null ? m : meanAt(Math.min(12, Math.max(1, L.year))); };

/* ---------- 立場 ---------- */
const ROLE_RANK = { rookie: 0, stand: 0, bench: 1, reg: 2, star: 3 };
function calcRole(L) {
  const q = envPercentile(L) + L.coach;
  let reg, bench, star;
  if (L.stage === "school") {
    const yDone = L.year, st = yDone <= 6 ? 0 : yDone <= 9 ? 1 : 2, g = yDone - [0, 6, 9][st], senior = [6, 3, 3][st] - g;
    if (st === 0 && g <= 3) return "rookie";
    const elite = st === 1 ? L.jh === "club" : st === 2 ? L.hs === "elite" : false;
    const R = COEF.roleSchool[elite ? "elite" : "public"];
    reg = Math.min(.995, R.reg[0] + senior * R.reg[1]); bench = Math.min(.98, R.bench[0] + senior * R.bench[1]); star = Math.min(.999, R.star[0] + senior * R.star[1]);
  } else {
    const R = L.stage === "college" ? COEF.roleCollege : COEF.roleCorp, senior = (L.stage === "college" ? 4 : L.corpYears) - L.stageYear;
    reg = Math.min(.995, R.reg[0] + senior * R.reg[1]); bench = Math.min(.98, R.bench[0] + senior * R.bench[1]); star = Math.min(.999, R.star[0] + senior * R.star[1]);
  }
  return q >= star ? "star" : q >= reg ? "reg" : q >= bench ? "bench" : "stand";
}

/* ---------- 1年ぶんの抽選(app.js の rollYear と同じ決まり) ---------- */
function stageMul(L) {
  if (L.stage === "school") {
    const y = L.year, V = COEF.env;
    const env = y >= 9 ? (L.hs === "elite" ? (y >= 10 && L.kind !== "reg" && L.kind !== "star" ? V.eliteBench : V.elite) : 1) : y >= 6 ? (L.jh === "club" ? V.club : 1) : 1;
    return STAGE[Math.min(11, y)] * env;
  }
  if (L.stage === "college") return COEF.growth.college[Math.min(3, L.stageYear)];
  const a = L.corpKind === "独立リーグ" ? COEF.growth.indy : COEF.growth.corp;
  return a[Math.min(a.length - 1, L.stageYear)];
}
function rushInP(L) {
  if (L.stage === "school") return RUSH_IN[L.gtype][Math.min(11, L.year)];
  const a = (L.stage === "college" ? COEF.rushCollege : COEF.rushCorp)[L.gtype];
  return a[Math.min(a.length - 1, L.stageYear)];
}
export function rollYear(L, force) {
  const f = force == null ? null : force;
  let rush = null;
  if (L.rush > 0) { if (L.rush < 4 && L.rng() < 0.6) { L.rush++; rush = "keep"; } else { L.rush = 0; rush = "end"; } }
  if (L.rush === 0 && (f === "rush" || (rush !== "end" && L.rng() < rushInP(L)))) { L.rush = 1; rush = "in"; }
  const m = TAL_M[L.talent] * stageMul(L) * (L.rush ? 1.6 : 1);
  const freeze = f === "freeze" || L.rng() < 0.00008;
  let tiers = L.vals.map((v, i) => {
    const mm = m * (i === L.good ? 1.25 : i === L.bad ? 0.8 : 1) * (v >= 85 ? 0.6 : v >= 70 ? 0.8 : 1);
    return pickW(L, BASE.map((w, k) => w * Math.pow(mm, k)));
  });
  if (typeof f === "number") { const j = rnd(L, 0, L.n - 1); tiers = tiers.map((t, i) => i === j ? f : Math.min(t, Math.max(1, f - 1))); }
  if (f === "bloom") tiers = tiers.map(t => Math.max(t, L.rng() < 0.3 ? 5 : 4));
  if (freeze) tiers = tiers.map(() => 6);
  // +0からの復活: 抽選の結果は変えず、虹の当たりのうち3回に1回を「いったん+0に見せてから爆発」で見せる
  let revive = -1;
  if (f === "revive") { revive = rnd(L, 0, L.n - 1); tiers[revive] = 6; }
  else if (!freeze && L.rng() < 0.33) revive = tiers.indexOf(6);
  const gains = tiers.map((t, i) => Math.max(0, Math.min(100 - L.vals[i], freeze ? 15 : rnd(L, LO[t], HI[t]))));
  const shown = tiers.map((t, i) => i === revive ? 0 : t);
  return { tiers, gains, shown, revive, rush, freeze, best: Math.max(...tiers), bestShown: Math.max(...shown) };
}
export function yokokuLevel(L, o) {
  const b = o.bestShown, r = L.rng();
  if (b === 6) return 6;
  if (b === 5) return r < .75 ? 5 : r < .88 ? 4 : 0;
  if (b === 4) return r < .5 ? 4 : r < .7 ? 3 : 0;
  if (b === 3) return r < .3 ? 3 : r < .45 ? 2 : 0;
  return r < .04 ? 4 : r < .12 ? 2 : 0; // 赤は外れることがある
}
export function applyGains(L, o) { for (let i = 0; i < L.n; i++) L.vals[i] = clamp(L.vals[i] + (o.gains[i] || 0), 0, 100); }

/* ---------- 成績(アマチュア) ---------- */
function addGames(L, st, g, sub, ref) {
  if (g <= 0) return;
  const v = valsObj(L);
  st.g += g;
  if (L.role === "fielder") {
    const ab = Math.round(g * (sub ? 1.2 : 3.6)), avg = clamp(.262 + (v.contact - ref) * .0045 + gauss(L) * .03, .1, .5);
    const h = Math.round(ab * avg), hr = Math.min(h, Math.round(ab * Math.min(.2, 0.011 * Math.pow(1.072, v.power - ref)) * (0.6 + 0.8 * L.rng())));
    st.ab += ab; st.h += h; st.hr += hr; st.rbi += Math.round(hr * 1.5 + (h - hr) * 0.35);
    st.sb += Math.round(g * Math.max(0, v.speed - ref + 4) * .035 * (0.6 + 0.8 * L.rng()));
  } else {
    const m = mean(L), ip = g * (sub ? 1.5 : 1.6 + v.stamina / 16), era = clamp(3.5 - (m - ref) * 0.075 + gauss(L) * 0.4, .58, 8.4);
    const wf = clamp(.34 + (m - ref) * .012, .05, .8) * (sub ? 0.25 : 1);
    st.ip += ip; st.er += era * ip / 9; st.so += Math.round(ip * clamp(6.4 + (v.velocity + v.breaking - 2 * ref) * 0.07, 2.5, 14) / 9);
    const w = Math.round(g * wf); st.w += w; st.l += Math.round(g * (sub ? 0.15 : 0.6) * (1 - wf));
  }
}
function seasonStats(L) {
  const st = L.stage === "school" ? (L.year >= 10 ? L.stats.hs : null) : L.stage === "college" ? L.stats.college : L.stage === "corp" ? L.stats.corp : null;
  if (!st) return;
  const k = L.kind, g = k === "star" || k === "reg" ? rnd(L, 8, 12) : k === "bench" ? rnd(L, 1, 4) : 0;
  addGames(L, st, g, k === "bench", refMean(L));
}

/* ---------- 1年を締める ---------- */
export function endYear(L, o) {
  const y = L.year;
  L.lamps[y] = o.best; L.rushYears[y] = L.rush > 0;
  const c = L.counts;
  for (const t of o.tiers) { if (t === 5) c.gold++; else if (t === 6) c.rainbow++; }
  if (o.rush === "in") c.rushIn++;
  if (o.revive >= 0) c.revive++;
  if (o.freeze) c.freeze++;
  if (!o.freeze && o.tiers.every(t => t >= 4)) c.bloom++;
  L.year = y + 1;
  if (L.stage !== "school") L.stageYear++;
  const prevKind = L.kind, kind = calcRole(L);
  L.kind = kind;
  const p = percentile(L);
  if (L.stage === "school" && (L.year === 6 || L.year === 9 || L.year === 12)) L.snap[L.year] = { p, kind, mean: mean(L), envP: envPercentile(L) };
  if (L.stage === "school" && L.year === 12) L.countsSchool = { ...c };
  if (L.stage !== "school" && yearsInStage(L) === 0) L.snap[L.stage] = { p, kind, mean: mean(L), envP: envPercentile(L) };
  seasonStats(L);
  return { kind, prevKind, rank: clamp(Math.round((1 - p) * COHORT), 1, COHORT), p };
}

/* ---------- 分かれ道 ---------- */
export function forkOffer(L) {
  if (L.stage !== "school") return null;
  if (L.year === 6 && !("jh" in L.offer)) return percentile(L) >= COEF.offer.jh ? "jh" : null;
  if (L.year === 9 && !("hs" in L.offer)) return percentile(L) >= COEF.offer.hs ? "hs" : null;
  return null;
}
export function chooseFork(L, kind, elite) {
  if (kind === "jh") { L.jh = elite ? "club" : "school"; L.offer.jh = !!elite; }
  else if (kind === "hs") { L.hs = elite ? "elite" : "public"; L.offer.hs = !!elite; }
  return L.kind;
}

/* ---------- 大会 ---------- */
const RD_EJ = {
  local: [["地区大会 1回戦", "地区大会 1回戦敗退"], ["地区大会 2回戦", "地区大会 2回戦敗退"], ["地区大会 決勝", "地区大会 準優勝"], ["県大会 1回戦", "県大会出場"], ["県大会 準々決勝", "県大会ベスト8"], ["県大会 準決勝", "県大会ベスト4"], ["県大会 決勝", "県大会 準優勝"]],
  nat: [["全国大会 1回戦", "全国大会出場"], ["全国大会 2回戦", "全国大会ベスト16"], ["全国大会 準々決勝", "全国大会ベスト8"], ["全国大会 準決勝", "全国大会ベスト4"], ["全国大会 決勝", "全国大会 準優勝"]],
  win: "全国大会 優勝",
};
const RD_H = {
  local: [["地方大会 1回戦", "地方大会 1回戦敗退"], ["地方大会 2回戦", "地方大会 2回戦敗退"], ["地方大会 3回戦", "地方大会 3回戦敗退"], ["地方大会 4回戦", "地方大会ベスト16"], ["地方大会 準々決勝", "地方大会ベスト8"], ["地方大会 準決勝", "地方大会ベスト4"], ["地方大会 決勝", "地方大会 準優勝"]],
  nat: [["甲子園 1回戦", "甲子園 1回戦敗退"], ["甲子園 2回戦", "甲子園 2回戦敗退"], ["甲子園 3回戦", "甲子園ベスト16"], ["甲子園 準々決勝", "甲子園ベスト8"], ["甲子園 準決勝", "甲子園ベスト4"], ["甲子園 決勝", "甲子園 準優勝"]],
  win: "甲子園 優勝",
};
const TOUR_TITLE = { e: "小学生最後の大会", j: "中学最後の大会", h: "最後の夏" };
export function tourEnv(L, stage) { return stage === "e" ? "all" : stage === "j" ? (L.jh === "club" ? "elite" : "public") : (L.hs === "elite" ? "elite" : "public"); }
export function tourSelf(L, stage) {
  const T = COEF.tour[stage], k = L.kind;
  return (k === "reg" || k === "star") ? T.self * (envPercentile(L) - 0.5) + (k === "star" ? T.star : 0) : 0;
}
export function tournament(L, stage) {
  if (L.tour[stage]) return L.tour[stage];
  const T = COEF.tour[stage], D = stage === "h" ? RD_H : RD_EJ, env = tourEnv(L, stage), self = tourSelf(L, stage);
  const theta = T.base[env] + self + T.sd * gauss(L);
  L.tourIn[stage] = { env, self };
  const all = [...D.local, ...D.nat].map(r => r[0]), rounds = [];
  let label = D.win, wins = 0;
  for (let r = 0; r < all.length; r++) {
    const nat = r >= D.local.length, opp = nat ? T.n0 + T.nstep * (r - D.local.length) : T.o0 + T.step * r;
    const win = L.rng() < Math.min(0.99, sigm(theta - opp) * 1.15);
    rounds.push({ name: all[r], win });
    if (!win) { label = (nat ? D.nat[r - D.local.length] : D.local[r])[1]; break; }
    wins++;
  }
  const top = rounds.length > D.local.length || (rounds.length === D.local.length && rounds[rounds.length - 1].win);
  const out = { title: TOUR_TITLE[stage], rounds, all, label, depth: wins / all.length, top, line: tourLine(L, rounds, stage) };
  L.tour[stage] = out;
  return out;
}
function tourLine(L, rounds, stage) {
  const k = L.kind, g = rounds.length, v = valsObj(L), ref = refMean(L), pit = L.role === "pitcher";
  const add = stage === "h" ? L.stats.hs : null;
  if (k === "stand" || k === "rookie") return "スタンドで応援";
  if (k === "bench") {
    if (L.rng() < 0.5) return "ベンチから声を送った";
    const n = rnd(L, 1, Math.min(2, g));
    if (pit) { const ip = rnd(L, 1, 3), er = L.rng() < 0.5 ? 0 : rnd(L, 1, 2); if (add) { add.g += n; add.ip += ip; add.er += er; add.so += rnd(L, 0, ip); } return `${n}試合 ${ip}回 ${er ? er + "失点" : "無失点"}`; }
    const ab = n, h = L.rng() < clamp(.25 + (v.contact - ref) * .005, .1, .6) ? 1 : 0;
    if (add) { add.g += n; add.ab += ab; add.h += h; add.rbi += h && L.rng() < .4 ? 1 : 0; }
    return `代打で${ab}打数${h}安打`;
  }
  if (pit) {
    const share = k === "star" ? 0.8 : 0.4, ip = Math.max(1, Math.round(g * 9 * share * (0.8 + 0.3 * L.rng())));
    const era = clamp(3.0 - (mean(L) - ref) * 0.08 + gauss(L) * 0.9, 0, 9), er = Math.round(era * ip / 9);
    const won = rounds.filter(r => r.win).length, lost = g - won;
    const w = Math.round(won * share + 0.2 * L.rng()), l = lost && L.rng() < share + 0.1 ? 1 : 0;
    if (add) { add.g += g; add.ip += ip; add.er += er; add.w += w; add.l += l; add.so += Math.round(ip * clamp(6.4 + (v.velocity + v.breaking - 2 * ref) * 0.07, 2.5, 14) / 9); }
    return `${g}試合 ${w}勝${l}敗 防御率${(er * 9 / ip).toFixed(2)}`;
  }
  const ab = Math.round(g * (k === "star" ? 4 : 3.6)), p = clamp(.27 + (v.contact - ref) * .0045 + gauss(L) * .04, .08, .6);
  let h = 0; for (let i = 0; i < ab; i++) if (L.rng() < p) h++;
  const hrp = Math.min(.25, 0.012 * Math.pow(1.072, v.power - ref)); let hr = 0; for (let i = 0; i < h; i++) if (L.rng() < hrp / p) hr++;
  if (add) { add.g += g; add.ab += ab; add.h += h; add.hr += hr; add.rbi += Math.round(hr * 1.5 + (h - hr) * 0.35); }
  return `${g}試合 打率${fmtAvg(ab ? h / ab : 0)} ${hr}本`;
}

/* ---------- 背番号 ---------- */
const NUMBER = { 投手: 1, 捕手: 2, 一塁手: 3, 二塁手: 4, 三塁手: 5, 遊撃手: 6, 左翼手: 7, 中堅手: 8, 右翼手: 9 };
export function uniformNumber(L) {
  if (L.uniform) return L.uniform;
  const k = L.kind, pit = L.role === "pitcher", elite = L.hs === "elite";
  let u;
  if (k === "star") u = { number: pit ? 1 : (NUMBER[L.pos] || 3), kind: "star", label: pit ? "エース" : "4番" };
  else if (k === "reg") u = { number: pit ? 10 : (NUMBER[L.pos] || 3), kind: "reg", label: "スタメン" };
  else if (k === "bench") u = { number: rnd(L, 11, elite ? 20 : 18), kind: "bench", label: "ベンチ入り" };
  else u = { number: 0, kind: "stand", label: "ベンチ外" };
  L.uniform = u;
  return u;
}

/* ---------- 進路 ---------- */
export function scoutScore(L, stage) {
  const S = COEF.scout, m = mean(L), mx = Math.max(...L.vals);
  let s = m + S.best * (mx - m);
  const k = L.kind in ROLE_RANK ? L.kind : "stand";
  if (stage === "hs") { s += L.hs === "elite" ? S.role.elite[k] + S.eliteShift : S.role.public[k]; const t = L.tour.h; if (t) s += S.tour * t.depth + (t.top ? S.top : 0); }
  else s += (stage === "col" ? S.roleCol : S.roleCorp)[k];
  return s + S.luck * gauss(L);
}
const draftRound = (L, margin, sd, ikusei) => { const lam = 0.45 * sd; return clamp(Math.ceil((ikusei ? 5 : 7) * Math.exp(-Math.max(0, margin) / lam)), 1, 10); };
function makeDraft(L, from, ikusei, margin, sd, age) {
  const d = { round: draftRound(L, margin, sd, ikusei), ikusei, team: pick(L, TEAMS), from, age };
  L.draft = d; L.stage = "pro"; L.reach = "pro"; L.stageYear = 0; L.rush = 0;
  return { type: "draft", round: d.round, ikusei: d.ikusei, team: d.team, from: d.from };
}
const AFTER = {
  school: { star: ["草野球で4番を打っている", "草野球のエースとして投げている"], reg: ["地元の草野球チームの中心", "会社の草野球で頼りにされている"], bench: ["母校で後輩を教えている", "少年野球のコーチになった"], stand: ["週末はバッティングセンターに通う", "高校野球を毎年見に行く", "子どもとキャッチボールをしている"] },
  college: { star: ["草野球で敵なしの4番", "高校野球の監督を目指している"], reg: ["会社の草野球で頼りにされている", "母校のコーチになった"], bench: ["少年野球のコーチになった", "大学の仲間と草野球を続けている"], stand: ["週末はバッティングセンターに通う", "野球の記録員として球場に通う"] },
  corp: { star: ["会社に残り、野球部の監督になった", "独立リーグのコーチになった"], reg: ["会社で営業の主力になった", "地元で野球教室を開いた"], bench: ["会社の仲間と草野球を続けている", "少年野球のコーチになった"], stand: ["会社員として働きながら草野球", "球場の近くで店を開いた"] },
};
function retireAfter(L, where) {
  const k = L.kind in AFTER.school ? L.kind : "stand", list = AFTER[where][k];
  const line = where === "school" && k === "star" ? list[L.role === "pitcher" ? 1 : 0] : pick(L, list);
  return L.role === "pitcher" ? line.replace("敵なしの4番", "敵なしのエース") : line;   // 投手に打者の言い方を出さない
}
function goCorp(L, from) {
  const R = COEF.role[L.role].hs;
  const kind = L.rng() < R.socialShare ? "社会人" : "独立リーグ", years = kind === "社会人" ? 2 : (L.rng() < 0.5 ? 2 : 3);
  L.stage = "corp"; L.reach = "corp"; L.corpKind = kind; L.corpYears = years; L.corpFrom = from; L.stageYear = 0; L.kind = "rookie";
  return { type: "corp", kind, years };
}
export function nextStep(L) {
  const R = COEF.role[L.role];
  if (L.stage === "school") {
    const s = scoutScore(L, "hs"), H = R.hs, z = (s - H.mu) / H.sd;
    L.scout.hs = s;
    if (s >= H.tIkusei - H.cand) L.scout.cand = true;
    if (s >= H.tShihai) return makeDraft(L, "高校", false, s - H.tShihai, H.sd, 19);
    if (s >= H.tIkusei) return makeDraft(L, "高校", true, s - H.tIkusei, H.sd, 19);
    if (L.rng() < sigm(H.c0 + H.c1 * z)) { L.stage = "college"; L.reach = "college"; L.stageYear = 0; L.kind = "rookie"; return { type: "college" }; }
    if (L.rng() < sigm(H.k0 + H.k1 * z)) return goCorp(L, "高校");
    L.stage = "done"; L.after = retireAfter(L, "school");
    return { type: "retire", after: L.after };
  }
  if (L.stage === "college") {
    const s = scoutScore(L, "col"), C = R.col, z = (s - C.mu) / C.sd;
    L.scout.col = s;
    if (s >= C.tIkusei - C.cand) L.scout.cand = true;
    if (s >= C.tShihai) return makeDraft(L, "大学", false, s - C.tShihai, C.sd, 23);
    if (s >= C.tIkusei) return makeDraft(L, "大学", true, s - C.tIkusei, C.sd, 23);
    if (L.rng() < sigm(C.k0 + C.k1 * z)) return goCorp(L, "大学");
    L.stage = "done"; L.after = retireAfter(L, "college");
    return { type: "retire", after: L.after };
  }
  if (L.stage === "corp") {
    const s = scoutScore(L, "corp"), K = R.corp;
    L.scout.corp = s;
    if (s >= K.tDraft - K.cand) L.scout.cand = true;
    if (s >= K.tDraft) {
      const ik = L.rng() < (L.corpKind === "独立リーグ" ? K.ikuseiIndy : K.ikuseiSocial);
      return makeDraft(L, L.corpKind === "独立リーグ" ? "独立リーグ" : "社会人", ik, s - K.tDraft, K.sd, (L.corpFrom === "大学" ? 23 : 19) + L.corpYears);
    }
    L.stage = "done"; L.after = retireAfter(L, "corp");
    return { type: "retire", after: L.after };
  }
  return null;
}

/* ---------- プロ ---------- */
const skill = L => { const m = mean(L); return m + COEF.scout.best * (Math.max(...L.vals) - m); };
function proGrow(L, age) {
  const P = COEF.pro, ea = age - P.typeShift[L.gtype];
  let base = (P.growth.find(([a]) => ea <= a) || P.growth[P.growth.length - 1])[1];
  base *= base > 0 ? TAL_M[L.talent] : (2 - TAL_M[L.talent]);
  for (let i = 0; i < L.n; i++) {
    const d = base + (i === L.good ? 0.25 : i === L.bad ? -0.15 : 0) + gauss(L) * P.growNoise;
    L.vals[i] = clamp(Math.round(L.vals[i] + d), 1, 100);
  }
}
function proStats(L, share, regular, inMLB, e) {
  const P = COEF.pro, v = valsObj(L), off = inMLB ? P.mlbOff : 0, ref = L.role === "pitcher" ? P.refP : P.ref, steady = 1.3 - v.mental / 150;
  const pre = inMLB ? "メジャー " : "";
  if (L.role === "fielder") {
    const games = regular ? Math.min(143, Math.round(143 * (0.84 + 0.16 * L.rng()))) : Math.max(1, Math.round(share * 115));
    const pa = games * (regular ? 4.15 : 1.4 + 1.8 * share), ab = Math.round(pa * 0.885);
    const avg = clamp(.250 + (v.contact - off - ref) * P.avgK + gauss(L) * P.avgSd * steady, .120, .380);
    let h = Math.round(ab * avg), hrFloor = 0.002 + 0.004 * clamp((v.power - off - 30) / 60, 0, 1),   // 非力な打者でも年に1〜2本は出る(14年で0本のような並びを避ける)
      hr = Math.min(h, Math.round(ab * Math.min(P.hrCap, Math.max(hrFloor, P.hr0 * Math.pow(2, (v.power - off - P.refPow) / P.hrDiv))) * (0.75 + 0.5 * L.rng())));
    let rbi = Math.max(hr, Math.round(hr * 1.6 + (h - hr) * 0.3 + gauss(L) * 4));
    let sb = Math.round(games * Math.min(P.sbCap, P.sb0 * Math.pow(2, (v.speed - off - P.refPow) / P.sbDiv)) * (0.5 + L.rng()));
    h = Math.min(ab, Math.round(h * 1.15)); hr = Math.min(h, Math.round(hr * 1.15)); rbi = Math.max(hr, Math.round(rbi * 1.15)); sb = Math.round(sb * 1.15);
    return { games, ab, h, hr, rbi, sb, pa, line: `${pre}打率${fmtAvg(ab ? h / ab : 0)} ${hr}本 ${rbi}打点` + (sb >= 20 ? ` ${sb}盗塁` : "") };
  }
  const q = 0.35 * v.velocity + 0.30 * v.control + 0.35 * v.breaking - off;
  let era = clamp(3.50 - ((q * 0.85 + v.mental * 0.15) - ref) * P.eraK + gauss(L) * 0.55 * steady, 0.6, 9.9);
  era = Math.round(era / 1.15 * 100) / 100;
  const starter = v.stamina >= (v.velocity + v.control + v.breaking) / 3 - P.staGap;
  let games, ip, w, l, sv = 0, line;
  if (starter) {
    const gs = regular ? 20 + rnd(L, 0, 7) : Math.max(1, Math.round(share * 18));
    ip = gs * clamp(5.3 + (v.stamina - ref) * 0.05, 3.5, 7.8); games = gs + (regular ? rnd(L, 0, 2) : 0);
    const dec = gs * P.decShare, wp = clamp(.5 + (3.5 - era) * P.wpK + gauss(L) * .07, .12, .9);
    w = Math.round(dec * wp); l = Math.max(0, Math.round(dec) - w);
    line = `${pre}${w}勝${l}敗 防御率${era.toFixed(2)}`;
  } else {
    games = regular ? 42 + rnd(L, 0, 20) : Math.max(1, Math.round(share * 40));
    ip = games * (0.9 + 0.2 * L.rng());
    const closer = regular && e >= P.zCloser;
    sv = closer ? Math.round(games * (0.55 + 0.2 * L.rng())) : 0;
    w = Math.round(games * (0.03 + 0.06 * L.rng())); l = Math.round(games * (0.03 + 0.05 * L.rng()));
    line = `${pre}${games}試合 ${w}勝${l}敗${sv ? sv + "S" : ""} 防御率${era.toFixed(2)}`;
  }
  w = Math.round(w * 1.15); sv = Math.round(sv * 1.15);
  const so = Math.round(ip * 1.15 * clamp(P.so0 + ((v.velocity + v.breaking) / 2 - off - ref) * 0.14, 2.5, 13.8) / 9);
  return { games, ip, er: era * ip / 9, era, w, l, sv, so, starter, line };
}
function farmLine(L, ikusei, inMLB) {
  // 二軍・育成・マイナー: 一軍の基準より farmGap だけ低い相手と比べる(二軍の打率 .250〜.300・防御率 2.5〜4.5 くらい)
  const P = COEF.pro, v = valsObj(L), pre = inMLB ? "マイナー " : ikusei ? "育成 " : "二軍 ";
  if (L.role === "fielder") {
    const ref = P.ref - P.farmGap, avg = clamp(.265 + (v.contact - ref) * .0014 + gauss(L) * .012, .220, .330);
    return `${pre}打率${fmtAvg(avg)} ${Math.max(0, Math.round(P.farmHr * Math.pow(2, (v.power - (P.refPow - P.farmGap)) / 12) * (0.6 + 0.8 * L.rng())))}本`;
  }
  const ref = P.refP - P.farmGap, q = 0.35 * v.velocity + 0.30 * v.control + 0.35 * v.breaking;
  return `${pre}防御率${clamp(3.5 - ((q * 0.85 + v.mental * 0.15) - ref) * 0.05 + gauss(L) * 0.4, 1.8, 6.0).toFixed(2)}`;
}
const PRO_AFTER = ["球団のスカウトになった", "解説者として球場に通う", "少年野球の監督になった", "地元で飲食店を開いた", "球団のコーチになった", "会社員として第二の人生へ"];
export function proCareer(L) {
  if (L.pro) return L.pro;
  if (!L.draft) return null;
  const P = COEF.pro, R = COEF.role[L.role].pro, d = L.draft, pit = L.role === "pitcher", Lead = P.leader;
  let age = d.age - 1, n = 0, ikusei = d.ikusei, ikuseiYears = 0, shihaiYears = 0, inMLB = false, mlbBad = 0, majors = false;
  let everIchi = false, everReg = false, rookie = false, triple = false, meikyu = false, end = false, promoted = false;
  const tot = { games: 0, ab: 0, hits: 0, hr: 0, rbi: 0, sb: 0, wins: 0, losses: 0, saves: 0, so: 0, ip: 0, er: 0 };
  const titles = {}, seasons = [], recent = [], miles = new Set(), seasonStats = [];
  let peakTotal = -1, peakVals = L.vals.slice(), ichiGames = 0, mlbYears = 0;
  while (!end) {
    n++; age++;
    if (n > 1) proGrow(L, age);
    const t = total(L); if (t > peakTotal) { peakTotal = t; peakVals = L.vals.slice(); }
    const z = (skill(L) - R.mu) / R.sd, mental = L.vals[L.n - 1];
    const e = z + gauss(L) * P.formSd * (1.2 - mental / 250);
    const flags = []; let hot = 0, level, line;
    if (ikusei) { ikuseiYears++; if (e >= P.zPromote) { ikusei = false; promoted = true; flags.push("支配下登録"); hot = 3; } }
    let share = 0, regular = false;
    if (!ikusei) {
      const eL = inMLB ? e - P.mlbGap : e;
      if (eL >= P.zReg) { regular = true; share = 1; } else if (eL >= P.zIchi) share = 0.1 + 0.8 * (eL - P.zIchi) / (P.zReg - P.zIchi);
    }
    if (share > 0) {
      const s = proStats(L, share, regular, inMLB, e);
      level = "一軍"; line = s.line; tot.games += s.games; ichiGames += s.games;
      seasonStats.push({ n, regular, inMLB, ...s, line: undefined });
      if (!everIchi) { flags.push(inMLB ? "メジャーデビュー" : "一軍デビュー"); everIchi = true; hot = Math.max(hot, 3); }
      if (inMLB) mlbYears++;
      if (pit) { tot.wins += s.w; tot.losses += s.l; tot.saves += s.sv; tot.so += s.so; tot.ip += s.ip; tot.er += s.er; }
      else { tot.ab += s.ab; tot.hits += s.h; tot.hr += s.hr; tot.rbi += s.rbi; tot.sb += s.sb; }
      hot = Math.max(hot, regular ? 3 : 2);
      if (regular) {
        if (!everReg && !inMLB && n <= 4 && e >= P.zReg + 0.4 && L.rng() < 0.4) { flags.push("新人王"); rookie = true; hot = Math.max(hot, 5); }
        everReg = true;
        const got = [], tsh = pit ? P.titleShiftP : P.titleShift, lead = ([m, sd]) => m + sd * (gauss(L) + tsh);
        if (pit) {
          if (s.w >= lead(Lead.w)) got.push("最多勝");
          if (s.ip >= 143 && s.era <= Lead.era[0] + Lead.era[1] * (gauss(L) - tsh)) got.push("最優秀防御率");
          if (s.so >= lead(Lead.so)) got.push("最多奪三振");
          if (s.sv && s.sv >= lead(Lead.sv)) got.push("最多セーブ");
        } else {
          const a = s.ab ? s.h / s.ab : 0;
          if (s.pa >= 443 && a >= lead(Lead.avg)) got.push("首位打者");
          if (s.hr >= lead(Lead.hr)) got.push("本塁打王");
          if (s.rbi >= lead(Lead.rbi)) got.push("打点王");
          if (s.sb >= lead(Lead.sb)) got.push("盗塁王");
          if (s.h >= lead(Lead.hits)) got.push("最多安打");
          if (got.includes("首位打者") && got.includes("本塁打王") && got.includes("打点王")) { triple = true; flags.push("三冠王"); }
        }
        for (const g of got) { titles[g] = (titles[g] || 0) + 1; flags.push(g); }
        if (got.length) hot = 6; else if (pit ? (s.w >= 12 || s.sv >= 30 || s.era < 2.3) : (s.h >= 150 || s.hr >= 30)) hot = Math.max(hot, 4);
      }
      const ms = pit ? [[tot.wins, 100, "通算100勝"], [tot.wins, 200, "通算200勝"], [tot.saves, 100, "通算100セーブ"], [tot.saves, 250, "通算250セーブ"]]
        : [[tot.hits, 1000, "通算1000安打"], [tot.hits, 2000, "通算2000安打"], [tot.hr, 300, "通算300本塁打"], [tot.hr, 500, "通算500本塁打"]];
      for (const [x, th, name] of ms) if (x >= th && !miles.has(name)) { miles.add(name); flags.push(name); hot = Math.max(hot, 5); }
      if (!meikyu && (pit ? tot.wins >= 200 || tot.saves >= 250 : tot.hits >= 2000)) { meikyu = true; flags.push("名球会入り"); hot = 6; }
    } else {
      level = ikusei ? "育成" : "二軍"; line = farmLine(L, ikusei, inMLB);
      hot = Math.max(hot, 0);
      if (inMLB) mlbBad++;
    }
    // 次の年へ: メジャー・戦力外・引退
    if (inMLB && mlbBad >= 2) { inMLB = false; mlbBad = 0; flags.push("日本に復帰"); }
    if (!majors && !ikusei && n >= 3 && age >= P.mlbAgeLo && age <= P.mlbAgeHi && e >= P.zMLB && L.rng() < P.pMLB) { majors = true; inMLB = true; flags.push("メジャー移籍"); hot = 6; }
    recent.push(e); if (recent.length > 2) recent.shift();
    const perf = recent.reduce((a, b) => a + b, 0) / recent.length;
    let cut = false, retire = false;
    if (ikusei) { if ((ikuseiYears >= P.ikuseiCutYears && L.rng() < P.ikuseiCutP) || ikuseiYears >= 5) cut = true; }
    else if (!inMLB) {
      shihaiYears++;
      const grace = promoted ? 2 : (!d.ikusei && d.round <= 2 ? P.grace[0] : P.grace[1]);
      const keep = Math.min(P.keepMax, P.keep0 + P.keepYr * Math.max(0, shihaiYears - grace) + P.keepAge * Math.max(0, age - 30));
      if (shihaiYears >= 2 && perf < keep && L.rng() < P.cutP) cut = true;
    }
    if (!cut && age >= P.retireAge && L.rng() < P.retireP * (age - P.retireAge + 1) * (perf > P.zReg ? P.retireStar : 1)) retire = true;
    if (age >= 45) retire = true;
    if (cut) { flags.push("戦力外"); hot = Math.max(hot, 1); end = true; }
    else if (retire) { flags.push("引退"); end = true; }
    seasons.push({ n, age, level, line, flags, hot });
  }
  const totals = pit
    ? { games: tot.games, wins: tot.wins, losses: tot.losses, saves: tot.saves, so: tot.so, era: tot.ip > 0 ? Math.round(tot.er * 900 / tot.ip) / 100 : 0, ip: Math.round(tot.ip) }
    : { games: tot.games, hits: tot.hits, hr: tot.hr, rbi: tot.rbi, sb: tot.sb, avg: tot.ab > 0 ? Math.round(tot.hits / tot.ab * 1000) / 1000 : 0, ab: tot.ab };
  const titleList = Object.entries(titles).map(([k, c]) => c > 1 ? `${k}×${c}` : k);
  L.pro = { team: d.team, seasons, years: n, retiredAge: age, majors, meikyukai: meikyu, titles: titleList, totals, peakTotal };
  L.proMeta = { everIchi, everReg, rookie, triple, ichiGames, titleCount: Object.values(titles).reduce((a, b) => a + b, 0), titleKinds: Object.keys(titles), mlbYears, promoted, seasonStats };
  L.vals = peakVals; L.stage = "done";
  L.after = meikyu ? "監督として球団に戻った" : pick(L, PRO_AFTER);
  return L.pro;
}

/* ---------- 結果 ---------- */
const roleText = (L, k) => k === "star" ? (L.role === "pitcher" ? "エース" : "4番") : ({ rookie: "見習い", stand: "ベンチ外", bench: "ベンチ入り", reg: "スタメン" })[k] || "";
// 称号の一覧(条件が重なったら上にあるもの=珍しいものを優先)。すべて9文字以内
export const TITLE_RULES = [
  // プロ
  ["名球会の大投手", "ur", c => c.pro && c.pit && c.meikyu],
  ["名球会の大打者", "ur", c => c.pro && !c.pit && c.meikyu],
  ["三冠王", "ur", c => c.pro && c.M.triple],
  ["球界の顔", "ur", c => c.pro && c.M.titleCount >= 5],
  ["海を渡った男", "ur", c => c.pro && c.P.majors],
  ["絶対的守護神", "ur", c => c.pro && c.has("最多セーブ")],
  ["奪三振王", "ur", c => c.pro && c.has("最多奪三振")],
  ["最多勝投手", "ur", c => c.pro && c.has("最多勝")],
  ["精密機械", "ur", c => c.pro && c.has("最優秀防御率")],
  ["本塁打王", "ur", c => c.pro && c.has("本塁打王")],
  ["安打製造機", "ur", c => c.pro && (c.has("首位打者") || c.has("最多安打"))],
  ["勝負強い主砲", "ur", c => c.pro && c.has("打点王")],
  ["韋駄天", "ur", c => c.pro && c.has("盗塁王")],
  ["百勝投手", "ssr", c => c.pro && c.pit && c.P.totals.wins >= 100],
  ["千本安打の職人", "ssr", c => c.pro && !c.pit && c.P.totals.hits >= 1000],
  ["守護神", "ssr", c => c.pro && c.pit && c.P.totals.saves >= 100],
  ["育成の星", "ssr", c => c.pro && c.D.ikusei && c.M.everIchi],
  ["新人王", "ssr", c => c.pro && c.M.rookie],
  ["鉄人", "ssr", c => c.pro && !c.pit && c.P.totals.games >= 1500],
  ["中継ぎの鉄人", "ssr", c => c.pro && c.pit && c.P.totals.games >= 450],
  ["いぶし銀", "ssr", c => c.pro && c.P.years >= 15],
  ["先発の柱", "ssr", c => c.pro && c.pit && c.P.totals.wins >= 50],
  ["主力打者", "ssr", c => c.pro && !c.pit && c.P.totals.hits >= 500],
  ["中継ぎ職人", "ssr", c => c.pro && c.pit && c.P.totals.games >= 200],
  ["一軍の名脇役", "ssr", c => c.pro && c.M.ichiGames >= 300],
  ["未完の大器", "ssr", c => c.pro && !c.D.ikusei && c.D.round === 1 && !c.M.everIchi],
  ["育成の苦労人", "ssr", c => c.pro && c.D.ikusei && !c.M.everIchi],
  ["二軍の主", "ssr", c => c.pro && !c.M.everIchi && c.P.years >= 6],
  ["幻の一軍", "ssr", c => c.pro && !c.M.everIchi],
  ["プロの門をくぐる", "ssr", c => c.pro && c.P.years <= 3],
  ["プロ野球選手", "ssr", c => c.pro],
  // プロに行かなかった人
  ["幻のドラフト候補", "sr", c => c.cand],
  ["甲子園の優勝投手", "sr", c => c.koshienWin && c.pit && c.k12 === "star"],
  ["夏の頂点", "sr", c => c.koshienWin && c.inBench],
  ["甲子園のエース", "sr", c => c.koshien && c.pit && c.k12 === "star"],
  ["甲子園の4番", "sr", c => c.koshien && !c.pit && c.k12 === "star"],
  ["甲子園を沸かせた", "sr", c => c.koshien && c.k12 === "reg"],
  ["甲子園の土を踏んだ", "sr", c => c.koshien && c.k12 === "bench"],
  ["独立リーグの星", "sr", c => c.corp === "独立リーグ" && c.kc === "star"],
  ["夢を追う男", "sr", c => c.corp === "独立リーグ"],
  ["社会人の大黒柱", "sr", c => c.corp === "社会人" && c.kc === "star"],
  ["残業後の素振り", "sr", c => c.corp === "社会人"],
  ["大学のエース", "sr", c => c.college && c.pit && c.kcol === "star"],
  ["大学の主砲", "sr", c => c.college && !c.pit && c.kcol === "star"],
  ["大学のレギュラー", "sr", c => c.college && c.kcol === "reg"],
  ["4年間ベンチ組", "sr", c => c.college && c.kcol === "bench"],
  ["4年間の球拾い", "sr", c => c.college],
  ["アルプスの応援団", "r", c => c.koshien],
  ["覚醒した凡人", "r", c => c.L.counts.freeze > 0],
  ["元・日本一", "r", c => c.L.tour.e && c.L.tour.e.label === "全国大会 優勝" || c.L.tour.j && c.L.tour.j.label === "全国大会 優勝"],
  ["あと一歩の夏", "r", c => c.L.tour.h && c.L.tour.h.label === "地方大会 準優勝" && c.inBench],
  ["遅咲きの4番", "r", c => !c.pit && c.k12 === "star" && c.L.gtype === 2 && c.k9 !== "star"],
  ["名門のエース", "r", c => c.elite && c.pit && c.k12 === "star"],
  ["名門の主砲", "r", c => c.elite && !c.pit && c.k12 === "star"],
  ["公立の星", "r", c => c.k12 === "star"],
  ["名門のレギュラー", "r", c => c.elite && c.k12 === "reg"],
  ["不動のスタメン", "r", c => c.k12 === "reg"],
  ["名門のベンチ入り", "r", c => c.elite && c.k12 === "bench"],
  ["ブルペン捕手", "r", c => c.L.pos === "捕手" && c.k12 === "bench"],
  ["二番手の意地", "r", c => c.pit && c.k12 === "bench"],
  ["代打の切り札", "r", c => c.k12 === "bench"],
  ["早すぎた全盛期", "n", c => c.L.gtype === 0 && c.k6 === "star"],
  ["元神童", "n", c => c.k6 === "star"],
  ["眠れる大器", "n", c => c.elite && c.p12 >= 0.9],
  ["スタンドの応援団長", "n", c => c.elite],
  ["声出し番長", "n", c => true],
];
function tierOf(c) {
  if (c.pro) return (c.P.titles.length || c.P.majors || c.meikyu) ? "ur" : "ssr";
  if ((c.koshien && c.inBench) || c.college || c.corp || c.cand) return "sr";
  if (c.inBench) return "r";
  return "n";
}
const statItems = (L, st, label) => {
  if (L.role === "pitcher") return { label, items: [["勝利", String(st.w)], ["防御率", fmtEra(st.er, st.ip)], ["奪三振", fmt(st.so)]] };
  return { label, items: [["打率", st.ab ? fmtAvg(st.h / st.ab) : "---"], ["本塁打", String(st.hr)], ["盗塁", String(st.sb)]] };
};
const shortStat = (L, st) => L.role === "pitcher" ? `通算${st.w}勝 防御率${fmtEra(st.er, st.ip)}` : `通算打率${st.ab ? fmtAvg(st.h / st.ab) : "---"} ${st.hr}本`;
export function result(L) {
  const P = L.pro, M = L.proMeta || {}, D = L.draft || {}, pit = L.role === "pitcher", t = L.tour.h;
  const s12 = L.snap[12] || { kind: L.kind, p: percentile(L) };
  const k12 = s12.kind, inBench = k12 === "star" || k12 === "reg" || k12 === "bench";
  const ctx = {
    L, P, M, D, pit, pro: !!P, meikyu: !!(P && P.meikyukai), has: name => !!(M.titleKinds && M.titleKinds.includes(name)),
    k6: L.snap[6] && L.snap[6].kind, k9: L.snap[9] && L.snap[9].kind, k12, p12: s12.p, inBench, elite: L.hs === "elite",
    koshien: !!(t && t.top), koshienWin: !!(t && t.label === RD_H.win),
    cand: !P && !!L.scout.cand, college: L.reach === "college" || L.stats.college.g > 0 || !!L.snap.college,
    kcol: L.snap.college && L.snap.college.kind, corp: L.corpKind, kc: L.snap.corp && L.snap.corp.kind,
  };
  ctx.college = !!L.snap.college;
  const rule = TITLE_RULES.find(r => r[2](ctx));
  const title = rule[0], tier = tierOf(ctx);
  // 経歴
  const tl = x => x ? x.label : "";
  const rows = [];
  const eRow = ["小6", tl(L.tour.e), roleText(L, ctx.k6)], jRow = ["中3", tl(L.tour.j), roleText(L, ctx.k9)];
  const u = L.uniform, hRow = ["高3夏", tl(t), u && u.number ? "背番号" + u.number : "背番号なし"];
  const later = [];
  if (L.snap.college) later.push(["大学", `4年間 ${shortStat(L, L.stats.college)}`, roleText(L, ctx.kcol)]);
  if (L.snap.corp) later.push([L.corpKind === "独立リーグ" ? "独立L" : "社会人", `${L.corpYears}年 ${shortStat(L, L.stats.corp)}`, roleText(L, ctx.kc)]);
  if (P) {
    const from = { 高校: "高卒", 大学: "大卒", 社会人: "社会人", 独立リーグ: "独立L" }[D.from] || "";
    later.push(["ドラフト", `${D.ikusei ? "育成" : ""}${D.round}位 ${D.team}`, from]);
    later.push(["プロ", `${P.years}年 ${P.retiredAge}歳で引退`, M.everIchi ? `${P.majors ? "日米" : "一軍"}${fmt(P.totals.games)}試合` : "一軍出場なし"]);
  }
  if (!later.length) rows.push(eRow, jRow, hRow);
  else { rows.push(hRow, ...later.slice(-3)); if (rows.length < 4) rows.unshift(jRow); }
  // 成績
  let stat;
  if (P && L.proMeta && L.proMeta.everIchi) {   // 一軍に出ないまま終わった人は、プロ入り前の成績を出す(0が並ぶのを避ける)
    const T = P.totals;
    if (pit) stat = T.saves > T.wins * 2 ? { label: "プロ通算", items: [["登板", fmt(T.games)], ["セーブ", fmt(T.saves)], ["防御率", T.games ? T.era.toFixed(2) : "---"]] }
      : { label: "プロ通算", items: [["勝利", fmt(T.wins)], ["防御率", T.games ? T.era.toFixed(2) : "---"], ["奪三振", fmt(T.so)]] };
    else stat = { label: "プロ通算", items: [["打率", T.ab ? fmtAvg(T.avg) : "---"], ["安打", fmt(T.hits)], ["本塁打", fmt(T.hr)]] };
  } else if (L.snap.college) stat = statItems(L, L.stats.college, "大学通算");
  else stat = statItems(L, L.stats.hs, "高校通算");
  const rk = rank(L), tot = total(L);
  const TIER_JP = { n: "", r: "", sr: "", ssr: "【プロ入り】", ur: "【伝説】" };
  let share = `野球人生スロットで「${title}」になった。総合${tot}・同学年${fmt(COHORT)}人中${fmt(rk)}位${TIER_JP[tier]}`;
  const last = rows[rows.length - 1], extra = ` ${last[0]}：${last[1]}`;
  const tag = " #野球人生スロット";
  if (!extra.includes("---") && (share + extra + tag).length <= 120) share += extra;   // 成績が付かなかった行(打率--- など)は投稿文に入れない
  share = (share + tag).slice(0, 120);
  return { title, tier, hist: rows, stat, rank: rk, total: tot, talent: L.talent + 1, gtype: TYPES[L.gtype], after: L.after || null, share };
}

/* ---------- 画面なしで1人ぶん ---------- */
function spinStage(L, policy) {
  while (yearsInStage(L) > 0) {
    const o = rollYear(L, null); applyGains(L, o); endYear(L, o);
    if (policy.onYear) policy.onYear(L);
    if (L.stage === "school" && (L.year === 6 || L.year === 9)) {
      tournament(L, L.year === 6 ? "e" : "j");
      const f = forkOffer(L);
      if (f) chooseFork(L, f, !!policy.fork(L, f));
      else L.offer[L.year === 6 ? "jh" : "hs"] = null;
    }
  }
}
export function simulate(role, rng, policy = {}) {
  const pol = { fork: (L) => L.rng() < 0.5, ...policy };
  const L = newLife({ role, rng });
  spinStage(L, pol);
  uniformNumber(L); tournament(L, "h");
  let step = nextStep(L);
  if (pol.onStep) pol.onStep(L, step);
  while (L.stage === "college" || L.stage === "corp") {
    spinStage(L, pol);
    step = nextStep(L);
    if (pol.onStep) pol.onStep(L, step);
  }
  if (L.stage === "pro") proCareer(L);
  const r = result(L);
  r.L = L;
  return r;
}
