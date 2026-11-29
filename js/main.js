import { Sound } from "./audio.js";
import { createFx, RAINBOW, GOLDS } from "./fx.js";
import * as E from "./engine.js";
import { renderCardPNG } from "./share.js";
import { storeLink, WAITLIST_URL, IS_LOCAL, QUOTE_URL } from "./config.js";

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pickW = w => { let u = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { u -= w[i]; if (u < 0) return i; } return w.length - 1; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const fmt = n => Number(n).toLocaleString("ja-JP");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const DEMO = IS_LOCAL && new URLSearchParams(location.search).has("demo");
const URL_SEED = IS_LOCAL && new URLSearchParams(location.search).has("seed") ? Number(new URLSearchParams(location.search).get("seed")) >>> 0 : null;   // ?demo を付けると見本メニュー(演出の呼び出し・音の聞き比べ)が出る
document.body.classList.toggle("is-demo", DEMO);

const LO = [0, 1, 3, 5, 7, 10, 15], HI = [0, 2, 4, 6, 9, 13, 20];   // 回っている間に流れる数字の見た目用(抽選は engine.js)
const POS = ["捕手", "一塁手", "二塁手", "三塁手", "遊撃手", "左翼手", "中堅手", "右翼手"];
const SEI = ["佐藤", "鈴木", "高橋", "田中", "伊藤", "渡辺", "山本", "中村", "小林", "加藤", "吉田", "山田", "松本", "井上", "木村", "清水", "斎藤", "山口", "池田", "橋本", "石川", "前田", "藤田", "岡田"];
const MEI = ["陽翔", "蓮", "湊", "悠真", "大和", "颯太", "樹", "陸", "翔", "健太", "大翔", "蒼", "律", "朝陽", "悠人", "一輝", "拓海", "航", "颯", "晴"];

/* ---------- 端末に残すもの(回数・最高順位・前回の入力) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem("cs_" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("cs_" + k, JSON.stringify(v)); } catch { /* 保存できなくても遊べる */ } },
};

/* ---------- 状態 ---------- */
let L = null;                                   // いまの人生(engine.js が持つ)
const U = { busy: false, skip: false, force: null, extra: [], png: null, result: null, proDone: false };
const total = () => E.total(L);

/* ---------- 画面の部品 ---------- */
const phone = $("phone"), cab = $("cab"), reelsEl = $("reels"), spinBtn = $("spinBtn");
const fx = createFx($("fx"));
const at = el => { const a = el.getBoundingClientRect(), b = phone.getBoundingClientRect(); return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 }; };
const retrigger = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const wait = (ms, hard) => sleep(U.skip && !hard ? Math.min(ms, 25) : ms);
const tapOn = el => new Promise(r => el.addEventListener("click", function h() { el.removeEventListener("click", h); r(); }));
let toastTimer = 0;
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("on"), 1800); }
const SCREENS = ["scrTitle", "scrSlot", "scrFork", "scrCup", "scrPath", "scrPro", "scrResult"];
function show(id) { SCREENS.forEach(k => { const el = $(k); el.classList.toggle("is-on", k === id); el.classList.remove("is-in"); }); retrigger($(id), "is-in"); }
const onScreen = id => $(id).classList.contains("is-on");

function cellHTML(tier, gain, mid) { return `<div class="cell t${tier}${mid ? " mid" : ""}"><b>+${gain}</b></div>`; }
function randCell() { const t = pickW([6, 30, 24, 14, 7, 3, 1]); return cellHTML(t, rnd(LO[t], HI[t]), false); }

function buildRail() {
  const groups = [["小学", 6], ["中学", 3], ["高校", 3], ...U.extra.map(x => [x.label, x.n])];
  $("rail").innerHTML = groups.map(([label, n]) => `<div class="grp" style="flex:${n}"><div class="lamps">${"<i class=\"lamp\"><i class=\"lf\"></i><i class=\"lr\"></i></i>".repeat(n)}</div><span class="glabel">${label}</span></div>`).join("");
}
function paintRail(now = L.year) {
  [...document.querySelectorAll(".rail .lamp")].forEach((el, i) => {
    el.className = "lamp" + (i === now ? " now" : "") + (L.rushYears[i] ? " rush" : "");
    if (L.lamps[i] != null) el.dataset.t = L.lamps[i]; else delete el.dataset.t;
  });
}
function buildReels() {
  reelsEl.dataset.role = L.role;
  reelsEl.innerHTML = L.abil.map(([, label], i) => `
    <div class="reel${i === L.good ? " good" : ""}" data-i="${i}">
      <div class="rhead"><span class="rname${label.length > 4 ? " sm" : ""}">${label}</span><span class="pl-main"><span class="grade"></span><span class="val"></span></span></div>
      <div class="win"><div class="strip">${randCell()}${cellHTML(0, 0, true)}${randCell()}</div><i class="win-ring"></i></div>
      <div class="gauge"><i></i></div>
    </div>`).join("");
  document.querySelectorAll(".reel .cell.mid b").forEach(b => { b.textContent = "?"; b.parentElement.className = "cell t0 mid"; });
  L.vals.forEach((_, i) => paintPlate(i, false));
}
const reelEl = i => reelsEl.children[i];
function paintPlate(i, animate) {
  const el = reelEl(i), v = L.vals[i], [, letter, col] = E.gradeOf(v), g = el.querySelector(".grade"), val = el.querySelector(".val");
  val.innerHTML = L.abil[i][0] === "velocity" ? `${E.kmh(v)}<small>km</small>` : String(v);
  const changed = g.textContent && g.textContent !== letter;
  g.textContent = letter; g.style.color = col; g.style.textShadow = `0 0 14px ${col}88`;
  const bar = el.querySelector(".gauge i"); bar.style.width = v + "%"; bar.style.background = col;
  if (animate) { retrigger(val, "bump"); if (changed) { retrigger(g, "pop"); return true; } }
  return false;
}
function marquee(text, mode = "") { const m = $("marquee"); m.dataset.mode = ""; void m.offsetWidth; m.dataset.mode = mode; $("marqueeText").textContent = text; }
function paintTotal(from, to, delta) {
  const el = $("totalNum");
  if (from === to) { el.textContent = to; return; }
  const t0 = performance.now(), dur = 520; let lastShown = from;
  (function step(now) {
    const k = clamp((now - t0) / dur, 0, 1), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (v !== lastShown) { el.textContent = v; lastShown = v; if (v % 2 === 0) Sound.count(k); }
    if (k < 1) requestAnimationFrame(step); else retrigger(el.parentElement, "bump");
  })(t0);
  const d = $("totalDelta"); d.textContent = "+" + delta; retrigger(d, "show");
}
function paintRank() {
  const el = $("totalRank"), prev = Number(el.dataset.rank || E.COHORT), rank = L.year === 0 ? E.COHORT : E.rank(L);
  el.innerHTML = L.year === 0 ? `同学年の高校球児<b>${fmt(E.COHORT)}<small>人</small></b>` : `同学年 ${fmt(E.COHORT)}人中<b>${fmt(rank)}<small>位</small></b>`;
  el.classList.toggle("up", L.year > 0 && rank < prev); el.dataset.rank = rank;
}
function setSpinLabel() { const t = "回す"; $("spinLabel").textContent = t; $("spinLabel2").textContent = t; }
function paintHud(pop) {
  $("yearMain").textContent = E.yearLabel(L); if (pop) retrigger($("yearMain"), "pop");
  $("yearTeam").textContent = E.teamLabel(L); paintRail();
}

/* ---------- 立場の表示 ---------- */
const ROLE_LABEL = { rookie: "見習い", stand: "ベンチ外", bench: "ベンチ入り", reg: "スタメン", star: "" };
const ROLE_RANK = { rookie: 0, stand: 0, bench: 1, reg: 2, star: 3 };
const roleText = k => k === "star" ? (L.role === "pitcher" ? "エース" : "4番") : ROLE_LABEL[k] ?? "";
function paintRole(kind, prev, announce) {
  const chip = $("roleChip"); chip.dataset.kind = kind; chip.textContent = roleText(kind);
  if (!announce || kind === prev) return;
  retrigger(chip, "pop");
  if (ROLE_RANK[kind] > ROLE_RANK[prev]) {
    marquee(kind === "star" ? (L.role === "pitcher" ? "エースの座をつかんだ" : "4番に抜てき") : kind === "reg" ? "スタメン昇格" : "ベンチ入り", "up"); Sound.role(true);
    const c = at(chip); fx.burst(c.x, c.y, { n: 16, colors: kind === "star" ? GOLDS : ["#ff2e4d", "#fff"], speed: 260, life: .6, gravity: 300 });
  } else if (ROLE_RANK[kind] < ROLE_RANK[prev]) { marquee(kind === "stand" ? "ベンチから外れた" : "控えに回った", "info"); Sound.role(false); }
}

/* ---------- 演出 ---------- */
// 前の場面の演出(文字・光・カットイン)が次の画面に残らないよう消す
function clearOverlays() { ["ovWord", "ovFlash", "ovEdge", "ovCut"].forEach(id => $(id).classList.remove("go")); }
function flash(kind = "") { const el = $("ovFlash"); el.className = "ov-flash " + kind; retrigger(el, "go"); }
function edge(c) { const el = $("ovEdge"); el.dataset.c = c; retrigger(el, "go"); }
function word(text, sub = "", c = 5, long = false) {
  const el = $("ovWord"), len = Math.max(...text.split("\n").map(l => l.length));
  el.dataset.c = c; el.querySelectorAll(".w i").forEach(i => { i.textContent = text; });
  el.style.setProperty("--fs", len <= 2 ? "30cqw" : len === 3 ? "23cqw" : len === 4 ? "19cqw" : "15cqw");
  $("ovWordSub").textContent = sub; el.classList.toggle("long", long); retrigger(el, "go");
}
// 文字とカットインの演出が終わったら(見えなくなったら) go を外す。虹の文字・帯の流れは go の間だけ動くので、見えない演出を動かし続けない
$("ovWord").addEventListener("animationend", e => { if (e.target.id === "ovWord" && e.animationName === "wordIn") e.target.classList.remove("go"); });
$("ovCut").addEventListener("animationend", e => { if (e.target.id === "ovCut" && e.animationName === "cutIn") e.target.classList.remove("go"); });
// 袋文字の濃い縁。角が尖らないよう、影を円周に並べて作る
const ring = (r, n, color = "") => Array.from({ length: n }, (_, k) => `${(r * Math.cos(k * 2 * Math.PI / n)).toFixed(3)}em ${(r * Math.sin(k * 2 * Math.PI / n)).toFixed(3)}em 0 ${color}`.trim());
phone.style.setProperty("--sh-s", [...ring(0.07, 18), ...ring(0.04, 10)].join(","));
phone.style.setProperty("--sh-dark", [...ring(0.07, 18, "#2a0500"), ...ring(0.04, 10, "#2a0500")].join(","));
function cutIn(c) { Sound.cutIn(); const el = $("ovCut"); el.dataset.c = c; $("ovCutText").textContent = c === 6 ? "怪物か…" : c === 5 ? "本物だ" : "変わったな"; retrigger(el, "go"); }
function shake(long) { phone.classList.remove("shake", "shake-l", "shake-xl"); retrigger(phone, long === "xl" ? "shake-xl" : long ? "shake-l" : "shake"); }
let glowTimer = 0;
function glow(cls, ms) { phone.classList.remove("fx-gold", "fx-rainbow"); phone.classList.add(cls); clearTimeout(glowTimer); glowTimer = setTimeout(() => phone.classList.remove(cls), ms); }
function party(tier) {   // 画面全体のお祝い(5=金 / 6=虹)
  const c = at(phone);
  if (tier >= 6) { flash("rainbow"); fx.rain(RAINBOW, 150); fx.burst(c.x, c.y, { n: 120, colors: RAINBOW, speed: 700, life: 1.2 }); glow("fx-rainbow", 4000); shake(true); }
  else { flash("gold"); fx.rain(GOLDS, 90); fx.burst(c.x, c.y, { n: 80, colors: GOLDS, speed: 600, life: 1.1 }); glow("fx-gold", 3000); shake(); }
}

function startSpin(i) {
  const win = reelEl(i).querySelector(".win"), six = Array.from({ length: 6 }, randCell).join("");
  win.classList.remove("land", "slow", "reach"); delete win.dataset.t;
  win.querySelector(".strip").innerHTML = six + six; win.classList.add("spinning");
}
function stopReel(i, tier, gain, quiet) {
  const el = reelEl(i), win = el.querySelector(".win");
  win.classList.remove("spinning", "slow", "reach");
  win.querySelector(".strip").innerHTML = randCell() + cellHTML(tier, gain, true) + randCell();
  win.dataset.t = tier; retrigger(win, "land");
  L.vals[i] = Math.min(100, L.vals[i] + gain);
  const up = paintPlate(i, gain > 0);
  if (!quiet) Sound.stop(tier, i);
  if (up) setTimeout(() => Sound.gradeUp(i), 120);
  const c = at(win);
  if (quiet) { fx.burst(c.x, c.y, { n: 46, colors: RAINBOW, speed: 560, life: 1.1, size: 3.6 }); if (i === 0) { const m = at(cab); fx.ring(m.x, m.y, "#fff", 380, 16); } return; }
  if (up) { const g = at(el.querySelector(".grade")); fx.burst(g.x, g.y, { n: 12, colors: [E.gradeOf(L.vals[i])[2], "#fff"], speed: 200, life: .55, gravity: 200, kind: "star", size: 5 }); }
  if (tier === 3) fx.burst(c.x, c.y, { n: 10, colors: ["#27e07c", "#b9ffd9"], speed: 220, life: .5 });
  if (tier === 4) { fx.burst(c.x, c.y, { n: 30, colors: ["#ff2e4d", "#ff9aa8", "#fff"], speed: 420, life: .7 }); fx.ring(c.x, c.y, "#ff2e4d", 110, 8); shake(); }
  if (tier === 5) { fx.burst(c.x, c.y, { n: 80, colors: GOLDS, speed: 620, life: 1.0, size: 3.6 }); fx.burst(c.x, c.y, { n: 16, colors: GOLDS, speed: 300, life: .9, kind: "star", size: 9, gravity: 200 }); fx.ring(c.x, c.y, "#ffc93c", 220, 12); flash("gold"); shake(); glow("fx-gold", 2200); }
  if (tier === 6) { fx.burst(c.x, c.y, { n: 130, colors: RAINBOW, speed: 760, life: 1.2, size: 4 }); fx.burst(c.x, c.y, { n: 26, colors: RAINBOW, speed: 340, life: 1.1, kind: "star", size: 11, gravity: 160 }); fx.ring(c.x, c.y, "#fff", 300, 14); fx.ring(c.x, c.y, "#9a6bff", 200, 10); flash("rainbow"); shake(true); glow("fx-rainbow", 3200); fx.rain(RAINBOW, 90); }
}
// +0 → プツンと画面が切れる → 無音 → 大爆発で虹に変わる
async function reviveSeq(i, tier, gain) {
  const el = reelEl(i), win = el.querySelector(".win");
  await sleep(520);
  win.classList.add("dying"); Sound.yokoku(3); await sleep(560);
  Sound.cut(); const crt = $("ovCrt"); retrigger(crt, "on");
  await sleep(1350);
  crt.classList.remove("on"); win.classList.remove("dying");
  const f = $("ovFlash"); f.className = "ov-flash long rainbow"; retrigger(f, "go");
  Sound.boom(tier); shake("xl"); edge(tier); glow("fx-rainbow", 4200);
  win.querySelector(".strip").innerHTML = randCell() + cellHTML(tier, gain, true) + randCell();
  win.dataset.t = tier; retrigger(win, "land");
  L.vals[i] = Math.min(100, L.vals[i] + gain); const up = paintPlate(i, true); if (up) setTimeout(() => Sound.gradeUp(i), 300);
  const c = at(win), cols = RAINBOW;
  fx.burst(c.x, c.y, { n: 240, colors: cols, speed: 1150, life: 1.5, size: 4.4, gravity: 520 });
  fx.burst(c.x, c.y, { n: 60, colors: ["#fff", "#fff7c9"], speed: 1500, life: .7, size: 3, gravity: 0 });
  fx.burst(c.x, c.y, { n: 40, colors: cols, speed: 420, life: 1.4, kind: "star", size: 12, gravity: 140 });
  fx.ring(c.x, c.y, "#fff", 520, 22); setTimeout(() => fx.ring(c.x, c.y, cols[0], 420, 16), 110); setTimeout(() => fx.ring(c.x, c.y, cols[1], 320, 12), 230);
  fx.rain(cols, 150);
  word("復活", `${L.abil[i][1]} +${gain}`, tier, true);
  await sleep(2300);
}

/* ---------- 1年を回す ---------- */
async function spinYear() {
  if (U.busy) { U.skip = true; return; }
  if (!L || !["school", "college", "corp"].includes(L.stage) || E.yearsInStage(L) <= 0) return;
  U.busy = true; U.skip = false; Sound.init(); Sound.press();
  spinBtn.classList.add("is-busy");
  const f = U.force; U.force = null; document.querySelectorAll(".demo .armed").forEach(b => b.classList.remove("armed"));
  const first = L.year === 0, label = E.yearLabel(L), before = total(), prevKind = L.kind;
  const o = E.rollYear(L, f), n = L.n;
  if (!first) paintHud(true);
  delete cab.dataset.edge;

  if (o.rush === "in") { phone.classList.add("is-rush"); marquee("成長期RUSH 1年目　継続率60%", "rush"); word("成長期\nRUSH", "金と虹が出やすくなる", 6, true); flash("rainbow"); shake(true); fx.rain(RAINBOW, 110); Sound.rushIn(); await wait(1700, true); }
  else if (o.rush === "keep") { marquee(`成長期RUSH ${L.rush}年目　継続率60%`, "rush"); word("継続", `RUSH ${L.rush}年目`, 6); flash("rainbow"); Sound.rushKeep(); await wait(1000, true); }
  else if (o.rush === "end") { phone.classList.remove("is-rush"); marquee("成長期RUSH 終了", "info"); Sound.rushEnd(); await wait(500); }
  else if (!L.rush) marquee(label + "の成長");

  for (let i = 0; i < n; i++) startSpin(i);
  Sound.spinStart();

  if (o.freeze) {
    await sleep(650); Sound.cut(); $("ovBlack").classList.add("on");
    document.querySelectorAll(".win.spinning .strip").forEach(s => { s.style.animationPlayState = "paused"; });
    await sleep(1700);
    $("ovBlack").classList.remove("on"); flash("rainbow"); Sound.boom(6); word("覚醒", "全能力 +15", 6, true); shake("xl"); glow("fx-rainbow", 4200); fx.rain(RAINBOW, 160);
    for (let i = 0; i < n; i++) stopReel(i, 6, o.gains[i], true);
    await sleep(2400);
  } else {
    const lv = E.yokokuLevel(L, o);
    if (lv) {
      Sound.yokoku(lv);
      if (lv <= 5) cab.dataset.edge = lv;
      if (lv >= 4) edge(lv);
      if (lv === 6) glow("fx-rainbow", 2600);
      const cut = lv === 6 || (lv === 5 && Math.random() < .6) || (lv === 4 && Math.random() < .35);
      if (cut) { cutIn(lv); await wait(1050, lv >= 5); } else await wait(lv >= 4 ? 520 : 260);
    }
    await wait(420);
    const T = o.shown, idx = [...Array(n).keys()];
    for (const i of idx.filter(i => T[i] < 5).concat(idx.filter(i => T[i] >= 5))) {
      if (T[i] >= 5) {
        Sound.spinStop();
        reelEl(i).querySelector(".win").classList.add("slow", "reach"); Sound.reachStart(T[i] === 6);
        await wait(T[i] === 6 ? 1250 : 950, true); Sound.reachStop();
      }
      stopReel(i, T[i], i === o.revive ? 0 : o.gains[i]);
      if (T[i] === 6) { word("覚醒", `${L.abil[i][1]} +${o.gains[i]}`, 6); await wait(1500, true); }
      else if (T[i] === 5) await wait(700, true);
      else await wait(T[i] === 4 ? 230 : 135);
    }
    Sound.spinStop();
    if (o.revive >= 0) await reviveSeq(o.revive, o.tiers[o.revive], o.gains[o.revive]);
    else if (o.tiers.every(t => t >= 4)) { word("全開花", "すべての能力が大きく伸びた", 5, true); flash("gold"); shake(true); glow("fx-gold", 3000); fx.rain(GOLDS, 120, "confetti"); Sound.gold(); await wait(1600, true); }
  }

  const info = E.endYear(L, o), after = total();
  paintTotal(before, after, after - before); paintRank();
  const stageHead = L.year === 7 || L.year === 10 || L.year === 13;     // 進んだ先の1年目は、下がっても言わない
  paintRole(info.kind, prevKind, !stageHead || ROLE_RANK[info.kind] > ROLE_RANK[prevKind]);
  paintRail(-1);
  await sleep(U.skip ? 150 : 420);
  await afterYear();
  spinBtn.classList.remove("is-busy"); U.busy = false; U.skip = false;
}
async function afterYear() {
  if (L.stage === "school" && (L.year === 6 || L.year === 9)) {
    await sleep(350); await cup(L.year === 6 ? "e" : "j");
    const k = E.forkOffer(L);
    if (k && U.replay) { E.chooseFork(L, k, false); backToSlot(); marquee("誘いが来たが、地元を選んだ", "info"); }
    else if (k) await showFork(k);
    else { backToSlot(); marquee(L.year === 6 ? "中学の野球部へ" : "地元の公立へ進学", "info"); }
  } else if (L.stage === "school" && L.year === 12) { await sleep(350); await cup("h"); await path(); }
  else if ((L.stage === "college" || L.stage === "corp") && E.yearsInStage(L) <= 0) { await sleep(450); await path(); }
  else paintRail();
}
function backToSlot() {
  show("scrSlot"); if (L.rush) { phone.classList.add("is-rush"); Sound.bgm(true); }
  paintHud(false); paintRole(L.kind, L.kind, false); setSpinLabel();
}

/* ---------- 大会・背番号発表 ---------- */
async function cup(stage) {
  phone.classList.remove("is-rush"); Sound.bgm(false); fx.clear();
  const num = stage === "h" ? E.uniformNumber(L) : null, t = E.tournament(L, stage);
  const all = t.all && t.all.length ? t.all : t.rounds.map(r => r.name);
  $("cupStage").textContent = { e: "小学6年", j: "中学3年", h: "高校3年・夏" }[stage]; $("cupTitle").textContent = t.title || "最後の大会";
  $("cupTeam").textContent = `${$("yearTeam").textContent}・${roleText(L.kind)}`;
  const res = $("cupResult"), btn = $("cupBtn"), box = $("numBox"), lad = $("ladder");
  res.classList.remove("on"); delete res.dataset.top; btn.hidden = true; box.hidden = !num; lad.hidden = !!num;
  lad.innerHTML = all.map((name, i) => `<li data-d="${Math.max(1, Math.ceil((i + 1) / all.length * 5))}"><span>${esc(name)}</span><em></em></li>`).join("");
  show("scrCup"); Sound.init();
  let fast = false; const speed = () => { fast = true; }; $("scrCup").addEventListener("click", speed);
  const w = ms => sleep(fast ? Math.min(ms, 60) : ms);

  if (num) {   // 背番号発表
    const b = $("numVal"), lab = $("numLabel"); delete box.dataset.kind; lab.textContent = ""; b.textContent = "?";
    await w(500); Sound.drum(); const t0 = performance.now();
    while (performance.now() - t0 < (fast ? 200 : 1350)) { b.textContent = rnd(1, 20); await sleep(60); }
    b.textContent = num.number || "なし"; box.dataset.kind = num.kind; lab.textContent = num.label; retrigger(box, "pop");
    const c = at(b);
    if (num.kind === "star") { Sound.gold(); party(5); }
    else if (num.kind === "reg") { Sound.stop(4); fx.burst(c.x, c.y, { n: 50, colors: ["#ff2e4d", "#ff9aa8", "#fff"], speed: 480, life: .9 }); flash(); }
    else if (num.kind === "bench") { Sound.stop(3); fx.burst(c.x, c.y, { n: 24, colors: ["#39aaff", "#fff"], speed: 320, life: .7 }); }
    else Sound.lose();
    fast = false; await w(1700); fast = false;
    box.hidden = true; lad.hidden = false;
  }
  const rows = [...lad.children]; await w(450);
  for (let i = 0; i < t.rounds.length; i++) {
    const li = rows[i]; if (!li) break;
    li.classList.add("now"); Sound.cupTick(); await w(520); li.classList.remove("now");
    if (t.rounds[i].win) { li.classList.add("win"); li.querySelector("em").textContent = "勝ち"; Sound.step(i); const c = at(li); fx.burst(c.x, c.y, { n: 10 + i * 4, colors: i >= all.length - 2 ? GOLDS : ["#fff", "#9fdcff"], speed: 260, life: .5, gravity: 200 }); await w(230); }
    else { li.classList.add("lose"); li.querySelector("em").textContent = "敗退"; Sound.lose(); await w(500); break; }
  }
  $("cupLabel").textContent = t.label; $("cupLine").textContent = t.line || ""; if (t.top) res.dataset.top = "1"; res.classList.add("on");
  if (t.top) { Sound.rainbow(); party(6); word(stage === "h" ? "甲子園" : "全国大会", "出場", 6, true); }
  else if (t.rounds.length && t.rounds.every(r => r.win)) { Sound.gold(); party(5); }
  $("scrCup").removeEventListener("click", speed);
  await sleep(fast ? 250 : 650); btn.hidden = false; await tapOn(btn); Sound.press();
}

/* ---------- 分かれ道 ---------- */
const FORK = {
  jh: { stage: "中学進学", kicker: "同学年の上位15%", title: "強豪クラブから<br>誘いが来た", say: "「硬式で、上を<br>目指してみないか」", imgA: ["fork-club", "70% 20%"], imgB: ["fork-school", "50% 16%"], a: "強豪クラブ", b: "中学の部活", aN: "3人に1人", bN: "3人に2人", aH: 3, bH: 3, bOn: 2 },
  hs: { stage: "高校進学", kicker: "同学年の上位12%", title: "強豪私立から<br>スカウトが来た", say: "「うちで、甲子園を<br>目指さないか」", imgA: ["fork-elite", "72% 22%"], imgB: ["fork-public", "74% 24%"], a: "強豪私立", b: "地元の公立", aN: "5人に1人", bN: "2人に1人", aH: 5, bH: 2, bOn: 1 },
};
let forkResolve = null, forkKind = "hs";
function showFork(kind) {
  forkKind = kind; const f = FORK[kind];
  $("forkStage").textContent = f.stage; $("forkKicker").textContent = f.kicker; $("forkTitle").innerHTML = f.title; $("forkSay").innerHTML = f.say;
  [["forkImgA", f.imgA], ["forkImgB", f.imgB]].forEach(([id, [src, pos]]) => { $(id).style.backgroundImage = `url(assets/${src}.webp)`; $(id).style.backgroundPosition = pos; });
  $("forkNameA").textContent = f.a; $("forkNameB").textContent = f.b; $("forkOv").textContent = total();
  const [ca, cb] = document.querySelectorAll(".fcard");
  [ca, cb].forEach(c => c.classList.remove("picked", "lost", "sel", "unsel")); forkSel = null; paintForkBtn();
  ca.querySelectorAll(".fcard-note")[1].textContent = f.aN; cb.querySelectorAll(".fcard-note")[1].textContent = f.bN;
  ca.querySelector(".heads").innerHTML = "<i class=\"on\"></i>" + "<i></i>".repeat(f.aH - 1);
  cb.querySelector(".heads").innerHTML = "<i class=\"on\"></i>".repeat(f.bOn) + "<i></i>".repeat(f.bH - f.bOn);
  phone.classList.remove("is-rush"); Sound.bgm(false);
  show("scrFork"); Sound.init(); Sound.forkIn(); flash("gold"); glow("fx-gold", 1800);
  setTimeout(() => { const c = at(document.querySelector(".fork-call")); fx.burst(c.x, c.y, { n: 60, colors: GOLDS, speed: 520, life: 1.0 }); fx.rain(GOLDS, 50, "star"); }, 180);
  return new Promise(r => { forkResolve = r; });
}
// 分かれ道は「カードを選ぶ → 下のボタンで決める」の2段階(直前の画面の「次へ」を連打していても、勝手に決まらない。
// 決めるボタンは「次へ」と同じ場所にあり、カードを選ぶまで押せない)
let forkSel = null;
function paintForkBtn() {
  const btn = $("forkBtn"), name = forkSel && forkSel.querySelector(".fcard-name").textContent;
  btn.disabled = !forkSel; $("forkBtnLabel").textContent = forkSel ? `${name}に進む` : "どちらかを選んでください";
}
function selectFork(card) {
  if (!forkResolve || card.classList.contains("picked") || card.classList.contains("lost")) return;
  if (forkSel !== card) { Sound.tap(); retrigger($("forkBtn"), "ready"); }
  forkSel = card; document.querySelectorAll(".fcard").forEach(c => { c.classList.toggle("sel", c === card); c.classList.toggle("unsel", c !== card); });
  paintForkBtn();
}
async function pickFork(card) {
  if (!card || !forkResolve || card.classList.contains("picked")) return;
  const elite = card.dataset.pick === "elite", r = forkResolve; forkResolve = null;
  $("forkBtn").disabled = true;
  document.querySelectorAll(".fcard").forEach(c => { c.classList.remove("sel", "unsel"); c.classList.add(c === card ? "picked" : "lost"); });
  Sound.pick(); const c = at(card); fx.burst(c.x, c.y, { n: 50, colors: elite ? ["#ff2e4d", "#ffc93c", "#fff"] : ["#2ea8ff", "#9fdcff", "#fff"], speed: 520, life: .9 }); fx.ring(c.x, c.y, elite ? "#ff2e4d" : "#2ea8ff", 240, 12);
  E.chooseFork(L, forkKind, elite);
  const life = L;
  await sleep(1150);
  if (life !== L || !onScreen("scrFork")) return r();
  backToSlot(); marquee((forkKind === "jh" ? (elite ? "強豪クラブ" : "中学の部活") : (elite ? "強豪私立" : "地元の公立")) + "に入部", "up");
  r();
}

/* ---------- 進路・ドラフト ---------- */
async function path() {
  phone.classList.remove("is-rush"); Sound.bgm(false); fx.clear();
  const from = L.stage, step = E.nextStep(L), body = $("pathBody"), btn = $("pathBtn");
  $("pathK").textContent = { school: "高校3年・進路", college: "大学4年・進路", corp: "進路" }[from] || "進路";
  btn.hidden = true; body.innerHTML = ""; show("scrPath"); Sound.init();
  const add = (cls, html) => { const el = document.createElement("div"); el.className = "rv " + cls; el.innerHTML = html; body.appendChild(el); return el; };
  const reveal = async (el, ms = 450) => { el.classList.add("on"); await sleep(ms); };
  let label = "次へ";
  if (step.type === "draft") {
    const a = add("p-title", "ドラフト会議"), b = add("p-round", step.ikusei ? `育成ドラフト 第${step.round}巡` : `第${step.round}巡 選択希望選手`);
    const nm = add("p-name" + (L.name.length > 6 ? " sm" : ""), esc(L.name)), tm = add("p-team", esc(step.team)), fr = add("p-from", `${esc(L.pos)}・${esc(step.from)}`);
    await sleep(350); Sound.call(); await reveal(a, 900); await reveal(b, 300); Sound.drum(); await sleep(1400);
    await reveal(nm, 0); Sound.rainbow(); party(6); word("指名", step.team, 6, true); await sleep(900); await reveal(tm, 250); await reveal(fr, 900);
    label = "プロの世界へ";
  } else if (step.type === "college" || step.type === "corp") {
    const name = step.type === "college" ? "大学" : step.kind, yrs = step.type === "college" ? 4 : step.years;
    const a = add("p-title", step.type === "college" ? "大学で野球を続ける" : `${esc(name)}へ進む`), b = add("p-sub", `あと${yrs}年、能力を伸ばせる。<br>プロへの道は、まだ続いている。`);
    await sleep(350); Sound.role(true); flash(); await reveal(a, 600); await reveal(b, 500);
    U.extra.push({ label: step.type === "college" ? "大学" : (step.kind === "社会人" ? "社会人" : "独立"), n: yrs });
    label = `${name}へ`;
  } else {
    const a = add("p-title", "ここで野球を終えた"), b = add("p-sub", esc(step.after || ""));
    await sleep(350); Sound.retire(); await reveal(a, 900); await reveal(b, 700);
    label = "結果を見る";
  }
  btn.querySelector("b").textContent = label; btn.hidden = false; await tapOn(btn); Sound.press();
  if (step.type === "draft") { await proScene(); await showResult(); }
  else if (step.type === "retire") await showResult();
  else { buildRail(); backToSlot(); marquee(`${E.teamLabel(L)}へ`, "up"); }
}

/* ---------- プロ編(1年ずつ自動で流れる) ---------- */
async function proScene() {
  const c = E.proCareer(L); U.proDone = true;
  const list = $("proList"), tot = $("proTotal"), btn = $("proBtn"), pit = L.role === "pitcher";
  const items = pit ? [["勝利", c.totals.wins], ["奪三振", c.totals.so], ["防御率", Number(c.totals.era).toFixed(2)]] : [["安打", c.totals.hits], ["本塁打", c.totals.hr], ["打率", Number(c.totals.avg).toFixed(3).replace(/^0/, "")]];
  $("proTeam").textContent = c.team; list.innerHTML = ""; tot.classList.remove("on"); btn.hidden = true;
  tot.innerHTML = items.map(([k]) => `<div><span>通算${k}</span><b>-</b></div>`).join("");
  show("scrPro"); Sound.init();
  let fast = false; const speed = () => { fast = true; }; $("scrPro").addEventListener("click", speed);
  for (const s of c.seasons) {
    $("proYear").textContent = `${s.n}年目`; $("proAge").textContent = `${s.age}歳`;
    const li = document.createElement("li"); li.dataset.hot = s.hot || 0;
    li.innerHTML = `<span class="n">${s.n}年目</span><span class="lv" data-l="${esc(s.level)}">${esc(s.level)}</span><span class="ln">${esc(s.line)}</span>${s.flags && s.flags.length ? `<span class="fl">${s.flags.map(f => `<i>${esc(f)}</i>`).join("")}</span>` : ""}`;
    list.appendChild(li); while (list.children.length > 14) list.firstElementChild.remove();
    const hot = s.hot || 0;
    if (hot >= 6) { Sound.rainbow(); party(6); word(s.flags?.[0] || "偉業", `${s.n}年目`, 6); await sleep(fast ? 500 : 1500); }
    else if (hot >= 5) { Sound.gold(); party(5); await sleep(fast ? 300 : 800); }
    else if (hot >= 4) { Sound.stop(4); const p = at(li); fx.burst(p.x, p.y, { n: 24, colors: ["#ff2e4d", "#fff"], speed: 360, life: .6 }); await sleep(fast ? 120 : 520); }
    else { Sound.season(); await sleep(fast ? 50 : 430); }
  }
  $("scrPro").removeEventListener("click", speed);
  $("proYear").textContent = `${c.years}年`; $("proAge").textContent = `${c.retiredAge}歳で引退`;
  Sound.retire(); await sleep(500); tot.classList.add("on");
  [...tot.querySelectorAll("b")].forEach((b, i) => { b.textContent = typeof items[i][1] === "number" ? fmt(items[i][1]) : items[i][1]; retrigger(b, "bump"); });
  await sleep(600); btn.hidden = false; await tapOn(btn); Sound.press();
}

/* ---------- 結果カード ---------- */
function drawRadar() {
  const n = L.n, pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r]; };
  const poly = r => Array.from({ length: n }, (_, i) => pt(i, r).map(x => x.toFixed(1)).join(",")).join(" ");
  const shape = L.vals.map((v, i) => pt(i, 10 + 82 * clamp(v / 85, 0, 1)).map(x => x.toFixed(1)).join(",")).join(" ");
  $("radar").innerHTML = `<defs><linearGradient id="rbw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d6e"/><stop offset=".25" stop-color="#ffe14a"/><stop offset=".5" stop-color="#3dff9a"/><stop offset=".75" stop-color="#3dc8ff"/><stop offset="1" stop-color="#9a6bff"/></linearGradient></defs>`
    + [92, 69, 46, 23].map(r => `<polygon class="web" points="${poly(r)}"/>`).join("")
    + Array.from({ length: n }, (_, i) => { const [x, y] = pt(i, 92); return `<line class="spoke" x1="100" y1="100" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("")
    + `<polygon class="shape" points="${shape}"/>`;
}
// 残りの人生を音と演出なしで最後まで進める(見本メニュー用)。計算を呼ぶ順番は、画面で遊ぶときと同じにしてある
function finishQuietly(life = L, extra = U.extra, elite = () => Math.random() < 0.5) {
  let guard = 0, pro = false;
  while (life.stage !== "done" && guard++ < 60) {
    if (["school", "college", "corp"].includes(life.stage) && E.yearsInStage(life) > 0) {
      const o = E.rollYear(life, null); if (!o.freeze) E.yokokuLevel(life, o); E.applyGains(life, o); E.endYear(life, o);
      if (life.stage === "school" && (life.year === 6 || life.year === 9)) { E.tournament(life, life.year === 6 ? "e" : "j"); const k = E.forkOffer(life); if (k) E.chooseFork(life, k, elite()); }
      if (life.stage === "school" && life.year === 12) { E.uniformNumber(life); E.tournament(life, "h"); }
    } else if (life.stage === "pro") { E.proCareer(life); pro = true; break; }
    else { const s = E.nextStep(life); if (s.type === "college") extra.push({ label: "大学", n: 4 }); if (s.type === "corp") extra.push({ label: s.kind === "社会人" ? "社会人" : "独立", n: s.years }); }
  }
  return pro;
}
// 見本メニュー用: 条件に合う人生になる種を探す(分かれ道は「地元」を選ぶ前提)
function findSeed(role, want) {
  for (let i = 0; i < 400000; i++) {
    const seed = (Math.random() * 0xffffffff) >>> 0, life = E.newLife({ role, pos: role === "pitcher" ? "投手" : form.pos, name: "x", rng: E.createRng(seed) });
    finishQuietly(life, [], () => false);
    if (want(E.result(life), life)) return seed;
  }
  return null;
}
let pipTimers = [];
async function showResult(forceTier) {
  if (L.stage !== "done" && !U.proDone) { if (finishQuietly(L, U.extra, U.replay || URL_SEED != null ? () => false : undefined)) U.proDone = true; }
  const r = E.result(L), tier = forceTier || r.tier, card = $("card"), lives = store.get("lives", 1), sum = r.total ?? total();
  U.result = { ...r, tier }; U.png = null;
  card.dataset.tier = tier; card.dataset.role = L.role; card.classList.toggle("h4", r.hist.length >= 4);
  $("cardLife").textContent = `${lives}回目の人生`; $("againSub").textContent = `${lives + 1}回目の人生へ`;
  const t = $("cardTitle"); t.textContent = r.title; t.style.fontSize = `min(8cqw, ${(60 / Math.max(4, r.title.length)).toFixed(2)}cqw)`; t.style.letterSpacing = r.title.length > 6 ? ".01em" : "";
  $("cardName").textContent = L.name; $("cardPos").textContent = L.pos; $("cardOv").textContent = sum; $("cardRank").textContent = fmt(r.rank);
  drawRadar();
  $("cardAbil").innerHTML = L.abil.map(([k, label], i) => { const v = L.vals[i], [, G, col] = E.gradeOf(v); return `<li><span>${label}</span><b style="color:${col};text-shadow:0 0 10px ${col}88">${G}</b><i>${k === "velocity" ? E.kmh(v) + "<small>km</small>" : v}</i></li>`; }).join("");
  $("cardHist").innerHTML = r.hist.map(([a, b, c]) => `<li><em>${esc(a)}</em><span>${esc(b)}</span><u>${esc(c)}</u></li>`).join("");
  $("cardStat").innerHTML = `<span>${esc(r.stat.label)}</span>` + r.stat.items.map(([k, v]) => `<b>${esc(v)}</b><i>${esc(k)}</i>`).join("");
  $("setPips").innerHTML = "<i></i>".repeat(6); $("setNum").textContent = "設定" + r.talent; $("setNum").classList.remove("on");
  $("cardMeta").textContent = `成長の型　${r.gtype}`;
  const af = $("afterLine"); af.hidden = !r.after; af.textContent = r.after ? `その後　${r.after}` : "";
  const best = store.get("best", 0); if (!best || r.rank < best) store.set("best", r.rank);
  phone.classList.remove("is-rush"); Sound.stopAll(); fx.clear(); clearOverlays();
  document.querySelector(".res-scroll").scrollTop = 0;
  show("scrResult"); Sound.init(); Sound.cardIn(tier);
  renderCardPNG({ tier, role: L.role, title: r.title, name: L.name, pos: L.pos, total: sum, rank: r.rank, life: lives, n: L.n,
    abil: L.abil.map(([k, label], i) => ({ label, v: L.vals[i], show: k === "velocity" ? E.kmh(L.vals[i]) + "km" : String(L.vals[i]), letter: E.gradeOf(L.vals[i])[1], color: E.gradeOf(L.vals[i])[2] })),
    hist: r.hist, stat: r.stat, talent: r.talent, gtype: r.gtype }).then(b => { U.png = b; }).catch(() => { U.png = null; });
  pipTimers.forEach(clearTimeout); pipTimers = [];
  pipTimers.push(setTimeout(() => { if (tier === "ssr" || tier === "ur") party(6); else if (tier === "sr") party(5); else { const c = at(card); fx.burst(c.x, c.y, { n: 30, colors: ["#fff", "#9fdcff"], speed: 400, life: .8 }); } }, 780));
  const pips = [...$("setPips").children];
  for (let i = 0; i < r.talent; i++) pipTimers.push(setTimeout(() => { pips[i].classList.add("on"); const last = i === r.talent - 1; Sound.pip(i, last, r.talent >= 5); if (last) { $("setNum").classList.add("on"); const c = at(pips[i]); fx.burst(c.x, c.y, { n: 18 + r.talent * 8, colors: r.talent >= 5 ? RAINBOW : GOLDS, speed: 300, life: .7, gravity: 300 }); } }, 2300 + i * 260));
}

/* ---------- 共有と保存 ---------- */
const pageUrl = () => location.origin + location.pathname;
async function shareResult() {
  const r = U.result; if (!r) return;
  const text = r.share.includes("#野球人生スロット") ? r.share : `${r.share}\n#野球人生スロット`;
  // 文の最後に付けるアドレス: 元の投稿のアドレスなら、X ではその投稿の引用リポストになる(なければこのページへのリンク)
  const link = QUOTE_URL || pageUrl();
  const file = U.png && new File([U.png], "yakyu-jinsei.png", { type: "image/png" });
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text: `${text}\n${link}` }); } catch { /* 取り消しても何もしない */ } return; }
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`, "_blank", "noopener");
}
function saveImage() {
  if (!U.png) return toast("画像を作っています。少し待ってもう一度押してください");
  const url = URL.createObjectURL(U.png), a = document.createElement("a");
  a.href = url; a.download = "yakyu-jinsei.png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast("画像を保存しました");
}

/* ---------- はじめの画面 ---------- */
const form = { role: store.get("role", "fielder"), pos: store.get("pos", "遊撃手") };
function paintTitle() {
  const lives = store.get("lives", 1), best = store.get("best", 0);
  $("ttLife").textContent = `${lives}回目の人生`; $("ttBest").innerHTML = best ? `これまでの最高 <b>${fmt(best)}</b>位` : "";
  $("ttPos").innerHTML = POS.map(p => `<button type="button" data-pos="${p}" class="${p === form.pos ? "on" : ""}">${p.replace("手", "")}</button>`).join("");
  document.querySelectorAll("#ttRole button").forEach(b => b.classList.toggle("on", b.dataset.role === form.role));
  $("ttPosField").hidden = form.role === "pitcher";
  if (!nameRestored) { $("ttName").value = store.get("name", ""); nameRestored = true; }   // 覚えている名前を入れるのは開いたときの1回だけ(消した名前が勝手に戻らないように)
}
let nameRestored = false;
function toTitle() { Sound.stopAll(); fx.clear(); clearOverlays(); phone.classList.remove("is-rush", "fx-gold", "fx-rainbow"); paintTitle(); show("scrTitle"); }
function startLife(role = form.role, fixedSeed = null) {
  Sound.stopAll(); fx.clear(); phone.classList.remove("is-rush", "fx-gold", "fx-rainbow"); $("ovCrt").classList.remove("on"); $("ovBlack").classList.remove("on");
  const typed = $("ttName").value.trim().slice(0, 8), name = typed || `${pick(SEI)} ${pick(MEI)}`;
  store.set("role", role); store.set("pos", form.pos); store.set("name", typed);
  const fromFind = fixedSeed != null;   // 確認用メニューの「めったに出ない人生」から始めたときだけ、分かれ道を自動で地元にする
  if (fixedSeed == null && IS_LOCAL && URL_SEED != null) fixedSeed = URL_SEED;   // 手元の確認用: ?seed=数字 で同じ人生を再現する
  const seed = fixedSeed ?? ((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
  L = E.newLife({ role, pos: role === "pitcher" ? "投手" : form.pos, name, rng: E.createRng(seed) });
  Object.assign(U, { busy: false, skip: false, force: null, extra: [], png: null, result: null, proDone: false, replay: fromFind });
  buildRail(); buildReels(); paintHud(false); $("totalNum").textContent = total(); $("totalDelta").textContent = ""; $("totalDelta").classList.remove("show");
  delete $("totalRank").dataset.rank; paintRank(); paintRole("rookie", "rookie", false); marquee("タップして1年を回す"); setSpinLabel();
  spinBtn.classList.remove("is-busy"); delete cab.dataset.edge;
  show("scrSlot");
}

/* ---------- 確率と出典 ---------- */
const pc = (v, d = 2) => v == null || Number.isNaN(Number(v)) ? "—" : (Number(v) * 100).toFixed(d) + "%";
function openSheet() {
  const C = E.CALIB || {}, sw = c => `<i class="sw" style="background:${c}"></i>`;
  $("sheetBody").innerHTML = `
    <p>このゲームは、高校で硬式野球を3年の夏まで続けた同学年 約41,000人の1人になり、小1から高3まで12回スロットを回します。操作で結果は変わりません。確率は下の数字に合わせてあります。</p>
    <h3>スロットの色と伸び</h3>
    <table><tr><th>色</th><th class="r">伸び</th><th class="r">基本の出やすさ</th></tr>
      <tr><td>${sw("#5a6687")}灰</td><td class="r">0</td><td class="r">6.7%</td></tr><tr><td>${sw("#e6ecfb")}白</td><td class="r">+1〜2</td><td class="r">35%</td></tr>
      <tr><td>${sw("#39aaff")}青</td><td class="r">+3〜4</td><td class="r">29%</td></tr><tr><td>${sw("#2fdc80")}緑</td><td class="r">+5〜6</td><td class="r">17%</td></tr>
      <tr><td>${sw("#ff3b52")}赤</td><td class="r">+7〜9</td><td class="r">8%</td></tr><tr><td>${sw("#ffc93c")}金</td><td class="r">+10〜13</td><td class="r">3.4%</td></tr>
      <tr><td>${sw("linear-gradient(90deg,#ff3d6e,#ffe14a,#3dc8ff)")}虹</td><td class="r">+15〜20</td><td class="r">0.74%</td></tr></table>
    <p>素質(設定1〜6)・成長期RUSH・進んだ学校・得意と苦手で、上の色ほど出やすくなったり出にくくなったりします。素質は結果のカードで分かります。</p>
    <table><tr><th>素質</th><th class="r">割合</th></tr><tr><td>設定1</td><td class="r">15.3%</td></tr><tr><td>設定2</td><td class="r">18.4%</td></tr><tr><td>設定3</td><td class="r">15.3%</td></tr><tr><td>設定4</td><td class="r">8%</td></tr><tr><td>設定5</td><td class="r">3.1%</td></tr><tr><td>設定6</td><td class="r">40%</td></tr></table>
    <h3>このゲームで起きる割合(100万人以上を回して確かめた値)</h3>
    <table><tr><th>できごと</th><th class="r">割合</th></tr>
      <tr><td>プロ入り(育成を含む)</td><td class="r">${pc(C.pro)}</td></tr><tr><td>　高校から</td><td class="r">${pc(C.proHS, 3)}</td></tr><tr><td>　大学から</td><td class="r">${pc(C.proCollege, 3)}</td></tr><tr><td>　社会人・独立リーグから</td><td class="r">${pc(C.proCorp, 3)}</td></tr>
      <tr><td>大学で野球を続ける</td><td class="r">${pc(C.college, 1)}</td></tr><tr><td>高3夏の甲子園でベンチ入り</td><td class="r">${pc(C.koshien, 2)}</td></tr>
      <tr><td>金が1個以上出る</td><td class="r">${pc(C.goldAtLeastOne, 0)}</td></tr><tr><td>虹が1個以上出る</td><td class="r">${pc(C.rainbowAtLeastOne, 0)}</td></tr><tr><td>成長期RUSHに入る</td><td class="r">${pc(C.rushAtLeastOne, 0)}</td></tr></table>
    <h3>もとにした現実の数字</h3>
    <table><tr><th>数字</th><th class="r">値</th></tr>
      <tr><td>高校の硬式野球部員(3学年)<span class="tg m">実測</span></td><td class="r">124,116人</td></tr>
      <tr><td>2026年ドラフトの指名<span class="tg m">実測</span></td><td class="r">127人</td></tr>
      <tr><td>　うち高校生<span class="tg m">実測</span></td><td class="r">39〜40人</td></tr>
      <tr><td>高校生のプロ志望届(2025年)<span class="tg m">実測</span></td><td class="r">124人→指名33人</td></tr>
      <tr><td>引退・戦力外の平均(2026年の調査)<span class="tg m">実測</span></td><td class="r">27.2歳・6.8年</td></tr>
      <tr><td>大学で続ける人<span class="tg">仮定</span></td><td class="r">約17%</td></tr>
      <tr><td>強豪と公立のスタメンのなりやすさ<span class="tg">仮定</span></td><td class="r">20% / 55%</td></tr></table>
    <p>「実測」は公表された数字、「仮定」はデータがなくこのゲームで決めた値です。同学年の人数は、部員数を3で割って丸めています。</p>
    <p>出典: <a href="https://npb.jp/kyogikai/jhs_survey_2025.pdf" target="_blank" rel="noopener">日本野球協議会の調査</a>・<a href="https://www.hb-nippon.com/articles/18576" target="_blank" rel="noopener">高校野球ドットコム(ドラフト)</a>・<a href="https://npb.jp/npb/careersupport2026_1.html" target="_blank" rel="noopener">NPB 進路調査</a></p>
    <p>登場する人物・学校・球団はすべて架空です。</p>`;
  $("sheet").hidden = false;
}

/* ---------- 操作 ---------- */
paintTitle();
// ストアへのボタン: iPhone・パソコンは App Store(計測用の目印つき)。Android は「出たら知らせる」受付へ(受付のアドレスが決まっているときだけ)
const IS_ANDROID = /android/i.test(navigator.userAgent) || (IS_LOCAL && new URLSearchParams(location.search).has("android"));
$("cta").href = storeLink();
if (IS_ANDROID) {
  $("ctaNote").hidden = false;
  if (WAITLIST_URL) {
    $("cta").href = WAITLIST_URL;
    $("ctaLead").textContent = "マイキャリは今は iPhone だけ";
    $("ctaMain").textContent = "Android版のお知らせ登録";
    $("ctaPill").textContent = "準備中"; $("ctaSub").textContent = "メールで1回だけお知らせ";
    $("ctaNote").innerHTML = `iPhone をお持ちの方は <a href="${storeLink()}" target="_blank" rel="noopener">App Store へ</a>`;
  }
}
$("ttRole").addEventListener("click", e => { const b = e.target.closest("button[data-role]"); if (!b) return; form.role = b.dataset.role; paintTitle(); Sound.init(); Sound.tap(); });
$("ttPos").addEventListener("click", e => { const b = e.target.closest("button[data-pos]"); if (!b) return; form.pos = b.dataset.pos; paintTitle(); Sound.init(); Sound.tap(); });
$("ttForm").addEventListener("submit", e => { e.preventDefault(); $("ttName").blur(); Sound.init(); Sound.start(); flash(); startLife(); });
document.addEventListener("click", e => { if (e.target.closest("[data-sheet]")) { Sound.init(); Sound.tap(); openSheet(); } });
$("sheetClose").addEventListener("click", () => { $("sheet").hidden = true; });
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) $("sheet").hidden = true; });

spinBtn.addEventListener("pointerdown", () => spinBtn.classList.add("is-down"));
["pointerup", "pointerleave", "pointercancel"].forEach(e => spinBtn.addEventListener(e, () => spinBtn.classList.remove("is-down")));
spinBtn.addEventListener("click", spinYear);
document.addEventListener("keydown", e => { if (e.code === "Space" && onScreen("scrSlot")) { e.preventDefault(); spinYear(); } });
$("sndBtn").addEventListener("click", () => { Sound.init(); $("sndBtn").classList.toggle("is-off", Sound.toggle()); });
document.addEventListener("pointerdown", () => Sound.init(), { passive: true });
document.querySelectorAll(".fcard").forEach(c => c.addEventListener("click", () => selectFork(c)));
$("forkBtn").addEventListener("click", () => { if (forkSel) { Sound.press(); pickFork(forkSel); } });
$("againBtn").addEventListener("click", () => { store.set("lives", store.get("lives", 1) + 1); Sound.init(); Sound.press(); toTitle(); });
$("shareBtn").addEventListener("click", shareResult);
$("saveBtn").addEventListener("click", saveImage);

const wrap = document.querySelector(".card-wrap"), card = $("card");
wrap.addEventListener("pointermove", e => {
  const r = card.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
  card.style.setProperty("--mx", (x * 100).toFixed(1) + "%"); card.style.setProperty("--my", (y * 100).toFixed(1) + "%");
  card.style.setProperty("--ry", ((x - .5) * 14).toFixed(2) + "deg"); card.style.setProperty("--rx", ((.5 - y) * 10).toFixed(2) + "deg");
});
wrap.addEventListener("pointerleave", () => { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); card.style.setProperty("--mx", "50%"); card.style.setProperty("--my", "30%"); });

/* ---------- 見本メニュー(?demo のときだけ) ---------- */
if (DEMO) {
  const demo = $("demo");
  const AUD = [
    ["red", "赤の当たり", ["キュイン1回", "キュイッ", "素材の頭だけ"]], ["gold", "金の当たり", ["素材そのまま", "キュイン4回", "上がっていく"]],
    ["rainbow", "虹の当たり", ["素材の切り出し", "全部のせ", "曲つき"]], ["reach", "リーチ", ["加速して上がる", "鼓動＋上昇", "素材の逆再生"]],
    ["rush", "RUSH突入", ["曲つき", "連打→倍速", "サイレン→駆け上がり"]], ["bgm", "RUSH中の曲", ["ユーロビート", "ハードコア", "祭りのEDM"]],
    ["cut", "カットイン", ["吸い込み→シャキーン", "鼓動＋上昇", "AI生成"]], ["slot", "回す〜止まる", ["パチスロふう", "メダルゲームふう", "AI生成"]]];
  const paintAud = () => { $("aud").innerHTML = AUD.map(([k, label, names]) => `<div class="aud-row"><span>${label}</span>${names.map((n, i) => `<button data-aud="${k}" data-n="${i + 1}" class="${Sound.choice[k] === i + 1 ? "on" : ""}"><b>${i + 1}</b>${n}</button>`).join("")}</div>`).join("") + `<button class="aud-stop" data-aud="bgm" data-n="0">曲を止める</button>`; };
  paintAud();
  $("aud").addEventListener("click", e => { const b = e.target.closest("button[data-aud]"); if (!b) return; e.stopPropagation(); Sound.init(); Sound.audition(b.dataset.aud, Number(b.dataset.n)); paintAud(); });
  $("demoToggle").addEventListener("click", () => demo.classList.toggle("open"));
  window.__dbg = { word, cutIn, flash, edge, party, glow, shake, show, showResult, phone };   // 見た目の比較と計測の道具から演出を直接呼ぶ(手元だけ)
  demo.addEventListener("click", async e => {
    const b = e.target.closest("button[data-go],button[data-force],button[data-tier],button[data-role],button[data-find]"); if (!b) return;
    demo.classList.remove("open"); Sound.init();
    if (U.busy) return toast("回り終わってから押してください");
    if (b.dataset.role) { form.role = b.dataset.role; return startLife(b.dataset.role); }
    if (!b.dataset.find && (!L || L.stage === "done" || L.stage === "pro")) startLife();
    if (forkResolve) { forkResolve(); forkResolve = null; }
    if (b.dataset.force) {
      const f = b.dataset.force; U.force = /^\d$/.test(f) ? Number(f) : f;
      demo.querySelectorAll(".armed").forEach(x => x.classList.remove("armed")); b.classList.add("armed");
      show("scrSlot"); return toast("次の「回す」で出ます");
    }
    if (b.dataset.find) {
      const kind = b.dataset.find, seed = findSeed(form.role, kind === "ur" ? r => r.tier === "ur" : kind === "koshien" ? (r, l) => r.tier !== "ssr" && r.tier !== "ur" && r.hist.some(h => String(h[1]).includes("甲子園")) : r => r.tier === "ssr");
      if (seed == null) return toast("見つかりませんでした");
      startLife(form.role, seed); return toast("この人生は最後までいくと当たります");
    }
    if (b.dataset.tier) return showResult(b.dataset.tier);
    const go = b.dataset.go;
    if (go === "restart") return toTitle();
    if (go === "slot") return show("scrSlot");
    if (go === "result") return showResult();
    if (go === "fork-jh" || go === "fork-hs") showFork(go.slice(5));
  });
}
