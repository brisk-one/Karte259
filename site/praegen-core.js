/* Rechenkern des Prägerechners: wo lohnt der Flaggendoppler, wie viele Münzen, welche Klickfrequenz.
   Ohne DOM, läuft im Browser (window.Praegen) und in Node (module.exports), damit er testbar bleibt.

   Spielwerte (Stand 28.10.2026):
   - Münzkosten und Weltgeschwindigkeit aus den Welteinstellungen (data/praegen.json), sonst Werte von Welt 259.
   - Münzkosten-Flagge Stufe 1 bis 9: 10, 12, 14, 16, 18, 20, 22, 23, 24 % (Hilfe-Wiki „Flags“).
   - Flaggendoppler verdoppelt die Flagge eines Dorfes für 48 h, Erlass des Adels senkt die Münzkosten
     24 h lang um weitere 10 Prozentpunkte in allen Dörfern (InnoGames-Hilfe „Village Items“). Flagge und
     Erlass addieren sich (laut Dennis, Stufe 9: 48 % + 10 % = 58 %). Zwei Erlasse hintereinander gelten 48 h.
   - Rohstoffpakete: x % der Speicherkapazität je Rohstoff in jedes Dorf (InnoGames-Hilfe „Resource packages“).
   - Händler tragen 1.000 Rohstoffe und brauchen 6 Minuten je Feld geteilt durch die Weltgeschwindigkeit,
     die Einheitengeschwindigkeit wirkt nicht. Händlerbonus: Tragkraft und Tempo je × 1,5. Bestätigt am
     28.10.2026 auf Welt 259 (34,48 Felder mit Händlerbonus: 1:26:12 je Weg).
   - Händler je Marktstufe und Speicherkapazität wie in den Tabellen der Hilfe.
*/
(function (root) {
"use strict";

const RES = ["wood", "stone", "iron"];
// Händler je Marktplatzstufe 0 bis 25
const MERCHANTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 19, 26, 35, 46, 59, 74, 91, 110, 131, 154, 179, 206, 235];
// Speicherkapazität je Stufe 0 bis 30
const STORAGE = [0, 1000, 1229, 1512, 1859, 2285, 2810, 3454, 4247, 5222, 6420, 7893, 9705, 11932, 14670, 18037,
  22177, 27266, 33523, 41217, 50675, 62305, 76604, 94184, 115798, 142373, 175047, 215219, 264611, 325337, 400000];
const FLAG_PCT = [0, 10, 12, 14, 16, 18, 20, 22, 23, 24];
const DOUBLER_HOURS = 48;
const DECREE_HOURS = 24;
const DECREE_PCT = 10;
const LADDER = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360];   // Klickabstände in Minuten
const LONG_HORIZON = 14 * 24;                                           // Stunden, für „alles angekommen“
const EPS = 1e-9;

const WORLD_DEFAULT = {speed: 1.6, coin: {wood: 28000, stone: 30000, iron: 25000}, base_min_per_field: 6,
                       merchant_carry: 1000, auto_minting: true};

/* ---------- Formeln ---------- */
const storageCap = L => STORAGE[Math.max(0, Math.min(30, L | 0))];
const merchantsAt = L => MERCHANTS[Math.max(0, Math.min(25, L | 0))];
// Grundproduktion je Stunde bei Weltgeschwindigkeit 1: Stufe 30 = 2.400, Stufe 0 = 5
const baseProd = L => L <= 0 ? 5 : 30 * Math.pow(1.163118, L - 1);

/* ---------- Gebäudeübersicht einlesen ----------
   Erwartet die Ansicht Übersichten > Gebäude, kopiert mit Strg+A. Eine Dorfzeile enthält Name, (x|y), K..,
   die Punkte und die Gebäudestufen. Die Spalten werden vom Zeilenende her zugeordnet, weil davor je nach Welt
   Kirche und Wachturm fehlen oder dazukommen. Reihenfolge laut Spiel (Welt 259):
   Hauptgebäude, Kaserne, Stall, Werkstatt, [Wachturm], Adelshof, Schmiede, Versammlungsplatz, Statue, Marktplatz,
   Holzfäller, Lehmgrube, Eisenmine, Bauernhof, Speicher, Versteck, Wall. */
const TAIL = ["snob", "smith", "place", "statue", "market", "wood", "stone", "iron", "farm", "storage", "hide", "wall"];
const HEAD = ["main", "barracks", "stable", "garage", "watchtower"];
const MAX = {main: 30, barracks: 25, stable: 20, garage: 15, watchtower: 20, snob: 3, smith: 20, place: 1,
             statue: 1, market: 25, wood: 30, stone: 30, iron: 30, farm: 30, storage: 30, hide: 10, wall: 20};
const NUM = /^(\d{1,3}(\.\d{3})+|\d+)$/;

function parseOverview(text) {
  const villages = [], problems = [], seen = new Set();
  const lineRe = /^(.*?)\s*\((\d{1,3})\|(\d{1,3})\)\s*K(\d{1,3})\s+(.*)$/;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const m = raw.match(lineRe);
    if (!m) continue;
    const toks = m[5].trim().split(/\s+/).filter(t => NUM.test(t));
    if (toks.length < 2 + TAIL.length) continue;          // z. B. Kopfzeile des aktiven Dorfes mit Rohstoffen
    const nums = toks.map(t => parseInt(t.replace(/\./g, ""), 10));
    const b = nums.slice(1), v = {};
    TAIL.forEach((k, i) => { v[k] = b[b.length - TAIL.length + i]; });
    b.slice(0, b.length - TAIL.length).forEach((n, i) => { if (HEAD[i]) v[HEAD[i]] = n; });
    const name = m[1].trim(), x = +m[2], y = +m[3];
    const bad = Object.keys(v).filter(k => !(v[k] >= 0 && v[k] <= MAX[k]));
    if (bad.length) { problems.push(name + " (" + x + "|" + y + "): unplausible Stufe bei " + bad.join(", ")); continue; }
    if (seen.has(x + "|" + y)) continue;
    seen.add(x + "|" + y);
    villages.push({name, x, y, k: +m[4], points: nums[0], b: v});
  }
  // Summenzeilen mancher Übersichts-Skripte („Holz Σ = 195.325 pro/Stunde“), dienen zur Eichung der Produktion
  const sum = {};
  [["wood", "Holz"], ["stone", "Lehm"], ["iron", "Eisen"]].forEach(([k, w]) => {
    const mm = String(text || "").match(new RegExp(w + "\\s*Σ\\s*=\\s*([\\d.]+)\\s*pro\\s*/\\s*Stunde"));
    if (mm) sum[k] = parseInt(mm[1].replace(/\./g, ""), 10);
  });
  return {villages, problems, prodSum: Object.keys(sum).length === 3 ? sum : null};
}

/* ---------- Produktionsübersicht einlesen (10.16, Dennis 3b am 08.11.2026) ----------
   Übersichten > Produktion, kopiert mit Strg+A. Je Dorf nach (x|y) K..: Punkte, Holz, Lehm, Eisen, Speicher,
   Händler (frei/gesamt), Bauernhof. Ein Dorf darf über mehrere Zeilen laufen; alles bis zum nächsten Dorf gehört
   dazu. Gesucht werden vier Zahlen hintereinander, deren letzte (Speicher) mindestens so groß ist wie die drei
   davor; die Gebäudeübersicht (viele kleine Stufen) wird so nicht als Lagerstand gelesen.
   Dazu Händler „frei/gesamt“ (erstes „a/b“ nach dem Dorf; danach folgt der Bauernhof): Speicher und Händler gesamt sind
   die echten Werte mit Bonus (z. B. Bonusdorf +25 %), die Gebäudeübersicht kennt nur die Stufen (12.11.2026).
   Ergebnis: {lager: {"x|y": {wood, stone, iron, storage, frei?, gesamt?}}, count}. */
function parseLager(text) {
  const t = String(text || ""), re = /\((\d{1,3})\|(\d{1,3})\)\s*K\d{1,3}/g, hits = [];
  let m;
  while ((m = re.exec(t))) hits.push({key: +m[1] + "|" + +m[2], at: m.index, from: m.index + m[0].length});
  const lager = {};
  hits.forEach((h, j) => {
    // bis zum Anfang der Zeile des nächsten Dorfes, damit dessen Name nicht mitgelesen wird
    const end = j + 1 < hits.length ? Math.max(h.from, t.lastIndexOf("\n", hits[j + 1].at)) : t.length;
    const seg = t.slice(h.from, end);
    const nums = (seg.match(/(?:^|[\s(])(\d{1,3}(?:\.\d{3})+|\d+)(?=$|[\s)])/g) || [])
      .map(x => parseInt(x.replace(/[\s(.]/g, ""), 10)).filter(x => !isNaN(x));
    // zuerst nach den Punkten suchen, dann ohne Punkte
    for (const i of [1, 0, 2]) {
      if (i + 3 >= nums.length) continue;
      const [a, b, c, S] = nums.slice(i, i + 4);
      if (S >= 1000 && S <= 5e6 && a <= S && b <= S && c <= S) {
        if (!lager[h.key]) {
          lager[h.key] = {wood: a, stone: b, iron: c, storage: S};
          const hm = seg.match(/(?:^|\s)(\d{1,4})\s*\/\s*(\d{1,4})(?=$|\s)/);
          if (hm && +hm[1] <= +hm[2]) { lager[h.key].frei = +hm[1]; lager[h.key].gesamt = +hm[2]; }
        }
        break;
      }
    }
  });
  return {lager, count: Object.keys(lager).length};
}

/* Produktionsfaktor aus der Summenzeile: gemeldete Produktion / Produktion laut Minenstufen.
   Fängt Produktionsbonus, Gegenstände und Flaggen ab, ohne sie einzeln zu kennen. */
function prodFactorFrom(villages, prodSum, speed) {
  if (!prodSum || !villages.length) return null;
  let calc = 0;
  villages.forEach(v => RES.forEach(r => { calc += baseProd(v.b[r]) * speed; }));
  const f = (prodSum.wood + prodSum.stone + prodSum.iron) / calc;
  return f > 0.5 && f < 3 ? f : null;
}

/* ---------- Parameter ----------
   Eingaben der Seite plus Welt, daraus die abgeleiteten Größen für die Simulation. */
function params(input, world) {
  const w = Object.assign({}, WORLD_DEFAULT, world || {});
  const bonus = input.merchantBonus ? 1.5 : 1;
  const P = {
    mode: input.mode === "pct" ? "pct" : "max",          // pct: Prozentpunkte vorgeben, max: Pakete maximieren
    pkgPct: Math.max(0, +input.pkgPct || 0),
    startPct: Math.max(0, +input.startPct || 0),
    // Erlass des Adels: 0 kein, 1 einmal (24 h), 2 zweimal hintereinander (48 h); decree: true heißt einmal
    decreeN: input.decreeN != null ? Math.max(0, Math.min(2, input.decreeN | 0)) : (input.decree ? 1 : 0),
    merchantBonus: !!input.merchantBonus,
    flagLevel: Math.max(0, Math.min(9, input.flagLevel | 0)),
    // Flaggen je Prägedorf (Wunsch Dennis 20.11.2026 18:04, 9a): Liste der Stufen, stärkste zuerst; die stärkste bekommt
    // das Prägedorf mit den meisten Münzen (flaggenZuordnung), weitere Prägedörfer die letzte der Liste (10a)
    flagLevels: null, flagMulti: false,
    // Handelsrouten schon in der Suche (Wunsch Dennis 20.11.2026 18:08 und 18:34: immer automatisch einrechnen): je
    // Lieferdorf eine Dauerroute (alle Händler, Abstand ab Hin- und Rückweg) plus Anfordern, höchstens routenDoerfer Dörfer;
    // seit 02.12.2026 14:08 (Dennis) immer, wo die Route etwas bringt, egal wie oft angefordert wird
    routen: !!input.routen,
    // selbst gewählte Prägedörfer je Zahl Flaggendoppler {k: [[x, y], …]} (Wunsch Dennis 28.11.2026 18:20)
    siteWahl: input.siteWahl && typeof input.siteWahl === "object" && Object.keys(input.siteWahl).length ? input.siteWahl : null,
    intervalMin: Math.max(1, +input.intervalMin || 60),
    production: input.production !== false,
    prodFactor: +input.prodFactor > 0 ? +input.prodFactor : 1,
    // Produktionsbonus (Wunsch Dennis 20.11.2026 18:09, 12.1b nur accountweit): [{pct, res: "all"|"wood"|"stone"|"iron", h}],
    // beginnt mit dem Prägen; Annahme: addiert sich auf die Grundproduktion der Minen (ohne Produktionsfaktor)
    boni: (Array.isArray(input.boni) ? input.boni : []).map(b => {
      const pct = Math.max(0, Math.min(500, +b.pct || 0)), h = Math.max(0, +b.h || 0), res = ["wood", "stone", "iron"].includes(b.res) ? b.res : "all";
      return {pct, res, h, f: ["wood", "stone", "iron"].map(r => res === "all" || res === r ? pct / 100 : 0)};
    }).filter(b => b.pct > 0 && b.h > 0),
    // Schwelle für einen weiteren Flaggendoppler: 6 % (Dennis 17.11.2026 16:46, vorher 10 %)
    minGainPct: Math.max(0, +(input.minGainPct != null ? input.minGainPct : 6)),
    minMarket: Math.max(0, Math.min(25, input.minMarket | 0)),   // 0: Marktstufen wie im Dorf
    minStorage: Math.max(0, Math.min(30, input.minStorage | 0)), // 0: Speicherstufen wie im Dorf
    ignoreRatio: !!input.ignoreRatio,                             // Händler schicken, was im Dorf liegt
    // 10.15, Dennis 1a (07.11.2026): Lieferdörfer mit Adelshof prägen, was beim Einlösen überlaufen würde
    mintLocal: !!input.mintLocal,
    pkgSize: +input.pkgSize > 0 ? Math.min(100, +input.pkgSize) : 30,        // Größe eines Pakets in %
    pkgCount: +input.pkgCount > 0 ? Math.round(+input.pkgCount) : null,      // null: automatisch optimal
    // Zahl der Flaggendoppler vorgegeben (Dennis 1b, 29.10.2026), nur bei „Rohstoffpakete maximieren“; null: automatisch
    fdCount: input.mode !== "pct" && +input.fdCount >= 1 ? Math.min(3, Math.round(+input.fdCount)) : null,
    optThreshold: Math.max(0, +(input.optThreshold != null ? input.optThreshold : 90)),
    maxThreshold: 5,
    // Überlauf höchstens … % der Paket-Rohstoffe (10.11). Ohne Angabe 100 %, also keine Grenze wie bis v0.5;
    // die Seite schickt ihren Startwert 1 %.
    maxOverflow: input.maxOverflow != null && input.maxOverflow !== "" && isFinite(+input.maxOverflow)
      ? Math.max(0, Math.min(100, +input.maxOverflow)) : 100,

    speed: +w.speed || 1,
    coin: w.coin,
    carry: (+w.merchant_carry || 1000) * bonus,
    // Marktangebote: Händlerlast ohne Bonus (Hinweis Dennis 10.11.2026: der Händlerbonus gilt nur fürs Versenden und
    // Anfordern, nicht für Tauschangebote am Markt)
    carryMarkt: +w.merchant_carry || 1000,
    minPerField: (+w.base_min_per_field || 6) / (+w.speed || 1) / bonus,
    window: DOUBLER_HOURS,
  };
  if (input.minPerField > 0) P.minPerField = +input.minPerField / bonus;   // Feld „ohne Bonus“ überschreibt
  const fl = (Array.isArray(input.flagLevels) && input.flagLevels.length ? input.flagLevels : [P.flagLevel])
    .map(l => Math.max(0, Math.min(9, l | 0))).sort((a, b) => b - a);
  P.flagLevels = fl; P.flagLevel = fl[0]; P.flagMulti = new Set(fl).size > 1;
  P.interval = P.intervalMin / 60;
  P.decree = P.decreeN > 0;
  P.decreeHours = DECREE_HOURS * P.decreeN;
  P.deadline = P.decreeN === 1 ? DECREE_HOURS : DOUBLER_HOURS;
  P.unitRes = P.coin.wood + P.coin.stone + P.coin.iron;
  return P;
}

const reduction = (t, P) => Math.min(0.95, 2 * FLAG_PCT[P.flagLevel] / 100
                                           + (P.decree && t <= P.decreeHours + EPS ? DECREE_PCT / 100 : 0));
const coinPrice = (t, P) => P.unitRes * (1 - reduction(t, P));

/* ---------- Flaggen je Prägedorf (Wunsch Dennis 20.11.2026 18:04, 9a und 10a) ----------
   Der Münzpreis hängt nur von der Ankunftszeit (Erlass bis P.decreeHours) und der Flagge des Prägedorfs ab; was geprägt
   wird, hängt nicht vom Preis ab. Je Prägedorf genügen deshalb zwei Summen: Münzeinheiten bis zum Ende des Erlasses
   (u1) und danach bis zum Ende der 48 h (u2). Daraus die Münzen für jede Flagge, und die beste Zuordnung der Flaggen.
   P.siteFlag {Dorfindex: Stufe} hält die Zuordnung einer Aufstellung; siteP(P, j) ist P mit der Flagge von j. */
const imErlass = (t, P) => P.decree && t <= P.decreeHours + EPS;
function flaggenMuenzen(u1, u2, lvl, P) {
  const f = 2 * FLAG_PCT[lvl] / 100;
  return u1 / (1 - Math.min(0.95, f + (P.decree ? DECREE_PCT / 100 : 0))) + u2 / (1 - Math.min(0.95, f));
}
// Flaggen für k Prägedörfer: die stärksten k der Liste, fehlende mit der letzten aufgefüllt (10a)
function flaggenFuer(k, P) {
  const fl = P.flagLevels || [P.flagLevel], out = [];
  for (let q = 0; q < k; q++) out.push(fl[Math.min(q, fl.length - 1)]);
  return out;
}
// beste Zuordnung: bis 7 Prägedörfer alle Reihenfolgen, darüber nach Größe (meiste Einheiten die stärkste Flagge)
function flaggenZuordnung(sites, u1, u2, P) {
  const fl = flaggenFuer(sites.length, P), wert = (perm) => perm.reduce((s, lvl, q) => s + flaggenMuenzen(u1[q], u2[q], lvl, P), 0);
  let best = null, bw = -Infinity;
  if (sites.length <= 7) {
    const perm = (rest, akt) => {
      if (!rest.length) { const w = wert(akt); if (w > bw + 1e-9) { bw = w; best = akt.slice(); } return; }
      const gesehen = new Set();
      rest.forEach((l, q) => { if (gesehen.has(l)) return; gesehen.add(l); akt.push(l); perm(rest.slice(0, q).concat(rest.slice(q + 1)), akt); akt.pop(); });
    };
    perm(fl, []);
  } else {
    const ord = sites.map((_, q) => q).sort((a, b) => (u1[b] + u2[b]) - (u1[a] + u2[a]));
    best = new Array(sites.length); ord.forEach((q, r) => { best[q] = fl[r]; }); bw = wert(best);
  }
  const siteFlag = {};
  sites.forEach((j, q) => { siteFlag[j] = best[q]; });
  return {siteFlag, coins: bw};
}
const P_SITE = new WeakMap();
function siteP(P, j) {
  const lvl = P.siteFlag ? P.siteFlag[j] : null;
  if (lvl == null || lvl === P.flagLevel) return P;
  let m = P_SITE.get(P);
  if (!m) { m = new Map(); P_SITE.set(P, m); }
  let q = m.get(lvl);
  if (!q) { q = Object.assign({}, P, {flagLevel: lvl}); m.set(lvl, q); }
  return q;
}
/* Zuordnung für eine Aufstellung aus der einfachen Rechnung (wie Planner.evaluate, damit Suche und Zeitplan dieselbe
   Zuordnung nehmen). Ohne verschiedene Flaggen bleibt P unverändert, die Rechnung also genau wie bisher. */
const MIT_FLAGGEN = new WeakMap(), SIM_EINHEITEN = new WeakMap();
function mitFlaggen(src, P, sites) {
  if (!P.flagMulti || !sites || !sites.length) return P;
  const key = sites.join(",");
  if (P.siteFlag && P.siteFlagKey === key) return P;
  const basis = P.flagBasis || P;
  let m = MIT_FLAGGEN.get(src);
  if (!m) { m = new Map(); MIT_FLAGGEN.set(src, m); }
  let e = m.get(key);
  if (!e || e.basis !== basis) {
    const u1 = sites.map(() => 0), u2 = sites.map(() => 0), pos = new Map(sites.map((j, q) => [j, q]));
    // je Dorf und Laufzeit gemerkt: die Suche „Nächstes Prägedorf adeln“ rechnet viele Aufstellungen, die sich nur in
    // einem Prägedorf unterscheiden
    let proDorf = SIM_EINHEITEN.get(basis);
    if (!proDorf) { proDorf = new WeakMap(); SIM_EINHEITEN.set(basis, proDorf); }
    const lauf = src.map((s, i) => {
      const j = nearestSite(src, i, sites), tau = i === j ? 0 : travelHours(s, src[j], basis);
      let t = proDorf.get(s);
      if (!t) { t = new Map(); proDorf.set(s, t); }
      let r = t.get(tau);
      if (!r) {
        const q = simulate(s, tau, basis, basis.window);
        r = {u1: q.u1, u2: q.u2, route: null};
        // mit Handelsrouten wie Planner.get und Planner.mitRoute, damit Suche und Zeitplan dieselbe Zuordnung nehmen
        const ro = basis.routen ? dauerRoute(s, tau, basis) : null;
        if (ro) { const z = simulateRoute(s, tau, basis, basis.window, null, ro, basis.interval); if (z.coins > 1e-9) r.route = {u1: z.u1, u2: z.u2, gain: z.coins - q.coins}; }
        t.set(tau, r);
      }
      return {i, j, r};
    });
    let mit = null;
    if (basis.routen) {
      const g = lauf.filter(x => x.r.route).map(x => [x.i, x.r.route.gain]), L = basis.routenDoerfer || ROUTEN_DOERFER;
      if (g.length > L) { g.sort((a, b) => b[1] - a[1] || a[0] - b[0]); g.length = L; }
      mit = new Set(g.map(x => x[0]));
    }
    lauf.forEach(({i, j, r}) => {
      const x = mit && mit.has(i) ? r.route : r;
      u1[pos.get(j)] += x.u1; u2[pos.get(j)] += x.u2;
    });
    e = {basis, siteFlag: flaggenZuordnung(sites, u1, u2, basis).siteFlag, P: null};
    m.set(key, e);
  }
  if (!e.P || e.P.flagBasisFrom !== P) e.P = Object.assign({}, P, {siteFlag: e.siteFlag, siteFlagKey: key, flagBasis: basis, flagBasisFrom: P});
  return e.P;
}

/* ---------- Dörfer vorbereiten ----------
   Mit P.minMarket rechnet jedes Dorf mindestens mit dieser Marktstufe (Ausbau vor dem Start, Wunsch Dennis
   28.10.2026). b.market ist dann die gerechnete Stufe, marketFrom die Stufe aus der Übersicht. Ebenso
   P.minStorage für den Speicher (v0.5, 29.10.2026): größerer Speicher heißt größere Pakete und mehr Platz. */
/* Startbestand je Dorf und Rohstoff (Dennis 2a, 12.11.2026): mit eingefügtem Lagerstand (v.lager = [Holz, Lehm, Eisen]
   aus Übersichten › Produktion) beginnt das Dorf in der ganzen Rechnung mit seinem echten Lager, auf den Speicher
   begrenzt; sonst mit dem Startbestand in % des Speichers. Fremde Dörfer (s.leer) beginnen leer. */
function startBestand(s, P) {
  if (s.leer) return [0, 0, 0];
  if (s.lager) return s.lager.map(v => Math.min(s.cap, Math.max(0, +v || 0)));
  const z = Math.min(s.cap, s.cap * P.startPct / 100);
  return [z, z, z];
}
/* Bonus auf Speicher und Händler (12.11.2026): Produktionsübersicht (v.lagerSpeicher, v.haendlerGesamt) geteilt durch
   den Wert laut Stufe. Gilt auch für Mindeststufen. Nur plausible Faktoren (1 bis 2); weichen die beiden Übersichten
   voneinander ab (z. B. zwischendurch ausgebaut), rechnet das Dorf wie bisher mit den Stufen. */
function bonusFaktor(echt, laut) {
  if (!(echt > 0) || !(laut > 0)) return 1;
  const f = echt / laut;
  return f > 1.005 && f <= 2.02 ? f : 1;
}
function prepare(villages, P) {
  return villages.map((v, i) => {
    const storFrom = v.b.storage | 0, storage = Math.max(storFrom, P.minStorage || 0);
    const sFaktor = bonusFaktor(v.lagerSpeicher, storageCap(storFrom)), mFaktor = bonusFaktor(v.haendlerGesamt, merchantsAt(v.b.market | 0));
    const cap = Math.round(storageCap(storage) * sFaktor);
    const lager = Array.isArray(v.lager) ? v.lager.map(x => Math.min(cap, Math.max(0, +x || 0))) : null;
    const st0 = lager || [0, 1, 2].map(() => cap * P.startPct / 100), pk = cap * P.pkgPct / 100;
    const prod = {}, prodRoh = [0, 0, 0];
    RES.forEach((r, q) => { prodRoh[q] = P.production ? baseProd(v.b[r]) * P.speed : 0; prod[r] = prodRoh[q] * P.prodFactor; });
    const from = v.b.market | 0, market = Math.max(from, P.minMarket || 0);
    const b = market > from || storage > storFrom ? Object.assign({}, v.b, {market, storage}) : v.b;
    return {i, name: v.name, x: v.x, y: v.y, b, marketFrom: from, storageFrom: storFrom, cap, merchants: Math.round(merchantsAt(market) * mFaktor),
            mFaktor, sFaktor, snob: (v.b.snob || 0) >= 1, pkg: {wood: pk + st0[0], stone: pk + st0[1], iron: pk + st0[2]}, prod, prodRoh, lager};
  });
}

/* Produktion von Rohstoff q (0 Holz, 1 Lehm, 2 Eisen) im Zeitraum [t0, t1] (Stunden ab Start), mit den Boni aus P.boni,
   die ab Start h Stunden laufen (20.11.2026). Ohne Boni einfach Rate mal Dauer. */
const PROD_KEY = ["wood", "stone", "iron"];
function prodMenge(s, q, t0, t1, P) {
  if (t1 <= t0) return 0;
  let a = s.prod[PROD_KEY[q]] * (t1 - t0);
  if (P.boni && P.boni.length && s.prodRoh) for (const b of P.boni) {
    const ue = Math.min(t1, b.h) - Math.max(t0, 0);
    if (ue > 0 && b.f[q]) a += s.prodRoh[q] * b.f[q] * ue;
  }
  return a;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const travelHours = (a, b, P) => dist(a, b) * P.minPerField / 60;

/* ---------- Simulation eines Herkunftsdorfs ----------
   Klicks auf „Rohstoffe anfordern“ bei 0, T, 2T, … Jeder Klick schickt mit allen freien Händlern so viel, wie im
   Prägeverhältnis vorhanden ist (Holz:Lehm:Eisen = Münzkosten). Händler sind 2 × Laufzeit unterwegs. Paketmengen
   gelten als zuerst verschickt, die Produktion danach. Gerechnet wird in Münzeinheiten zum Grundpreis.
   tau = 0 heißt: das Dorf ist selbst Prägedorf, es prägt ohne Händler sofort. */
function simulate(s, tau, P, horizon, merchants, keepArrivals) {
  const cw = P.coin.wood, cs = P.coin.stone, ci = P.coin.iron, C = P.carry, T = P.interval;
  const M = merchants != null ? merchants : s.merchants;
  let pw = s.pkg.wood, ps = s.pkg.stone, pi = s.pkg.iron, lastProd = 0;
  // Mit P.ignoreRatio schicken die Händler alles, was im Dorf liegt; gerechnet in Rohstoffen / Münzpreis
  const avail = () => P.ignoreRatio ? (pw + ps + pi) / P.unitRes : Math.min(pw / cw, ps / cs, pi / ci);
  const pkgUnits = avail();
  let shipped = 0, coins = 0, minted = 0, inTime = 0, inWin = 0, doneAt = pkgUnits <= EPS ? 0 : Infinity, lastArrival = 0, u1 = 0, u2 = 0;
  const qT = [], qN = [];
  let qh = 0, busy = 0;
  const arrivals = keepArrivals ? [] : null;
  const prodOn = s.prod.wood + s.prod.stone + s.prod.iron > 0, boni = P.boni && P.boni.length > 0;
  for (let k = 0; ; k++) {
    const t = k * T;
    if (t > horizon + EPS) break;
    if (prodOn) {
      const a = Math.min(t, P.window) - Math.min(lastProd, P.window);
      if (a > 0) {
        if (boni) { const t0 = Math.min(lastProd, P.window), t1 = Math.min(t, P.window); pw += prodMenge(s, 0, t0, t1, P); ps += prodMenge(s, 1, t0, t1, P); pi += prodMenge(s, 2, t0, t1, P); }
        else { pw += s.prod.wood * a; ps += s.prod.stone * a; pi += s.prod.iron * a; }
      }
      lastProd = t;
    }
    while (qh < qT.length && qT[qh] <= t + EPS) { busy -= qN[qh]; qh++; }
    const freeCap = tau === 0 ? Infinity : (M - busy) * C;
    const units = Math.min(avail(), freeCap / P.unitRes);
    if (units > EPS) {
      if (tau > 0) {
        const used = Math.ceil(units * P.unitRes / C - 1e-7);
        busy += used; qT.push(t + 2 * tau); qN.push(used);
      }
      if (P.ignoreRatio) { const f = units * P.unitRes / (pw + ps + pi); pw -= pw * f; ps -= ps * f; pi -= pi * f; }
      else { pw -= units * cw; ps -= units * cs; pi -= units * ci; }
      const ta = t + tau, pkgPart = Math.max(0, Math.min(units, pkgUnits - shipped));
      shipped += units;
      if (pkgPart > 0 && doneAt === Infinity && shipped >= pkgUnits - 1e-7) doneAt = ta;
      if (ta <= P.window + EPS) { coins += units / (1 - reduction(ta, P)); minted += units; if (imErlass(ta, P)) u1 += units; else u2 += units; }
      if (pkgPart > 0 && ta <= P.deadline + EPS) inTime += pkgPart;
      if (pkgPart > 0 && ta <= P.window + EPS) inWin += pkgPart;
      if (ta > lastArrival) lastArrival = ta;
      if (arrivals) arrivals.push([ta, pkgPart, units]);
    }
    if (t >= P.window && shipped >= pkgUnits - 1e-7) break;   // Pakete weg, Prägezeit vorbei
  }
  return {tau, pkgUnits, inTime, inWin, coins, minted, doneAt, shipped, arrivals, u1, u2};
}

/* ---------- Standortsuche ---------- */
function Planner(src, P) {
  this.src = src; this.P = P; this.n = src.length; this.cache = new Map();
}
Planner.prototype.get = function (i, c) {
  const key = i * this.n + c;
  let r = this.cache.get(key);
  if (!r) {
    const tau = i === c ? 0 : travelHours(this.src[i], this.src[c], this.P);
    r = simulate(this.src[i], tau, this.P, this.P.window);
    // mit Handelsrouten: dieselbe Rechnung mit Dauerroute plus Anfordern. Genommen wird sie immer, wenn sie etwas bringt,
    // egal wie oft angefordert wird (Dennis 02.12.2026 14:08; bis dahin nur bei Gewinn); gain kann negativ sein
    const ro = this.P.routen ? dauerRoute(this.src[i], tau, this.P) : null;
    if (ro) {
      const q = simulateRoute(this.src[i], tau, this.P, this.P.window, null, ro, this.P.interval);
      if (q.coins > 1e-9) { r = Object.assign({}, r); r.route = q; r.gain = q.coins - r.coins; }
    }
    this.cache.set(key, r);
  }
  return r;
};
// Jedes Herkunftsdorf beliefert das nächstgelegene Prägedorf: kürzere Laufzeit ist bei gleichen Händlern immer besser.
Planner.prototype.assign = function (i, sites) {
  let best = sites[0], bd = Infinity;
  for (const c of sites) { const d = dist(this.src[i], this.src[c]); if (d < bd - EPS) { bd = d; best = c; } }
  return best;
};
Planner.prototype.evaluate = function (sites) {
  let coins = 0, minted = 0, pkg = 0, inTime = 0, inWin = 0, doneAt = 0, spread = 0;
  const multi = this.P.flagMulti, u1 = multi ? sites.map(() => 0) : null, u2 = multi ? sites.map(() => 0) : null;
  const mit = this.P.routen ? this.mitRoute(sites) : null;
  for (let i = 0; i < this.n; i++) {
    const c = this.assign(i, sites), r0 = this.get(i, c), r = mit && mit.has(i) ? r0.route : r0;
    coins += r.coins; minted += r.minted; pkg += r.pkgUnits; inTime += r.inTime; inWin += r.inWin; spread += r.pkgUnits * r.tau;
    if (r.doneAt > doneAt) doneAt = r.doneAt;
    if (multi) { const q = sites.indexOf(c); u1[q] += r.u1; u2[q] += r.u2; }
  }
  // verschiedene Flaggen: Münzen je Prägedorf mit der besten Zuordnung (sonst wie bisher, alle mit P.flagLevel)
  let siteFlag = null;
  if (multi) { const z = flaggenZuordnung(sites, u1, u2, this.P); coins = z.coins; siteFlag = z.siteFlag; }
  return {sites, coins, minted, pkg, inTime, inWin, share: pkg > EPS ? inTime / pkg : 1, doneAt, spread, siteFlag, mitRoute: mit};
};
/* Lieferdörfer mit Route: alle, denen die Dauerroute etwas bringt (seit 02.12.2026, vorher nur mit Gewinn gegenüber dem
   Anfordern), bei mehr als routenDoerfer (250, je Dorf gezählt) die mit dem größten Gewinn, auch negativ (wie routenPlan). */
Planner.prototype.mitRoute = function (sites) {
  const L = this.P.routenDoerfer || ROUTEN_DOERFER, g = [];
  for (let i = 0; i < this.n; i++) { const r = this.get(i, this.assign(i, sites)); if (r.route) g.push([i, r.gain]); }
  if (g.length > L) { g.sort((a, b) => b[1] - a[1] || a[0] - b[0]); g.length = L; }
  return new Set(g.map(x => x[0]));
};
/* Dauerroute eines Lieferdorfs für die Suche: alle Händler (größte Stufe der Routenliste), Abstand ab Hin- und Rückweg,
   damit die Händler zur nächsten Lieferung zurück sind. Im Testkonto (650 Dörfer) 0,1 bis 0,8 % über der genauen
   Routenrechnung mit drei gemeinsamen Routen. */
function dauerRoute(s, tau, P) {
  if (!(tau > 0) || !(s.merchants > 0)) return null;
  let n = 0;
  for (const x of ROUTE_N) if (x <= s.merchants) n = x;
  if (!n) return null;
  const dt = ROUTE_DT.find(d => d >= 2 * tau - 1e-9) || ROUTE_DT[ROUTE_DT.length - 1];
  return {a: routeMenge(n, P), dt};
}
// Reihenfolge: mehr Münzen, dann mehr Paketmenge rechtzeitig, dann früher fertig, dann kürzere Wege
function better(a, b) {
  const tol = 1e-7 * Math.max(1, Math.abs(b.coins));
  if (Math.abs(a.coins - b.coins) > tol) return a.coins > b.coins;
  if (Math.abs(a.inTime - b.inTime) > 1e-7) return a.inTime > b.inTime;
  if (a.doneAt !== b.doneAt) return a.doneAt < b.doneAt;
  return a.spread < b.spread;
}
Planner.prototype.bestSingle = function (cands) {
  let best = null;
  for (const c of cands) { const r = this.evaluate([c]); if (!best || better(r, best)) best = r; }
  return best;
};
/* ---------- Mehrere Prägedörfer ----------
   k = 1 und k = 2 werden vollständig durchsucht, ab k = 3 heuristisch: Start aus der besten Aufstellung mit k − 1
   Prägedörfern plus dem besten Zusatzdorf und zweiter Start aus k Haufen (gewichtetes k-means, je Haufen das
   Kandidatendorf am Schwerpunkt), danach so lange Prägedörfer gegen andere Kandidaten tauschen, wie es besser wird.
   Große Konten: höchstens 60 Kandidaten, je Haufen die nächsten am Schwerpunkt. */
const CAND_MAX = 60;
Planner.prototype.clusters = function (k) {
  const src = this.src, w = src.map(s => 1 + s.pkg.stone);
  const mean = src.reduce((m, s, i) => ({x: m.x + s.x * w[i], y: m.y + s.y * w[i], w: m.w + w[i]}), {x: 0, y: 0, w: 0});
  // Startpunkte: jeweils das Dorf, das am weitesten von allen bisherigen entfernt liegt
  const cent = [];
  let first = src[0], fd = -1;
  src.forEach(s => { const d = dist(s, {x: mean.x / mean.w, y: mean.y / mean.w}); if (d > fd) { fd = d; first = s; } });
  cent.push({x: first.x, y: first.y});
  while (cent.length < k) {
    let pick = null, pd = -1;
    src.forEach(s => { const d = Math.min(...cent.map(c => dist(s, c))); if (d > pd) { pd = d; pick = s; } });
    if (pd <= 0) break;
    cent.push({x: pick.x, y: pick.y});
  }
  const near = s => { let b = 0, bd = Infinity; cent.forEach((c, j) => { const d = dist(s, c); if (d < bd) { bd = d; b = j; } }); return b; };
  for (let it = 0; it < 15; it++) {
    const acc = cent.map(() => ({x: 0, y: 0, w: 0}));
    src.forEach((s, i) => { const a = acc[near(s)]; a.x += s.x * w[i]; a.y += s.y * w[i]; a.w += w[i]; });
    acc.forEach((a, j) => { if (a.w) cent[j] = {x: a.x / a.w, y: a.y / a.w}; });
  }
  return cent;
};
Planner.prototype.kCandidates = function (cands, k) {
  if (cands.length <= CAND_MAX) return cands;
  const per = Math.max(1, Math.floor(CAND_MAX / k)), pick = new Set();
  this.clusters(k).forEach(c => cands.slice().sort((a, b) => dist(this.src[a], c) - dist(this.src[b], c))
    .slice(0, per).forEach(i => pick.add(i)));
  return [...pick];
};
Planner.prototype.bestPair = function (cands) {
  cands = this.kCandidates(cands, 2);
  let best = null;
  for (let a = 0; a < cands.length; a++)
    for (let b = a + 1; b < cands.length; b++) {
      const r = this.evaluate([cands[a], cands[b]]);
      if (!best || better(r, best)) best = r;
    }
  return best;
};
Planner.prototype.improve = function (sites, cands) {
  let cur = this.evaluate(sites);
  for (let round = 0; round < 20; round++) {
    let changed = false;
    for (let pos = 0; pos < cur.sites.length; pos++) {
      for (const c of cands) {
        if (cur.sites.includes(c)) continue;
        const trial = cur.sites.slice(); trial[pos] = c;
        const r = this.evaluate(trial);
        if (better(r, cur)) { cur = r; changed = true; }
      }
    }
    if (!changed) break;
  }
  return cur;
};
Planner.prototype.bestK = function (cands, k, prevSites) {
  if (k === 1) return this.bestSingle(cands);
  if (k > cands.length) return null;
  if (k === 2) return this.bestPair(cands);
  cands = this.kCandidates(cands, k);
  if (k > cands.length) return null;
  const starts = [];
  if (prevSites && prevSites.length === k - 1) {
    let best = null;
    for (const c of cands) {
      if (prevSites.includes(c)) continue;
      const r = this.evaluate(prevSites.concat([c]));
      if (!best || better(r, best)) best = r;
    }
    if (best) starts.push(best.sites);
  }
  const seed = [];
  this.clusters(k).forEach(c => {
    const free = cands.filter(i => !seed.includes(i));
    if (free.length) seed.push(free.reduce((b, i) => (dist(this.src[i], c) < dist(this.src[b], c) ? i : b), free[0]));
  });
  if (seed.length === k) starts.push(seed);
  let best = null;
  for (const st of starts) { const r = this.improve(st, cands); if (!best || better(r, best)) best = r; }
  return best;
};

/* ---------- Einzelheiten zu einer Aufstellung ----------
   Lange Simulation je Dorf (bis 14 Tage) für „alles angekommen“, Ankunftsverlauf und Engpass-Einstufung:
   ok      Paketmenge kommt rechtzeitig an
   markt   kommt mit höherer Marktstufe rechtzeitig an (need = nötige Stufe)
   weit    kommt auch mit Markt 25 bei dieser Klickfrequenz nicht rechtzeitig an */
function details(src, P, sites, planner) {
  const rows = [], curve = [];
  let doneAt = 0;
  P = mitFlaggen(src, P, sites);
  const mit = P.routen ? planner.mitRoute(sites) : null;                // Lieferdörfer mit Handelsroute (20.11.2026)
  for (const s of src) {
    const site = planner.assign(s.i, sites), tau = s.i === site ? 0 : travelHours(s, src[site], P);
    const ro = mit && mit.has(s.i) ? dauerRoute(s, tau, P) : null;
    const lauf = (h, M, keep) => ro ? simulateRoute(s, tau, siteP(P, site), h, M, ro, P.interval) : simulate(s, tau, siteP(P, site), h, M, keep);
    const r = lauf(LONG_HORIZON, null, true);
    let status = "ok", need = null;
    if (r.inTime < r.pkgUnits - 1e-7) {
      status = "weit";
      for (let L = s.b.market + 1; L <= 25; L++) {
        const q = lauf(P.window, Math.round(merchantsAt(L) * (s.mFaktor || 1)));
        if (q.inTime >= q.pkgUnits - 1e-7) { status = "markt"; need = L; break; }
      }
    }
    // Status für die ganzen 48 h (Flaggendoppler), mit Erlass 1× getrennt von dem für die 24 h (Wunsch Dennis 28.11.2026 18:17)
    let status48 = status, need48 = need;
    if (P.deadline < P.window - EPS) {
      status48 = "ok"; need48 = null;
      if (r.inWin < r.pkgUnits - 1e-7) {
        status48 = "weit";
        for (let L = s.b.market + 1; L <= 25; L++) {
          const q = lauf(P.window, Math.round(merchantsAt(L) * (s.mFaktor || 1)));
          if (q.inWin >= q.pkgUnits - 1e-7) { status48 = "markt"; need48 = L; break; }
        }
      }
    }
    r.arrivals.forEach(([t, part]) => { if (part > 0) curve.push([t, part]); });
    if (r.doneAt > doneAt) doneAt = r.doneAt;
    rows.push({i: s.i, site, tau, dist: s.i === site ? 0 : dist(s, src[site]), merchants: s.merchants,
               pkgUnits: r.pkgUnits, inTime: r.inTime, inWin: r.inWin, coins: r.coins, doneAt: r.doneAt, status, need, status48, need48,
               trips: r.arrivals.length, route: !!ro});
  }
  curve.sort((a, b) => a[0] - b[0]);
  return {rows, curve, doneAt};
}

/* ---------- Gesamtrechnung ---------- */
/* ---------- Gesamtrechnung ----------
   Regel 9.1a (Dennis 28.10.2026), verallgemeinert auf beliebig viele Flaggendoppler (Dennis 23:24): ein weiterer
   Flaggendoppler wird nur empfohlen, wenn die Aufstellung mit einem weniger nicht alle Paket-Rohstoffe rechtzeitig
   schafft und der weitere mindestens minGainPct mehr Münzen bringt. Gerechnet wird bis zur ersten Aufstellung, die
   diese Hürde nicht nimmt, damit die Seite zeigen kann, warum dort Schluss ist, und immer mindestens bis K_MIN
   Flaggendoppler (Frage 8, Dennis 8a am 17.11.2026 16:46: bei langgezogenen Konten kann der dritte mehr bringen als der
   zweite). Empfohlen wird weiter nur bis vor die erste Aufstellung unter der Schwelle. */
const K_MAX = 8;
const K_MIN = 3;
function search(src, P, pl) {
  const all = src.map(s => s.i), ah = src.filter(s => s.snob).map(s => s.i);
  const cands1 = ah.length ? ah : all, candsK = ah.length >= 2 ? ah : all;
  const configs = [];
  const r1 = pl.bestSingle(cands1);
  r1.needsSnob = !ah.length; r1.gainPct = null;
  configs.push(r1);
  let recommend = 1, frei = true;
  for (let k = 2; k <= K_MAX && k <= candsK.length; k++) {
    const prev = configs[k - 2];
    const next = pl.bestK(candsK, k, prev.sites);
    if (!next) break;
    next.needsSnob = ah.length < k;
    next.gainPct = (next.coins / prev.coins - 1) * 100;
    configs.push(next);
    const stop = prev.share >= 1 - 1e-6 || next.gainPct < P.minGainPct - 1e-9;
    if (stop) frei = false;
    if (frei) recommend = k;
    if (!frei && k >= Math.max(P.fdCount || 0, K_MIN)) break;   // mindestens bis K_MIN, bei Vorgabe bis zu dieser Zahl
  }
  if (P.fdCount) recommend = Math.min(P.fdCount, configs.length);
  return {configs, recommend, ah, all};
}
/* Festgelegtes Prägedorf (Wunsch Dennis 17.11.2026 02:18): ein Dorf aus „Nächstes Prägedorf adeln“ kommt wie in der
   Suche als Empfänger ins Konto (Adelshof gilt als gebaut, keine Pakete, keine Produktion, beginnt leer) und bildet mit
   den Prägedörfern, die laut Suche bleiben, eine zusätzliche Aufstellung am Ende der Liste. Gesucht wird ohne dieses
   Dorf, die übrigen Aufstellungen bleiben dadurch unverändert. P.fest = {x, y, name, bleibt: [[x, y], …]}. */
function festDorf(P, i) {
  return {i, name: P.fest.name, x: P.fest.x, y: P.fest.y, b: {snob: 1, market: 0, storage: 0}, marketFrom: 0, storageFrom: 0,
          cap: P.ignoreRatio ? storageCap(30) : 0, merchants: 0, mFaktor: 1, sFaktor: 1, snob: true, leer: true, neu: true,
          pkg: {wood: 0, stone: 0, iron: 0}, prod: {wood: 0, stone: 0, iron: 0}, lager: null};
}
// Konto mit dem festgelegten Dorf am Ende und die Prägedörfer seiner Aufstellung; null, wenn ein bleibendes
// Prägedorf in der Eingabe fehlt (z. B. ausgeschlossen)
function festAufstellung(src, P) {
  if (!P.fest) return null;
  const sites = [];
  for (const [x, y] of P.fest.bleibt || []) {
    const i = src.findIndex(s => s.x === x && s.y === y);
    if (i < 0 || sites.includes(i)) return null;
    sites.push(i);
  }
  const s2 = src.concat([festDorf(P, src.length)]);
  return {src: s2, sites: sites.concat([src.length])};
}
function plan(villages, P) {
  const src0 = prepare(villages, P), fa = festAufstellung(src0, P), src = fa ? fa.src : src0;
  const pl = new Planner(src0, P);
  const out = {P, src, ahCount: src0.filter(s => s.snob).length};
  // Dörfer, die für die Mindeststufe den Marktplatz vorher ausbauen, und die Summe der Ausbaustufen
  const up = src0.filter(s => s.b.market > s.marketFrom);
  out.marketUp = {count: up.length, levels: up.reduce((n, s) => n + s.b.market - s.marketFrom, 0)};
  if (!src0.length) return out;
  const sr = search(src0, P, pl);
  out.configs = sr.configs.slice();
  out.recommend = sr.recommend;
  // selbst gewählte Prägedörfer (Wunsch Dennis 28.11.2026 18:20): P.siteWahl {k: [[x, y], …]} ersetzt die Aufstellung mit
  // k Prägedörfern; die Zahl der Flaggendoppler in der Empfehlung bleibt die der Suche
  if (P.siteWahl) {
    Object.keys(P.siteWahl).forEach(kk => {
      const k = +kk, c = out.configs[k - 1], idx = siteWahlIdx(src0, P.siteWahl[kk], k);
      if (!c) return;
      if (!idx) { (out.wahlFehlt = out.wahlFehlt || []).push(k); return; }
      if (idx.join(",") === c.sites.join(",")) return;
      const r = pl.evaluate(idx);
      r.needsSnob = c.needsSnob; r.gewaehlt = true; r.vorschlag = {sites: c.sites, coins: c.coins};
      out.configs[k - 1] = r;
    });
    out.configs.forEach((c, q) => { c.gainPct = q ? (c.coins / out.configs[q - 1].coins - 1) * 100 : null; });
  }
  if (P.fest) out.festFehlt = !fa;
  const pl2 = fa ? new Planner(src, P) : pl;
  if (fa) {
    const r = pl2.evaluate(fa.sites);
    r.needsSnob = false; r.gainPct = null; r.fest = true;
    out.configs.push(r);
    out.fest = {col: out.configs.length, k: fa.sites.length, x: P.fest.x, y: P.fest.y, name: P.fest.name};
  }
  out.details = out.configs.map(c => details(src, P, c.sites, pl2));
  // Bester Einzelstandort ohne Adelshof-Pflicht, nur als Hinweis, wenn er spürbar mehr bringt
  if (sr.ah.length && sr.ah.length < sr.all.length) {
    const any = pl.bestSingle(sr.all);
    if (!src[any.sites[0]].snob && any.coins > sr.configs[0].coins * 1.01) out.singleAny = any;
  }
  // Kurzformen für eine und zwei Aufstellungen
  out.single = sr.configs[0]; out.pair = sr.configs[1] || null;
  out.d1 = out.details[0]; out.d2 = out.details[1] || null;
  out.singleComplete = out.single.share >= 1 - 1e-6;
  out.gainPct = out.pair ? out.pair.gainPct : 0;
  return out;
}

/* Selbst gewählte Prägedörfer als Dorfindizes; null, wenn ein Dorf fehlt oder doppelt ist (28.11.2026) */
function siteWahlIdx(src, want, k) {
  if (!Array.isArray(want) || want.length !== k) return null;
  const idx = want.map(xy => src.findIndex(s => !s.leer && s.x === +xy[0] && s.y === +xy[1]));
  return idx.some(i => i < 0) || new Set(idx).size !== k ? null : idx;
}
/* Alternativen für ein Prägedorf (Wunsch Dennis 28.11.2026 18:20: Flagge erst nach 24 h umsetzbar, deshalb ein ähnlich
   gutes Dorf daneben). Prägedorf q der Aufstellung sites durch eines der nah nächsten Dörfer mit Adelshof ersetzen, die
   übrigen bleiben; einfache Rechnung wie die Suche. Seit 18:45 (Hinweis Dennis 18:40: Independence Pay direkt daneben
   fehlte, weil nur nach Münzen sortiert wurde, obwohl die ersten 20 nur 0,8 % auseinanderlagen): die nächsten Dörfer,
   die höchstens tol (Anteil, 0,5 %) weniger Münzen bringen als jetzt, nach Entfernung; reichen die nicht, die übrigen
   nach Münzen. [{i, dist, coins, diff, share, gleich}], dazu .besteNah: das Dorf mit den meisten Münzen unter den nah.
   Seit 20:02 (Wunsch Dennis 28.11.2026 19:59): mit sort "muenzen" einfach die besten nach Münzen (Seite: 10 aus den 30 nächsten). */
function alternativen(src, P, sites, q, anzahl, nah, tol, sort) {
  const pl = new Planner(src, P), basis = pl.evaluate(sites).coins, s0 = src[sites[q]], t = tol == null ? 0.005 : tol;
  const kand = src.filter(s => s.snob && !s.leer && !sites.includes(s.i)).sort((a, b) => dist(a, s0) - dist(b, s0)).slice(0, nah || 30);
  const alle = kand.map(c => {
    const st = sites.slice(); st[q] = c.i;
    const r = pl.evaluate(st);
    return {i: c.i, dist: dist(c, s0), coins: r.coins, diff: r.coins - basis, share: r.share, gleich: r.coins >= basis * (1 - t) - 1e-9};
  });
  const n = anzahl || 5;
  let out;
  if (sort === "muenzen") out = alle.slice().sort((a, b) => b.coins - a.coins || a.dist - b.dist).slice(0, n);
  else {
    const gut = alle.filter(x => x.gleich).sort((a, b) => a.dist - b.dist || b.coins - a.coins).slice(0, n);
    out = gut.concat(alle.filter(x => !gut.includes(x)).sort((a, b) => b.coins - a.coins).slice(0, n - gut.length));
  }
  out.besteNah = alle.length ? alle.reduce((a, b) => b.coins > a.coins ? b : a) : null;
  out.tol = t;
  return out;
}

/* Klickfrequenz: für jeden Abstand der Leiter die Aufstellungen mit 1 bis kMax Prägedörfern neu suchen */
function ladderStep(villages, P, minutes, kMax) {
  const Q = Object.assign({}, P, {intervalMin: minutes, interval: minutes / 60});
  const src = prepare(villages, Q), pl = new Planner(src, Q);
  const all = src.map(s => s.i), ah = src.filter(s => s.snob).map(s => s.i);
  const share = [], coins = [];
  // selbst gewählte Prägedörfer gelten auch hier (28.11.2026)
  const wahl = (k, r) => { const idx = P.siteWahl && P.siteWahl[k] ? siteWahlIdx(src, P.siteWahl[k], k) : null; return idx ? pl.evaluate(idx) : r; };
  let prev = wahl(1, pl.bestSingle(ah.length ? ah : all));
  share.push(prev.share); coins.push(prev.coins);
  const candsK = ah.length >= 2 ? ah : all;
  for (let k = 2; k <= (kMax || 2); k++) {
    const r = wahl(k, pl.bestK(candsK, k, prev.sites));
    if (!r) break;
    share.push(r.share); coins.push(r.coins); prev = r;
  }
  // festgelegtes Prägedorf (17.11.2026): kMax ist die Zahl der übrigen Aufstellungen, die festgelegte folgt danach
  const fa = festAufstellung(src, Q);
  if (fa && kMax) { const r = new Planner(fa.src, Q).evaluate(fa.sites); share[kMax] = r.share; coins[kMax] = r.coins; }
  return {min: minutes, share, coins};
}
/* Größter Klickabstand, bei dem alles rechtzeitig ankommt; sonst der größte, der 98 % des Bestwerts erreicht.
   k = Zahl der Prägedörfer. */
function requiredInterval(steps, k) {
  const ok = steps.filter(s => s.share[k - 1] != null);
  if (!ok.length) return null;
  const v = s => s.share[k - 1];
  const full = ok.filter(s => v(s) >= 1 - 1e-6);
  if (full.length) return {kind: "voll", min: Math.max(...full.map(s => s.min))};
  const top = Math.max(...ok.map(v));
  const near = ok.filter(s => v(s) >= 0.98 * top);
  return {kind: "plateau", min: Math.max(...near.map(s => s.min)), top};
}

/* ---------- Konto im Gleichschritt (v0.5, Wunsch Dennis 29.10.2026) ----------
   Statt „alle Pakete bei 0 h ohne Speichergrenze“ läuft das ganze Konto auf dem Klickraster 0, T, 2T, … < 48 h:
   - Ein Paket geht an alle Dörfer gleichzeitig: je Rohstoff Paketgröße × Speicherkapazität. Was über den
     Speicher geht, ist verloren (Überlauf). Laufende Produktion ebenfalls nur bis zur Speichergrenze.
   - Je Klick erst Pakete einlösen, dann Händler zurücknehmen und verschicken. Höchstens 3 Pakete je Klick.
   - Das Prägedorf prägt sofort, was ankommt oder dort liegt, und läuft nie über. Was nach dem Prägen über
     den Speicher geht (Rest außerhalb des Prägeverhältnisses), zählt nicht als Überlauf.
   - Mit P.ignoreRatio schicken die Händler Holz, Lehm und Eisen im Verhältnis des Dorfbestands; geprägt wird
     im Prägedorf weiter nach dem knappsten Rohstoff.
   cnt[k] = Zahl der Pakete am Klick k. */
const MAX_PER_CLICK = 3;
const maxPerClick = P => Math.max(1, Math.min(MAX_PER_CLICK, Math.floor(100 / P.pkgSize + 1e-9)));
const lastClick = P => Math.max(0, Math.floor((P.window - EPS) / P.interval));
const COIN = P => [P.coin.wood, P.coin.stone, P.coin.iron];

/* Ein Herkunftsdorf: Bestand, Pakete, Händler. Jede Lieferung geht an sink(Ankunftszeit, Holz, Lehm, Eisen).
   M = Händler; send = false: das Dorf verschickt nichts (nicht dabei), nur Bestand und Überlauf.
   ovClick (optional) sammelt den Überlauf je Klick.
   acc (optional, 10.14) sammelt je Rohstoff [Holz, Lehm, Eisen]: ov Überlauf beim Einlösen, arr bis zur Frist
   (P.deadline) im Prägedorf angekommen, lok im Dorf selbst geprägt.
   P.mintLocal (10.15, Dennis 1a): Hat das Lieferdorf einen Adelshof, prägt es beim Einlösen im Prägeverhältnis,
   was sonst überlaufen würde, zum Grundpreis (vorsichtig: ohne eigene Flagge und ohne Erlass). Das ist der
   kleinste Wert über die drei Rohstoffe, der Rest läuft weiter über. lokal: so geprägte Münzen. */
const ST = new Float64Array(3), QT = [], QN = [];
function villageRun(s, tau, P, cnt, M, sink, send, ovClick, acc) {
  const T = P.interval, C = P.carry, cw = P.coin.wood, cs = P.coin.stone, ci = P.coin.iron;
  const add1 = P.pkgSize / 100 * s.cap, S0 = startBestand(s, P);
  // P.ohneSpeicher (17.11.2026): Pakete und Produktion ohne Speichergrenze, für „Münzen ohne Überlauf“
  const cap = P.ohneSpeicher ? Infinity : s.cap;
  let p0 = s.prod.wood * T, p1 = s.prod.stone * T, p2 = s.prod.iron * T;
  const boni = P.boni && P.boni.length > 0;                                 // Produktionsbonus: Menge je Abstand neu
  // 10.16: Vorrat aus dem Tausch vor dem Start (s.vorab = [Holz, Lehm, Eisen] zusätzlich zum Startbestand)
  const vb = s.vorab;
  let w = vb ? Math.min(cap, S0[0] + vb[0]) : S0[0], st = vb ? Math.min(cap, S0[1] + vb[1]) : S0[1], ir = vb ? Math.min(cap, S0[2] + vb[2]) : S0[2];
  let qh = 0, qn = 0, busy = 0, overflow = 0, pkgRes = 0, lokal = 0;
  const lok = P.mintLocal && s.snob && send !== false;
  for (let k = 0; k < cnt.length; k++) {
    const t = k * T;
    if (k > 0) {
      if (boni) { p0 = prodMenge(s, 0, t - T, t, P); p1 = prodMenge(s, 1, t - T, t, P); p2 = prodMenge(s, 2, t - T, t, P); }
      w = Math.min(cap, w + p0); st = Math.min(cap, st + p1); ir = Math.min(cap, ir + p2);
    }
    const n = cnt[k];
    if (n) {
      const add = n * add1;
      pkgRes += 3 * add;
      let ov = 0;
      if (lok) {
        const u = Math.min(Math.max(0, w + add - cap) / cw, Math.max(0, st + add - cap) / cs, Math.max(0, ir + add - cap) / ci);
        if (u > EPS) {
          w -= u * cw; st -= u * cs; ir -= u * ci; lokal += u;
          if (acc) { acc.lok[0] += u * cw; acc.lok[1] += u * cs; acc.lok[2] += u * ci; }
        }
      }
      w += add; if (w > cap) { ov += w - cap; if (acc) acc.ov[0] += w - cap; w = cap; }
      st += add; if (st > cap) { ov += st - cap; if (acc) acc.ov[1] += st - cap; st = cap; }
      ir += add; if (ir > cap) { ov += ir - cap; if (acc) acc.ov[2] += ir - cap; ir = cap; }
      overflow += ov;
      if (ovClick) ovClick[k] += ov;
    }
    if (send === false) continue;
    while (qh < qn && QT[qh] <= t + EPS) { busy -= QN[qh]; qh++; }
    const free = (M - busy) * C;
    if (free <= EPS) continue;
    let a0, a1, a2;
    if (P.ignoreRatio) {
      const tot = w + st + ir;
      if (tot <= EPS) continue;
      const q = Math.min(1, free / tot);
      a0 = w * q; a1 = st * q; a2 = ir * q;
    } else {
      const u = Math.min(w / cw, st / cs, ir / ci, free / P.unitRes);
      if (u <= EPS) continue;
      a0 = u * cw; a1 = u * cs; a2 = u * ci;
    }
    const amt = a0 + a1 + a2;
    if (amt <= EPS) continue;
    const used = Math.ceil(amt / C - 1e-7);
    busy += used; QT[qn] = t + 2 * tau; QN[qn] = used; qn++;
    w -= a0; st -= a1; ir -= a2;
    if (sink && t + tau <= P.window + EPS) sink(t + tau, a0, a1, a2);
    if (acc && t + tau <= P.deadline + EPS) { acc.arr[0] += a0; acc.arr[1] += a1; acc.arr[2] += a2; }
    if (acc && acc.arrW && t + tau <= P.window + EPS) { acc.arrW[0] += a0; acc.arrW[1] += a1; acc.arrW[2] += a2; }
  }
  return {overflow, pkgRes, lokal};
}

/* Prägedorf: eigene Klicks (Produktion, Pakete) und Ankünfte in zeitlicher Folge (Fächer je Klickabstand),
   sofort prägen, was im Prägeverhältnis da ist. bins[k] = Ankünfte im Abstand [kT, (k+1)T).
   acc (optional, 10.14): arr eigene Pakete und Produktion bis zur Frist, sov Überschuss je Rohstoff, der nach dem
   Prägen über den Speicher geht (meist Holz und Eisen, weil Lehm das Prägen begrenzt). */
function siteRun(s, P, cnt, bins, acc) {
  const T = P.interval, cw = P.coin.wood, cs = P.coin.stone, ci = P.coin.iron, cap = P.ohneSpeicher ? Infinity : s.cap;
  // s.leer (10.17): fremdes Dorf nur als Empfänger, ohne eigene Pakete und ohne Startbestand
  const add1 = s.leer ? 0 : P.pkgSize / 100 * s.cap, S0 = startBestand(s, P);
  const vb = s.vorab;                                                      // 10.16, wie in villageRun
  let w = vb ? Math.min(cap, S0[0] + vb[0]) : S0[0], st = vb ? Math.min(cap, S0[1] + vb[1]) : S0[1], ir = vb ? Math.min(cap, S0[2] + vb[2]) : S0[2];
  let coins = 0, minted = 0, pkgRes = 0;
  const mint = t => {
    const u = Math.min(w / cw, st / cs, ir / ci);
    if (u > EPS && t <= P.window + EPS) { coins += u / (1 - reduction(t, P)); minted += u; w -= u * cw; st -= u * cs; ir -= u * ci; }
    if (w > cap) { if (acc) acc.sov[0] += w - cap; w = cap; }
    if (st > cap) { if (acc) acc.sov[1] += st - cap; st = cap; }
    if (ir > cap) { if (acc) acc.sov[2] += ir - cap; ir = cap; }
  };
  const K = cnt.length, boni = P.boni && P.boni.length > 0;
  for (let k = 0; k <= K; k++) {
    if (k < K) {
      const add = cnt[k] * add1;
      pkgRes += 3 * add;
      const t = k * T;
      const q0 = (k > 0 ? (boni ? prodMenge(s, 0, t - T, t, P) : s.prod.wood * T) : 0) + add,
            q1 = (k > 0 ? (boni ? prodMenge(s, 1, t - T, t, P) : s.prod.stone * T) : 0) + add,
            q2 = (k > 0 ? (boni ? prodMenge(s, 2, t - T, t, P) : s.prod.iron * T) : 0) + add;
      w += q0; st += q1; ir += q2;
      if (acc && k * T <= P.deadline + EPS) { acc.arr[0] += q0; acc.arr[1] += q1; acc.arr[2] += q2; }
      if (acc && acc.arrW && k * T <= P.window + EPS) { acc.arrW[0] += q0; acc.arrW[1] += q1; acc.arrW[2] += q2; }
      mint(k * T);
    }
    const b = bins && bins[k];
    if (b) for (let j = 0; j < b.length; j += 4) { w += b[j + 1]; st += b[j + 2]; ir += b[j + 3]; mint(b[j]); }
  }
  return {coins, pkgRes, minted};
}

/* Rohstoffmengen eines Zeitplans (10.14, Wunsch Dennis 07.11.2026), je Rohstoff [Holz, Lehm, Eisen]:
   G Paket-Rohstoffe, O Überlauf beim Einlösen (Lieferdörfer), A rechtzeitig angekommen, N nicht rechtzeitig,
   S Rest (nicht prägbarer Überschuss, der im Dorf bleibt), sov Überschuss im Prägedorf nach dem Prägen,
   L im Lieferdorf mit Adelshof geprägt statt übergelaufen (10.15, P.mintLocal).
   Pakete gelten wie in der einfachen Rechnung als zuerst verschickt. Im Prägeverhältnis zählt nur die prägbare
   Paketmenge (Münzeinheiten, meist von Lehm begrenzt) als rechtzeitig oder nicht rechtzeitig, umgerechnet mit den
   Münzkosten; mit P.ignoreRatio je Rohstoff direkt. share = A ÷ (A + N). */
/* Seit 28.11.2026 (Hinweis Dennis 17:31: „nicht rechtzeitig“ hieß mit Erlass bis 24 h, ohne bis 48 h): A bis zur Frist
   (mit Erlass 1× die 24 h des Erlasses, sonst 48 h), B nach der Frist, aber noch in den 48 h (ohne Erlass-Rabatt geprägt;
   ohne Erlass 0), N nach den 48 h (nicht mehr geprägt). share = A ÷ (A + B + N), shareW = (A + B) ÷ (A + B + N). */
function mengenNeu() { return {G: [0, 0, 0], O: [0, 0, 0], L: [0, 0, 0], A: [0, 0, 0], B: [0, 0, 0], N: [0, 0, 0], S: [0, 0, 0], sov: [0, 0, 0]}; }
function mengenDorf(m, P, pkgEach, ov, arr, lok, arrW) {
  const c = COIN(P), l = lok || [0, 0, 0], aw = arrW || arr;
  for (let r = 0; r < 3; r++) { m.G[r] += pkgEach; m.O[r] += ov[r]; m.L[r] += l[r]; }
  if (P.ignoreRatio) {
    for (let r = 0; r < 3; r++) {
      const eff = Math.max(0, pkgEach - ov[r] - l[r]), a = Math.min(eff, arr[r]), b = Math.max(0, Math.min(eff, aw[r]) - a);
      m.A[r] += a; m.B[r] += b; m.N[r] += eff - a - b;
    }
  } else {
    let eff = Infinity, an = Infinity, aW = Infinity;
    for (let r = 0; r < 3; r++) { eff = Math.min(eff, Math.max(0, pkgEach - ov[r] - l[r]) / c[r]); an = Math.min(an, arr[r] / c[r]); aW = Math.min(aW, aw[r] / c[r]); }
    const a = Math.min(eff, an), b = Math.max(0, Math.min(eff, aW) - a);
    for (let r = 0; r < 3; r++) { m.A[r] += a * c[r]; m.B[r] += b * c[r]; m.N[r] += (eff - a - b) * c[r]; }
  }
}
function mengenFertig(m) {
  if (!m.B) m.B = [0, 0, 0];
  for (let r = 0; r < 3; r++) m.S[r] = Math.max(0, m.G[r] - m.O[r] - m.L[r] - m.A[r] - m.B[r] - m.N[r]);
  const sum = v => v[0] + v[1] + v[2], a = sum(m.A), b = sum(m.B), n = sum(m.N);
  m.share = a + b + n > EPS ? a / (a + b + n) : 1;
  m.shareW = a + b + n > EPS ? (a + b) / (a + b + n) : 1;
  return m;
}
/* Dieselben Mengen aus der einfachen Rechnung (Berechnung 1, Dennis 1a am 07.11.2026): alle Pakete bei 0 h, ohne
   Speichergrenze, deshalb ohne Überlauf. r: Ergebnis von Planner.evaluate (pkg und inTime in Münzeinheiten). */
function mengenEinfach(src, r, P) {
  const m = mengenNeu(), c = P.ignoreRatio ? [P.unitRes / 3, P.unitRes / 3, P.unitRes / 3] : COIN(P);
  src.forEach(s => { m.G[0] += s.pkg.wood; m.G[1] += s.pkg.stone; m.G[2] += s.pkg.iron; });
  const a = Math.max(0, r.inTime), w = Math.max(a, r.inWin != null ? r.inWin : r.inTime), b = w - a, n = Math.max(0, r.pkg - w);
  for (let k = 0; k < 3; k++) { m.A[k] = a * c[k]; m.B[k] = b * c[k]; m.N[k] = n * c[k]; }
  return mengenFertig(m);
}
/* Rohstoffe zu Münzeinheiten, je Rohstoff [Holz, Lehm, Eisen]; für den Mehrertrag in der Begründung (10.14). */
const rohstoffeAus = (units, P) => COIN(P).map(c => units * c);
/* Tausch in den Lieferdörfern mit „Verhältnis ignorieren“ (10.16, Nachtrag 10.11.2026). Das Prägedorf prägt aus
   allem, was ankommt, deshalb hängt der Nutzen eines Tauschs in einem Lieferdorf von allen anderen ab. Bis 10.11.2026
   bekamen alle Lieferdörfer ohne Überlauf denselben Anteil; das war zu grob, oft tauschte dann nur das Prägedorf
   (Hinweis Dennis 10.11.2026). Jetzt Schritt für Schritt: je Lieferdorf ein Raster von Tauschmengen vorrechnen (was bis
   zur Frist im Prägedorf ankommt, je Rohstoff, und der Überlauf des Dorfes); als Reihenfolge dient eine Näherung (Summe
   aller Ankünfte samt Startbestand und eigenen Paketen des Prägedorfs, knappster Rohstoff), jeder Schritt wird aber mit
   der ganzen Rechnung (all) geprüft, weil das Prägedorf mit seinem Speicher nicht alles aufnehmen kann. Ein Schritt
   zählt, wenn er mindestens 0,25 Münzen bringt, das Dorf nicht mehr überläuft als ohne Tausch und mindestens 90 % des
   zusätzlichen Lehms und Holzes geprägt werden; sonst wird dieser Schritt nicht mehr versucht. Höchstens maxEval
   ganze Rechnungen.
   punkte(i): [{a, b, holz, lehm}] mit ganzzahligen Rasterschritten a (Lehm) und b (Holz), punkte(i)[0] ohne Tausch;
   setze(i, p) setzt s.vorab. Ergebnis: Map i -> {p, plus} (plus: Mehrmünzen der Schritte dieses Dorfes), Vorrat
   bleibt gesetzt. */
function poolWahl(src, P, sites, cnt, kand, punkte, setze, all, maxEval) {
  const {site, tau} = src._ls, c = COIN(P), pool = new Map(), kset = new Set(kand);
  for (const j of sites) {
    const s = src[j], acc = {arr: [0, 0, 0], sov: [0, 0, 0]}, S0 = startBestand(s, P), vb = s.vorab;
    siteRun(s, P, cnt, null, acc);
    pool.set(j, [0, 1, 2].map(r => acc.arr[r] + (vb ? Math.min(s.cap, S0[r] + vb[r]) : S0[r])));
  }
  const lauf = i => {
    const D = [0, 0, 0], s = src[i];
    const r = villageRun(s, tau[i], P, cnt, s.merchants, (ta, a0, a1, a2) => { D[0] += a0; D[1] += a1; D[2] += a2; }, true, null, null);
    return {D, ov: r.overflow, lok: r.lokal};
  };
  const tab = new Map();
  src.forEach((s, i) => {
    if (site[i] === i) return;
    const v = pool.get(site[i]);
    if (!kset.has(i)) { const e = lauf(i); for (let r = 0; r < 3; r++) v[r] += e.D[r]; return; }
    const pts = punkte(i), werte = pts.map(p => { setze(i, p); return lauf(i); });
    setze(i, pts[0]);
    tab.set(i, {pts, werte, cur: 0, idx: new Map(pts.map((p, q) => [p.a + "," + p.b, q])), plus: 0, aus: new Set()});
    for (let r = 0; r < 3; r++) v[r] += werte[0].D[r];
  });
  const f = v => Math.min(v[0] / c[0], v[1] / c[1], v[2] / c[2]);
  let jetzt = all(), evals = 0;
  while (evals < (maxEval || 400)) {
    let best = null;
    tab.forEach((t, i) => {
      const p = t.pts[t.cur], w0 = t.werte[t.cur], v = pool.get(site[i]), f0 = f(v);
      for (const [da, db] of [[1, 0], [0, 1], [1, 1]]) {
        const q = t.idx.get((p.a + da) + "," + (p.b + db));
        if (q == null || t.aus.has(q)) continue;
        const w = t.werte[q];
        if (w.ov > t.werte[0].ov + 1) continue;
        const d = f([0, 1, 2].map(r => v[r] - w0.D[r] + w.D[r])) - f0 + (w.lok - w0.lok);
        if (d > 1e-6 && (!best || d > best.d + 1e-9)) best = {i, q, d};
      }
    });
    if (!best) break;
    const t = tab.get(best.i), p0 = t.pts[t.cur], p1 = t.pts[best.q];
    setze(best.i, p1);
    const e = all();
    evals++;
    const du = e.u - jetzt.u, dL = p1.lehm - p0.lehm, dH = p1.holz - p0.holz;
    if (e.c > jetzt.c + 0.25 && e.ov <= jetzt.ov + 1e-6 && du * c[1] >= 0.9 * dL - 1 && du * c[0] >= 0.9 * dH - 1) {
      const v = pool.get(site[best.i]), w0 = t.werte[t.cur], w = t.werte[best.q];
      for (let r = 0; r < 3; r++) v[r] += w.D[r] - w0.D[r];
      t.plus += e.c - jetzt.c; t.cur = best.q; jetzt = e;
    } else { setze(best.i, p0); t.aus.add(best.q); }
  }
  const out = new Map();
  tab.forEach((t, i) => { setze(i, t.pts[t.cur]); if (t.cur) out.set(i, {p: t.pts[t.cur], plus: t.plus}); });
  return out;
}

/* ---------- Tausch vor dem Start (10.16, Wunsch Dennis 08.11.2026, Entscheidung 1a, 2a, 3b) ----------
   Münzen kosten mehr Lehm als Holz und Eisen, deshalb bleibt Eisen (und etwas Holz) liegen. Wer vor dem Start
   Eisen gegen Lehm und Holz tauscht und mit diesem Vorrat beginnt, verschickt das übrige Eisen mit.
   Je Dorf wird der Vorrat an Lehm und Holz (0 bis 100 % des Speichers, erst in 10-%-, dann in 2,5-%-Schritten)
   mit den meisten Münzen gesucht, bei dem das Dorf nicht mehr überläuft als ohne Vorrat; bei gleichen Münzen der
   kleinere Vorrat. Zeitplan der Pakete bleibt. Im Prägeverhältnis rechnet jedes Dorf für sich (Lieferdörfer
   beeinflussen sich nicht); mit „Verhältnis ignorieren“ gleicht erst das Prägedorf aus, deshalb wird dort mit der
   ganzen Rechnung gesucht: Lieferdörfer Schritt für Schritt (poolWahl, seit 10.11.2026 statt eines gemeinsamen
   Anteils), dann je Prägedorf.
   Ergebnis: dorf [{i, vorab: [Holz, Lehm, 0], plus}], coins0/1, units0/1, rest0/1 (liegen gebliebene Rohstoffe
   je Rohstoff vor und nach dem Tausch), ov0/1. */
function vorabTausch(src, P, sites, cnt) {
  P = mitFlaggen(src, P, sites);
  const base = lockstep(src, P, sites, cnt, true), {site, tau} = src._ls, isSite = new Set(sites);
  const sink = (acc, Pz) => (ta, a0) => { acc.c += a0 / P.coin.wood / (1 - reduction(ta, Pz)); acc.u += a0 / P.coin.wood; };
  const one = i => {
    if (isSite.has(i)) { const r = siteRun(src[i], siteP(P, i), cnt, null); return {c: r.coins, ov: 0, u: r.minted}; }
    const acc = {c: 0, u: 0}, r = villageRun(src[i], tau[i], P, cnt, src[i].merchants, sink(acc, siteP(P, site[i])), true, null, null);
    return {c: acc.c + r.lokal, ov: r.overflow, u: acc.u + r.lokal};
  };
  const all = () => { const r = lockstep(src, P, sites, cnt, false); return {c: r.coins, ov: r.ov, u: r.units}; };
  // nur so viel tauschen, wie danach auch geprägt wird: mindestens 90 % des Vorrats an Lehm und an Holz
  const genutzt = (e, b, holz, lehm) => (e.u - b.u) * P.coin.stone >= 0.9 * lehm - 1 && (e.u - b.u) * P.coin.wood >= 0.9 * holz - 1;
  const suche = (i, evalf, ovMax) => {
    const s = src[i], b = evalf();
    let best = {f: 0, g: 0, c: b.c};
    const probe = (f, g) => {
      if (f < -EPS || g < -EPS || f > 1 + EPS || g > 1 + EPS) return;
      s.vorab = [g * s.cap, f * s.cap, 0];
      const e = evalf();
      if (e.ov > ovMax(b) + 1e-6 || !genutzt(e, b, g * s.cap, f * s.cap)) return;
      if (e.c > best.c + 0.25 || (Math.abs(e.c - best.c) <= 0.25 && f + g < best.f + best.g)) best = {f, g, c: e.c};
    };
    for (let f = 0; f <= 1 + EPS; f += 0.1) for (let g = 0; g <= 1 + EPS; g += 0.1) probe(f, g);
    const f0 = best.f, g0 = best.g;
    for (let df = -0.075; df <= 0.075 + EPS; df += 0.025) for (let dg = -0.075; dg <= 0.075 + EPS; dg += 0.025) probe(f0 + df, g0 + dg);
    s.vorab = null;
    return best.c > b.c + 0.5 ? {i, vorab: [best.g * s.cap, best.f * s.cap, 0], plus: best.c - b.c, site: isSite.has(i)} : null;
  };
  const dorf = [];
  if (!P.ignoreRatio) src.forEach((s, i) => { const d = suche(i, () => one(i), b => b.ov + 1); if (d) dorf.push(d); });
  else {
    // Lieferdörfer Schritt für Schritt (poolWahl), danach die Prägedörfer einzeln mit der ganzen Rechnung
    const lief = src.map((_, i) => i).filter(i => !isSite.has(i));
    const punkte = i => { const s = src[i], pts = [];
      for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) pts.push({a, b, lehm: a / 10 * s.cap, holz: b / 10 * s.cap});
      return pts; };
    const wahl = poolWahl(src, P, sites, cnt, lief, punkte, (i, p) => { src[i].vorab = p.a + p.b > 0 ? [p.holz, p.lehm, 0] : null; }, all);
    wahl.forEach((w, i) => dorf.push({i, vorab: src[i].vorab, plus: w.plus, site: false}));
    for (const j of sites) {
      const d = suche(j, all, b => b.ov);
      if (d) { dorf.push(d); src[j].vorab = d.vorab; }
    }
  }
  dorf.forEach(d => { src[d.i].vorab = d.vorab; });
  const after = lockstep(src, P, sites, cnt, true);
  src.forEach(s => { s.vorab = null; });
  const z = [0, 1, 2].map(r => dorf.reduce((a, d) => a + d.vorab[r], 0)), du = after.units - base.units;
  const rest0 = [0, 1, 2].map(r => base.mengen.S[r] + (P.ignoreRatio ? base.mengen.sov[r] : 0));
  const rest1 = rest0.map((v, r) => Math.max(0, v + z[r] - du * COIN(P)[r]));
  return {dorf, coins0: base.coins, coins1: after.coins, units0: base.units, units1: after.units, ov0: base.ov, ov1: after.ov,
          vorab: z, rest0, rest1};
}

/* ---------- Tausch mit dem Lagerstand (10.16 Nachtrag, Wunsch Dennis 10.11.2026) ----------
   Mit eingefügtem Lagerstand zählt, was jetzt in den Dörfern liegt: das vorhandene Eisen wird bestmöglich gegen
   Lehm und Holz getauscht (nicht mehr: so viel Vorrat, wie die Pakete ohne Überlauf brauchen könnten). Jedes Dorf mit
   Lagerstand beginnt mit seinem Lagerstand, Dörfer ohne Lagerstand wie eingestellt und tauschen nicht. Getauscht wird
   in ganzen Marktangeboten zu je einer Händlerlast ohne Händlerbonus (P.carryMarkt), Eisen gegen Lehm oder Holz zum
   Kurs (Lehm bzw. Holz je Eisen); nie mehr Eisen, als im Dorf liegt, nie mehr Lehm oder Holz, als der Speicher fasst.
   Je Dorf die meisten Münzen, ohne dass es mehr überläuft als ohne Tausch und solange mindestens 90 % des
   eingetauschten Lehms und Holzes geprägt werden; bei fast gleichen Münzen (0,25) weniger Angebote. Suche: Raster
   über die Zahl der Angebote für Lehm und für Holz, dann Musterschritte bis auf einzelne Angebote. Mit „Verhältnis
   ignorieren“ wie in vorabTausch: Lieferdörfer Schritt für Schritt (poolWahl), dann je Prägedorf mit der ganzen
   Rechnung.
   lager: {"x|y": {wood, stone, iron}} wie aus parseLager. Ergebnis: {einheit, pro, dorf [{i, aL, aH, eisen, lehm,
   holz, plus, site, jetzt: [Holz, Lehm, Eisen], nach}], coins0, coins1, ov0, ov1, jetzt, nach (Summen über die Dörfer
   mit Lagerstand), mitLager, ohneLager, zuWenig (Eisen unter einer Händlerlast), ohneNutzen}. */
function lagerTausch(src, P, sites, cnt, lager, kurs) {
  P = mitFlaggen(src, P, sites);
  const unit = P.carryMarkt || P.carry / (P.merchantBonus ? 1.5 : 1);
  const pro = Math.max(1, Math.round(unit * (kurs > 0 ? kurs : 1))), isSite = new Set(sites);
  const X = src.map(s => {
    const l = lager && lager[s.x + "|" + s.y];
    return l ? [Math.min(s.cap, +l.wood || 0), Math.min(s.cap, +l.stone || 0), Math.min(s.cap, +l.iron || 0)] : null;
  });
  const nach = (i, aL, aH) => { const x = X[i]; return [x[0] + aH * pro, x[1] + aL * pro, x[2] - (aL + aH) * unit]; };
  const setze = (i, aL, aH) => { const s = src[i], z = startBestand(s, P); s.vorab = nach(i, aL, aH).map((v, r) => v - z[r]); };
  const grenzen = i => {
    const s = src[i], x = X[i];
    return {nE: Math.floor(x[2] / unit + 1e-9), nL: Math.max(0, Math.floor((s.cap - x[1]) / pro + 1e-9)), nH: Math.max(0, Math.floor((s.cap - x[0]) / pro + 1e-9))};
  };
  try {
    src.forEach((s, i) => { if (X[i]) setze(i, 0, 0); else s.vorab = null; });
    const base = lockstep(src, P, sites, cnt, true), {tau, site} = src._ls;
    const sink = (acc, Pz) => (ta, a0) => { acc.c += a0 / P.coin.wood / (1 - reduction(ta, Pz)); acc.u += a0 / P.coin.wood; };
    const one = i => {
      if (isSite.has(i)) { const r = siteRun(src[i], siteP(P, i), cnt, null); return {c: r.coins, ov: 0, u: r.minted}; }
      const acc = {c: 0, u: 0}, r = villageRun(src[i], tau[i], P, cnt, src[i].merchants, sink(acc, siteP(P, site[i])), true, null, null);
      return {c: acc.c + r.lokal, ov: r.overflow, u: acc.u + r.lokal};
    };
    const all = () => { const r = lockstep(src, P, sites, cnt, false); return {c: r.coins, ov: r.ov, u: r.units}; };
    const genutzt = (e, b, holz, lehm) => (e.u - b.u) * P.coin.stone >= 0.9 * lehm - 1 && (e.u - b.u) * P.coin.wood >= 0.9 * holz - 1;
    const wahl = new Map();                                                   // i -> [aL, aH]
    const suche = (i, evalf, ovMax) => {
      const {nE, nL, nH} = grenzen(i);
      if (nE < 1 || nL + nH < 1) return;
      setze(i, 0, 0);
      const b = evalf(), seen = new Set();
      let best = {aL: 0, aH: 0, c: b.c}, top = b.c;
      const probe = (aL, aH) => {
        aL = Math.round(aL); aH = Math.round(aH);
        if (aL < 0 || aH < 0 || aL > nL || aH > nH || aL + aH > nE) return false;
        const key = aL + "," + aH;
        if (seen.has(key)) return false;
        seen.add(key);
        setze(i, aL, aH);
        const e = evalf();
        if (e.ov > ovMax(b) + 1e-6 || !genutzt(e, b, aH * pro, aL * pro)) return false;
        top = Math.max(top, e.c);
        if (e.c > best.c + 0.25 || (e.c >= top - 0.25 && aL + aH < best.aL + best.aH)) { best = {aL, aH, c: e.c}; return true; }
        return false;
      };
      const mL = Math.min(nL, nE), mH = Math.min(nH, nE), gL = Math.max(1, Math.ceil(mL / 10)), gH = Math.max(1, Math.ceil(mH / 10));
      for (let aL = 0; aL <= mL; aL += gL) for (let aH = 0; aH <= Math.min(mH, nE - aL); aH += gH) probe(aL, aH);
      probe(mL, 0); probe(0, mH); probe(mL, Math.min(mH, nE - mL));
      for (let d = Math.max(1, Math.ceil(Math.max(gL, gH) / 2)); d >= 1; d = d === 1 ? 0 : Math.ceil(d / 2)) {
        for (let runde = 0; runde < 40; runde++) {
          const {aL, aH} = best;
          let besser = false;
          for (const [x, y] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, -d], [-d, d], [d, d], [-d, -d]]) if (probe(aL + x, aH + y)) besser = true;
          if (!besser) break;
        }
      }
      if (best.aL + best.aH > 0 && best.c > b.c + 0.5) wahl.set(i, [best.aL, best.aH, best.c - b.c]);
      setze(i, ...(wahl.get(i) || [0, 0]));
    };
    if (!P.ignoreRatio) src.forEach((_, i) => { if (X[i]) suche(i, () => one(i), b => b.ov + 1); });
    else {
      // Lieferdörfer Schritt für Schritt (poolWahl), dann die Prägedörfer mit der ganzen Rechnung
      const kand = src.map((_, i) => i).filter(i => X[i] && !isSite.has(i) && grenzen(i).nE >= 1);
      const punkte = i => {
        const {nE, nL, nH} = grenzen(i), mL = Math.min(nL, nE), mH = Math.min(nH, nE);
        const gL = Math.max(1, Math.ceil(mL / 10)), gH = Math.max(1, Math.ceil(mH / 10)), pts = [];
        for (let a = 0; a * gL <= mL; a++) for (let b = 0; b * gH <= mH; b++) {
          const aL = a * gL, aH = b * gH;
          if (aL + aH <= nE) pts.push({a, b, aL, aH, lehm: aL * pro, holz: aH * pro});
        }
        return pts;
      };
      const pw = poolWahl(src, P, sites, cnt, kand, punkte, (i, p) => setze(i, p.aL, p.aH), all);
      pw.forEach((w, i) => wahl.set(i, [w.p.aL, w.p.aH, w.plus]));
      for (const j of sites) if (X[j]) suche(j, all, b => b.ov);
    }
    const after = lockstep(src, P, sites, cnt, false);
    const dorf = [];
    wahl.forEach(([aL, aH, plus], i) => dorf.push({i, aL, aH, eisen: (aL + aH) * unit, lehm: aL * pro, holz: aH * pro, plus,
      site: isSite.has(i), jetzt: X[i].slice(), nach: nach(i, aL, aH)}));
    dorf.sort((a, b) => a.i - b.i);
    const summe = f => [0, 1, 2].map(r => src.reduce((a, _, i) => a + (X[i] ? f(i)[r] : 0), 0));
    const mit = X.filter(Boolean).length, zuWenig = src.filter((_, i) => X[i] && grenzen(i).nE < 1).length;
    return {einheit: unit, pro, dorf, coins0: base.coins, coins1: after.coins, ov0: base.ov, ov1: after.ov,
            jetzt: summe(i => X[i]), nach: summe(i => wahl.has(i) ? nach(i, wahl.get(i)[0], wahl.get(i)[1]) : X[i]),
            mitLager: mit, ohneLager: src.length - mit, zuWenig, ohneNutzen: mit - zuWenig - dorf.length};
  } finally {
    src.forEach(s => { s.vorab = null; });
  }
}

/* ---------- Handelsrouten im Account-Manager (10.18, Wunsch Dennis 09.11.2026; 1c, 2a, 3a) ----------
   Statt „Rohstoffe anfordern“ verschickt jedes Lieferdorf einer Gruppe in festem Abstand eine feste Menge an das
   Prägedorf, die ganzen 48 h (1c). Annahmen zur Spielmechanik (laut Dennis, Mechanik noch nicht belegt): eine
   Route mit einer Gruppe als Start lässt jedes Dorf der Gruppe schicken; Wiederholung in festem Abstand ab dem
   Start. Belegt (Hilfe-Wiki Markt-Manager): geschickt wird nur, wenn genug Rohstoffe und Händler da sind, sonst
   fällt die Lieferung aus. Pakete werden weiter von Hand nach dem Zeitplan eingelöst.
   routeRun: ein Lieferdorf mit Menge a = [Holz, Lehm, Eisen] alle dt Stunden, erste Lieferung beim Start. */
function routeRun(s, tau, P, cnt, a, dt, sink) {
  const T = P.interval, C = P.carry, cap = s.cap, M = s.merchants, K = cnt.length;
  const add1 = P.pkgSize / 100 * cap, S0 = startBestand(s, P);
  const pr = [s.prod.wood, s.prod.stone, s.prod.iron], vb = s.vorab, boni = P.boni && P.boni.length > 0;
  const x = [0, 1, 2].map(r => vb ? Math.min(cap, S0[r] + vb[r]) : S0[r]);
  const need = Math.ceil((a[0] + a[1] + a[2]) / C - 1e-7);
  const qT = [], qN = [];
  let qh = 0, busy = 0, overflow = 0, pkgRes = 0, sent = 0, skipped = 0, tLast = 0, k = 0, j = 0;
  for (;;) {
    const tk = k < K ? k * T : Infinity, tj = j * dt, tr = tj + tau <= P.window + EPS ? tj : Infinity;
    const t = Math.min(tk, tr);
    if (t === Infinity) break;
    const d = t - tLast;
    if (d > 0) {
      if (boni) for (let r = 0; r < 3; r++) x[r] = Math.min(cap, x[r] + prodMenge(s, r, tLast, t, P));
      else for (let r = 0; r < 3; r++) x[r] = Math.min(cap, x[r] + pr[r] * d);
      tLast = t;
    }
    if (tk <= tr) {                                                         // Pakete vor der Lieferung
      const n = cnt[k];
      if (n) {
        const add = n * add1;
        pkgRes += 3 * add;
        for (let r = 0; r < 3; r++) { x[r] += add; if (x[r] > cap) { overflow += x[r] - cap; x[r] = cap; } }
      }
      k++;
    } else {
      while (qh < qT.length && qT[qh] <= t + EPS) { busy -= qN[qh]; qh++; }
      if (M - busy >= need && x[0] >= a[0] - 1e-6 && x[1] >= a[1] - 1e-6 && x[2] >= a[2] - 1e-6) {
        for (let r = 0; r < 3; r++) x[r] -= a[r];
        busy += need; qT.push(t + 2 * tau); qN.push(need); sent++;
        if (sink) sink(t + tau, a[0], a[1], a[2]);
      } else skipped++;
      j++;
    }
  }
  return {overflow, pkgRes, sent, skipped};
}
// Menge je Lieferung für n Händler: volle Händlerlast im Prägeverhältnis, auf 100 abgerundet
function routeMenge(n, P) {
  const tot = n * P.carry, c = COIN(P), u = P.unitRes;
  return c.map(x => Math.floor(tot * x / u / 100) * 100);
}
// Abstände in Stunden (Hinweis Dennis 09.11.2026 16:42 und 17:01: Eintrag im Account-Manager in Stunden mit Komma;
// 11.11.2026 19:13: beliebige Abstände bis hinunter zu 1 Minute). Die automatische Wahl prüft diese Minutenwerte;
// einen festen Abstand wählt die Seite über routenPlan(…, [dt]).
const ROUTE_MIN = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 45, 60, 90, 120, 180, 240, 360];
const ROUTE_DT = ROUTE_MIN.map(m => m / 60);
const ROUTE_N = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200, 235];
/* Beste Routen für 1 bis rMax Routen. Je Lieferdorf, Abstand und Händlerzahl die Münzen aus den Lieferungen
   (Dörfer rechnen im Prägeverhältnis unabhängig voneinander); eine Route ist (Prägedorf, Abstand, Händlerzahl),
   jedes Dorf kommt in die Route seines Prägedorfs, die ihm am meisten bringt. Auswahl je Routenzahl gierig, dann
   Tausch einzelner Routen, solange es besser wird.
   Höchstens 250 Handelsrouten im Account-Manager (Hinweis Dennis 17.11.2026 14:27, gezählt je Dorf, bestätigt 14:36),
   also höchstens 250 Lieferdörfer mit Route (P.routenDoerfer, sonst ROUTEN_DOERFER). Bis dahin wie bisher (1c: Routen ersetzen das Anfordern).
   Gibt es mehr Lieferdörfer, werden die übrigen weiter angefordert (im Takt der Klicks), und eine Route bekommen
   die Dörfer, denen sie gegenüber dem Anfordern am meisten bringt: Wert = Anfordern aller Lieferdörfer plus die
   größten positiven Gewinne (Route minus Anfordern) von höchstens 250 Dörfern.
   Auffüllen (Wunsch Dennis 02.12.2026 13:53): Mit Grenze bekommen so viele Dörfer eine Route, wie gehen (250), nicht nur
   die mit Gewinn; Routen laufen von selbst, angefordert werden nur die übrigen. Genommen werden die Dörfer, für die eine
   der Routen etwas bringt, nach Gewinn gegenüber dem Anfordern (der kann negativ sein). Wert = Anfordern aller
   Lieferdörfer plus die Gewinne dieser Dörfer. Je Routenzahl wird die beste Route dazugenommen, auch wenn der Wert sinkt,
   solange dadurch mehr Dörfer eine Route bekommen. P.routenAuffuellen = false: wie zuvor nur Dörfer mit Gewinn. */
const ROUTEN_DOERFER = 250;
function routenPlan(src, P, sites, cnt, rMax, nurDt) {
  P = mitFlaggen(src, P, sites);
  const base = lockstep(src, P, sites, cnt, false), {site, tau} = src._ls;
  const cands = [];
  for (const j of sites) for (const dt of (nurDt || ROUTE_DT)) for (const n of ROUTE_N) cands.push({site: j, dt, n, a: routeMenge(n, P)});
  const lief = src.map((_, i) => i).filter(i => site[i] !== i);
  const val = new Map(), ovv = new Map(), info = new Map(), gesch = new Map();
  let ov0 = 0, pkSum = 0, eigen = 0;
  for (const j of sites) { const r = siteRun(src[j], siteP(P, j), cnt, null); eigen += r.coins; pkSum += r.pkgRes; }
  const leer = new Map(), L = P.routenDoerfer || ROUTEN_DOERFER, grenze = lief.length > L, auff = grenze && P.routenAuffuellen !== false;
  // grenze: mehr Lieferdörfer als Routen möglich, die übrigen werden angefordert (Münzen und Überlauf beim Anfordern)
  const klick = new Float64Array(src.length), klickOv = new Float64Array(src.length);
  for (const i of lief) {
    const r0 = villageRun(src[i], tau[i], P, cnt, 0, null, false);              // ohne Route: nur Pakete, kein Versand
    leer.set(i, r0.overflow); ov0 += r0.overflow; pkSum += r0.pkgRes;
    const Pz = siteP(P, site[i]);                                              // Flagge des Prägedorfs
    if (grenze) {
      let m = 0;
      const rk = villageRun(src[i], tau[i], P, cnt, src[i].merchants, (ta, a0, a1, a2) => {
        m += Math.min(a0 / P.coin.wood, a1 / P.coin.stone, a2 / P.coin.iron) / (1 - reduction(ta, Pz));
      }, true);
      klick[i] = m + (rk.lokal || 0); klickOv[i] = rk.overflow;
    }
    const v = new Float64Array(cands.length), o = new Float64Array(cands.length), sk = new Int32Array(cands.length), sn = new Int32Array(cands.length);
    cands.forEach((c, ci) => {
      if (c.site !== site[i] || c.n > src[i].merchants) { v[ci] = -1; return; }
      let coins = 0;
      const r = routeRun(src[i], tau[i], P, cnt, c.a, c.dt, (ta, a0, a1, a2) => {
        if (ta <= P.window + EPS) coins += Math.min(a0 / P.coin.wood, a1 / P.coin.stone, a2 / P.coin.iron) / (1 - reduction(ta, Pz));
      });
      v[ci] = coins; o[ci] = r.overflow; sk[ci] = r.skipped; sn[ci] = r.sent;
    });
    val.set(i, v); ovv.set(i, o); info.set(i, sk); gesch.set(i, sn);
  }
  let klickSumme = 0;
  if (grenze) for (const i of lief) klickSumme += klick[i];
  const gew = new Float64Array(lief.length);
  // Gewinn je Dorf gegenüber dem Anfordern; mit Grenze zählen nur die L größten positiven
  const besteRoute = (i, sel) => { const v = val.get(i); let b = 0, bq = -1; sel.forEach((ci, q) => { if (v[ci] > b) { b = v[ci]; bq = q; } }); return [b, bq]; };
  const wert = sel => {
    if (!grenze) { let s = 0; for (const i of lief) { const v = val.get(i); let b = 0; for (const ci of sel) if (v[ci] > b) b = v[ci]; s += b; } return s; }
    // auff: jedes Dorf, dem eine der Routen etwas bringt, kommt in Frage (Gewinn auch negativ), sonst -Infinity
    lief.forEach((i, q) => { const v = val.get(i); let b = 0; for (const ci of sel) if (v[ci] > b) b = v[ci];
      gew[q] = auff ? (b > 0 ? b - klick[i] : -Infinity) : Math.max(0, b - klick[i]); });
    const g = gew.slice().sort();
    let s = klickSumme;
    for (let q = g.length - 1; q >= Math.max(0, g.length - L) && (auff ? g[q] > -Infinity : g[q] > 0); q--) s += g[q];
    return s;
  };
  // mit Grenze: die L Dörfer mit dem größten Gewinn
  const mitRoute = sel => {
    if (!grenze) return null;
    return new Set(lief.map(i => { const b = besteRoute(i, sel)[0]; return [i, b - klick[i], b]; })
      .filter(([, g, b]) => auff ? b > 0 : g > 0).sort((a, b) => b[1] - a[1]).slice(0, L).map(([i]) => i));
  };
  // auff: Zahl der Dörfer mit Route
  const anzahl = sel => { let n = 0; for (const i of lief) if (besteRoute(i, sel)[0] > 0) n++; return Math.min(n, L); };
  const out = [];
  let sel = [];
  for (let R = 1; R <= rMax; R++) {
    // gierig eine Route dazu; auff: die beste, auch wenn der Wert sinkt, solange mehr Dörfer eine Route bekommen
    const w0 = wert(sel), n0 = auff ? anzahl(sel) : 0;
    let best = -1, bw = auff ? -Infinity : w0;
    cands.forEach((_, ci) => { if (sel.includes(ci)) return; const w = wert(sel.concat([ci])); if (w > bw + 1e-9) { bw = w; best = ci; } });
    if (best < 0) break;
    if (auff && bw <= w0 + 1e-9 && anzahl(sel.concat([best])) <= n0) break;
    sel = sel.concat([best]);
    // Tausch: jede Route gegen jede andere probieren
    for (let pass = 0; pass < 3; pass++) {
      let besser = false;
      for (let q = 0; q < sel.length; q++) cands.forEach((_, ci) => {
        if (sel.includes(ci)) return;
        const t = sel.slice(); t[q] = ci;
        const w = wert(t);
        // auff: ein Tausch darf nicht weniger Dörfer mit Route lassen
        if (w > bw + 1e-6 && (!auff || anzahl(t) >= anzahl(sel))) { bw = w; sel = t; besser = true; }
      });
      if (!besser) break;
    }
    // Ergebnis für R Routen: Dörfer den Routen zuordnen
    // sent: Lieferungen, die in der Rechnung tatsächlich abgehen (alle Dörfer der Route zusammen; 4a, Dennis 12.11.2026)
    const routes = sel.map(ci => ({...cands[ci], dorf: [], coins: 0, skipped: 0, sends: 0, sent: 0}));
    const mit = mitRoute(sel);
    let ov = 0;
    for (const i of lief) {
      const [b, bq] = besteRoute(i, sel);
      if (mit && !mit.has(i)) { ov += klickOv[i]; continue; }                // mit Grenze: wird angefordert
      if (bq < 0) { ov += leer.get(i); continue; }
      const ci = sel[bq];
      routes[bq].dorf.push(i); routes[bq].coins += b; routes[bq].skipped += info.get(i)[ci]; routes[bq].sent += gesch.get(i)[ci]; ov += ovv.get(i)[ci];
    }
    routes.forEach(r => { r.sends = Math.max(0, Math.floor((P.window - 1e-9) / r.dt) + 1); });
    routes.sort((x, y) => y.coins - x.coins);
    const ohne = lief.filter(i => !routes.some(r => r.dorf.includes(i)));
    // mit Grenze werden die Dörfer ohne Route angefordert: je Prägedorf eine Gruppe (Wunsch Dennis 02.12.2026 13:53)
    const anfordern = grenze ? sites.map(j => { const dorf = ohne.filter(i => site[i] === j); return {site: j, dorf, coins: dorf.reduce((a, i) => a + klick[i], 0)}; })
      .filter(x => x.dorf.length) : [];
    out.push({R, coins: eigen + bw, ov: pkSum > 0 ? ov / pkSum : 0, routes: routes.filter(r => r.dorf.length), ohne, anfordern,
              mitRoute: lief.length - ohne.length});
  }
  // grenze: Zahl der Lieferdörfer über der Grenze, ohne Route werden sie angefordert
  return {base: base.coins, baseOv: base.ov, eigen, plans: out, grenze: grenze ? L : 0, lieferdoerfer: lief.length, auffuellen: auff};
}

/* ---------- Handelsrouten und Anfordern zusammen (Wunsch Dennis 17.11.2026) ----------
   Im Vergleich „Wie viele Flaggendoppler“ wahlweise mit den Handelsrouten, wie sie oben eingestellt sind: jedes Dorf
   einer Route schickt alle dt Stunden die feste Menge a (nur wenn genug Rohstoffe und Händler da sind, sonst fällt die
   Lieferung aus), dazu wird weiter alle klickT Stunden angefordert (Infinity: gar nicht). Bei gleicher Zeit zuerst
   Pakete einlösen, dann die Route, dann der Klick mit dem, was übrig ist. Produktion läuft stetig. Prägen im
   Lieferdorf (P.mintLocal) ist hier nicht eingerechnet.
   route: {a: [Holz, Lehm, Eisen], dt} oder null. acc wie in villageRun (ov, arr); zusätzlich zählt das Ergebnis,
   wie viel über die Route und wie viel über Klicks verschickt wurde (Rohstoffe). */
function routeKlickRun(s, tau, P, cnt, route, klickT, sink, acc) {
  const T = P.interval, C = P.carry, cw = P.coin.wood, cs = P.coin.stone, ci = P.coin.iron, K = cnt.length;
  const add1 = P.pkgSize / 100 * s.cap, cap = P.ohneSpeicher ? Infinity : s.cap, S0 = startBestand(s, P), M = s.merchants;
  const pr = [s.prod.wood, s.prod.stone, s.prod.iron], vb = s.vorab, boni = P.boni && P.boni.length > 0;
  const x = [0, 1, 2].map(r => vb ? Math.min(cap, S0[r] + vb[r]) : S0[r]);
  const a = route ? route.a : null, dt = route ? route.dt : Infinity, need = a ? Math.ceil((a[0] + a[1] + a[2]) / C - 1e-7) : 0;
  const tKlickEnde = lastClick(P) * T + EPS;
  const qT = [], qN = [];
  let qh = 0, busy = 0, overflow = 0, pkgRes = 0, viaRoute = 0, viaKlick = 0, skipped = 0, tLast = 0, k = 0, j = 0, m = 0;
  const raus = (t, a0, a1, a2) => {
    if (sink && t + tau <= P.window + EPS) sink(t + tau, a0, a1, a2);
    if (acc && t + tau <= P.deadline + EPS) { acc.arr[0] += a0; acc.arr[1] += a1; acc.arr[2] += a2; }
    if (acc && acc.arrW && t + tau <= P.window + EPS) { acc.arrW[0] += a0; acc.arrW[1] += a1; acc.arrW[2] += a2; }
  };
  for (;;) {
    const tk = k < K ? k * T : Infinity;
    const tr = a && j * dt + tau <= P.window + EPS ? j * dt : Infinity;
    const tc = isFinite(klickT) && m * klickT <= tKlickEnde ? m * klickT : Infinity;
    const t = Math.min(tk, tr, tc);
    if (t === Infinity) break;
    const d = t - tLast;
    if (d > 0) {
      if (boni) for (let r = 0; r < 3; r++) x[r] = Math.min(cap, x[r] + prodMenge(s, r, tLast, t, P));
      else for (let r = 0; r < 3; r++) x[r] = Math.min(cap, x[r] + pr[r] * d);
      tLast = t;
    }
    if (tk <= t + EPS && tk === t) {                                           // Pakete zuerst
      const n = cnt[k];
      if (n) {
        const add = n * add1;
        pkgRes += 3 * add;
        for (let r = 0; r < 3; r++) { x[r] += add; if (x[r] > cap) { overflow += x[r] - cap; if (acc) acc.ov[r] += x[r] - cap; x[r] = cap; } }
      }
      k++;
      continue;
    }
    while (qh < qT.length && qT[qh] <= t + EPS) { busy -= qN[qh]; qh++; }
    if (tr === t) {                                                            // Route vor dem Klick
      if (M - busy >= need && x[0] >= a[0] - 1e-6 && x[1] >= a[1] - 1e-6 && x[2] >= a[2] - 1e-6) {
        for (let r = 0; r < 3; r++) x[r] -= a[r];
        busy += need; qT.push(t + 2 * tau); qN.push(need); viaRoute += a[0] + a[1] + a[2];
        raus(t, a[0], a[1], a[2]);
      } else skipped++;
      j++;
      continue;
    }
    m++;                                                                       // Klick: alles, was die freien Händler tragen
    const free = (M - busy) * C;
    if (free <= EPS) continue;
    let a0, a1, a2;
    if (P.ignoreRatio) {
      const tot = x[0] + x[1] + x[2];
      if (tot <= EPS) continue;
      const q = Math.min(1, free / tot);
      a0 = x[0] * q; a1 = x[1] * q; a2 = x[2] * q;
    } else {
      const u = Math.min(x[0] / cw, x[1] / cs, x[2] / ci, free / P.unitRes);
      if (u <= EPS) continue;
      a0 = u * cw; a1 = u * cs; a2 = u * ci;
    }
    const amt = a0 + a1 + a2;
    if (amt <= EPS) continue;
    const used = Math.ceil(amt / C - 1e-7);
    busy += used; qT.push(t + 2 * tau); qN.push(used);
    x[0] -= a0; x[1] -= a1; x[2] -= a2; viaKlick += amt;
    raus(t, a0, a1, a2);
  }
  return {overflow, pkgRes, viaRoute, viaKlick, skipped};
}

/* Ganzes Konto wie lockstep, je Lieferdorf mit seiner Route (routeOf[i] oder null) und Klicks alle klickT Stunden. */
function lockstepRouten(src, P, sites, cnt, routeOf, klickT, detail) {
  P = mitFlaggen(src, P, sites);
  const n = src.length, K = cnt.length, site = src.map((_, i) => nearestSite(src, i, sites));
  const tau = src.map((s, i) => site[i] === i ? 0 : travelHours(s, src[site[i]], P));
  const m = detail ? mengenNeu() : null;
  let coins = 0, units = 0, ovSum = 0, pkSum = 0, viaRoute = 0, viaKlick = 0;
  const bins = P.ignoreRatio ? new Map(sites.map(j => [j, new Array(K + 1)])) : null;
  let cur = null, Pz = P;                                                    // Pz: P mit der Flagge des Prägedorfs
  const sinkRatio = (ta, a0) => { coins += a0 / P.coin.wood / (1 - reduction(ta, Pz)); units += a0 / P.coin.wood; };
  // Route im Prägeverhältnis: geprägt wird nach dem knappsten Rohstoff (Menge auf 100 abgerundet)
  const sinkRoute = (ta, a0, a1, a2) => { const u = Math.min(a0 / P.coin.wood, a1 / P.coin.stone, a2 / P.coin.iron); coins += u / (1 - reduction(ta, Pz)); units += u; };
  const sinkBin = (ta, a0, a1, a2) => { const k = Math.min(K, Math.floor(ta / P.interval + EPS)); (cur[k] || (cur[k] = [])).push(ta, a0, a1, a2); };
  for (let i = 0; i < n; i++) {
    if (site[i] === i) continue;
    if (bins) cur = bins.get(site[i]);
    Pz = siteP(P, site[i]);
    const acc = m ? {ov: [0, 0, 0], arr: [0, 0, 0], arrW: [0, 0, 0]} : null;
    const r = routeKlickRun(src[i], tau[i], P, cnt, routeOf[i] || null, klickT, bins ? sinkBin : routeOf[i] ? sinkRoute : sinkRatio, acc);
    ovSum += r.overflow; pkSum += r.pkgRes; viaRoute += r.viaRoute; viaKlick += r.viaKlick;
    if (m) mengenDorf(m, P, r.pkgRes / 3, acc.ov, acc.arr, null, acc.arrW);
  }
  for (const j of sites) {
    const acc = m ? {arr: [0, 0, 0], arrW: [0, 0, 0], sov: m.sov} : null;
    const r = siteRun(src[j], siteP(P, j), cnt, bins ? bins.get(j) : null, acc);
    coins += r.coins; units += r.minted; pkSum += r.pkgRes;
    if (m) mengenDorf(m, P, r.pkgRes / 3, [0, 0, 0], acc.arr, null, acc.arrW);
  }
  return {coins, units, ov: pkSum > 0 ? ovSum / pkSum : 0, viaRoute, viaKlick, mengen: m ? mengenFertig(m) : null};
}

/* Einfache Rechnung mit Route (wie simulate): alle Pakete bei 0 h, ohne Speichergrenze; Route alle dt, Klicks alle
   klickT (Infinity: keine), beide laufen nach den 48 h weiter, bis die Pakete weg sind (höchstens horizon). */
function simulateRoute(s, tau, P, horizon, merchants, route, klickT) {
  const cw = P.coin.wood, cs = P.coin.stone, ci = P.coin.iron, C = P.carry;
  const M = merchants != null ? merchants : s.merchants;
  const x = [s.pkg.wood, s.pkg.stone, s.pkg.iron], pr = [s.prod.wood, s.prod.stone, s.prod.iron], boni = P.boni && P.boni.length > 0;
  const avail = () => P.ignoreRatio ? (x[0] + x[1] + x[2]) / P.unitRes : Math.min(x[0] / cw, x[1] / cs, x[2] / ci);
  const pkgUnits = avail();
  const a = route ? route.a : null, dt = route ? route.dt : Infinity, need = a ? Math.ceil((a[0] + a[1] + a[2]) / C - 1e-7) : 0;
  const aU = a ? (P.ignoreRatio ? (a[0] + a[1] + a[2]) / P.unitRes : Math.min(a[0] / cw, a[1] / cs, a[2] / ci)) : 0;
  let shipped = 0, coins = 0, inTime = 0, inWin = 0, doneAt = pkgUnits <= EPS ? 0 : Infinity, tLast = 0, j = 0, m = 0, busy = 0, qh = 0, minted = 0, u1 = 0, u2 = 0;
  const qT = [], qN = [], arrivals = [];
  const tau0 = tau === 0;
  const ab = (t, units) => {
    const ta = t + tau, pkgPart = Math.max(0, Math.min(units, pkgUnits - shipped));
    shipped += units;
    if (pkgPart > 0 && doneAt === Infinity && shipped >= pkgUnits - 1e-7) doneAt = ta;
    if (ta <= P.window + EPS) { coins += units / (1 - reduction(ta, P)); minted += units; if (imErlass(ta, P)) u1 += units; else u2 += units; }
    if (pkgPart > 0 && ta <= P.deadline + EPS) inTime += pkgPart;
    if (pkgPart > 0 && ta <= P.window + EPS) inWin += pkgPart;
    if (pkgPart > 0) arrivals.push([ta, pkgPart]);
  };
  for (let schritte = 0; schritte < 2e6; schritte++) {
    const tr = a && !tau0 ? j * dt : Infinity, tc = isFinite(klickT) || tau0 ? m * (tau0 ? P.interval : klickT) : Infinity;
    const t = Math.min(tr, tc);
    if (t === Infinity || t > horizon + EPS) break;
    if (tLast >= P.window && t > tLast && shipped >= pkgUnits - 1e-7) break;   // Pakete weg, Prägezeit vorbei (wie simulate)
    const d = Math.min(t, P.window) - Math.min(tLast, P.window);
    if (d > 0) {
      if (boni) for (let r = 0; r < 3; r++) x[r] += prodMenge(s, r, Math.min(tLast, P.window), Math.min(t, P.window), P);
      else for (let r = 0; r < 3; r++) x[r] += pr[r] * d;
    }
    tLast = t;
    while (qh < qT.length && qT[qh] <= t + EPS) { busy -= qN[qh]; qh++; }
    if (tr === t) {
      if (M - busy >= need && avail() >= aU - 1e-9 && (P.ignoreRatio || (x[0] >= a[0] - 1e-6 && x[1] >= a[1] - 1e-6 && x[2] >= a[2] - 1e-6))) {
        if (P.ignoreRatio) { const f = aU * P.unitRes / (x[0] + x[1] + x[2]); for (let r = 0; r < 3; r++) x[r] -= x[r] * f; }
        else for (let r = 0; r < 3; r++) x[r] -= a[r];
        busy += need; qT.push(t + 2 * tau); qN.push(need);
        ab(t, aU);
      }
      j++;
      continue;
    }
    m++;
    const freeCap = tau0 ? Infinity : (M - busy) * C;
    const units = Math.min(avail(), freeCap / P.unitRes);
    if (units <= EPS) continue;
    if (!tau0) { const used = Math.ceil(units * P.unitRes / C - 1e-7); busy += used; qT.push(t + 2 * tau); qN.push(used); }
    if (P.ignoreRatio) { const f = units * P.unitRes / (x[0] + x[1] + x[2]); for (let r = 0; r < 3; r++) x[r] -= x[r] * f; }
    else { x[0] -= units * cw; x[1] -= units * cs; x[2] -= units * ci; }
    ab(t, units);
  }
  return {tau, pkgUnits, inTime, inWin, coins, doneAt, arrivals, minted, u1, u2, shipped};
}

/* Vergleich mit Handelsrouten für eine Aufstellung (17.11.2026). Routen wie im Abschnitt „Handelsrouten“: routenPlan
   mit dem Zeitplan der Aufstellung, rMax Routen, nurDt fester Abstand oder null. Ergebnis: Routen, Münzen nach und ohne
   Überlauf, Überlauf, Mengen und Anteil über Routen (Gleichschritt mit Klick alle P.interval), die einfache Rechnung
   mit Routen (Münzen, Ankunft, Engpass je Dorf) und die nötige Klickfrequenz zusätzlich zu den Routen
   (stufen: Anteil rechtzeitig je Klickabstand der Leiter, Infinity = ohne Anfordern). */
function vergleichRouten(src, P, sites, pos, rMax, nurDt, leiter) {
  P = mitFlaggen(src, P, sites);
  const cnt = toCnt(pos || [], lastClick(P));
  const rp = routenPlan(src, P, sites, cnt, rMax, nurDt);
  delete src._ls;
  const pl = rp.plans.length ? rp.plans[Math.min(rMax, rp.plans.length) - 1] : null;
  const routeOf = new Array(src.length).fill(null);
  if (pl) pl.routes.forEach(r => r.dorf.forEach(i => { routeOf[i] = {a: r.a, dt: r.dt}; }));
  const g = lockstepRouten(src, P, sites, cnt, routeOf, P.interval, true);
  const ohne = lockstepRouten(src, Object.assign({}, P, {ohneSpeicher: true}), sites, cnt, routeOf, P.interval, false);
  const site = src.map((_, i) => nearestSite(src, i, sites));
  const tauOf = i => site[i] === i ? 0 : travelHours(src[i], src[site[i]], P);
  // einfache Rechnung mit Routen und Klick alle P.interval: Münzen, Ankunft, Engpass (wie details)
  const rows = [], curve = [];
  let doneAt = 0, einfach = 0, pkg = 0, inTime = 0, inWin = 0;
  src.forEach((s, i) => {
    const tau = tauOf(i), r = simulateRoute(s, tau, siteP(P, site[i]), LONG_HORIZON, null, routeOf[i], P.interval);
    let status = "ok";
    if (r.inTime < r.pkgUnits - 1e-7) {
      status = "weit";
      for (let L = s.b.market + 1; L <= 25; L++) {
        const q = simulateRoute(s, tau, P, P.window, Math.round(merchantsAt(L) * (s.mFaktor || 1)), routeOf[i], P.interval);
        if (q.inTime >= q.pkgUnits - 1e-7) { status = "markt"; break; }
      }
    }
    r.arrivals.forEach(([t, part]) => curve.push([t, part]));
    if (r.doneAt > doneAt) doneAt = r.doneAt;
    einfach += r.coins; pkg += r.pkgUnits; inTime += r.inTime; inWin += r.inWin;
    rows.push({i, status});
  });
  curve.sort((x, y) => x[0] - y[0]);
  // Leiter: Anteil rechtzeitig mit Routen je Klickabstand (Minuten), dazu ganz ohne Anfordern
  const stufen = (leiter || []).concat([Infinity]).map(min => {
    let pk = 0, it = 0;
    src.forEach((s, i) => { const r = simulateRoute(s, tauOf(i), P, P.window, null, routeOf[i], min === Infinity ? Infinity : min / 60); pk += r.pkgUnits; it += r.inTime; });
    return {min, share: pk > EPS ? it / pk : 1};
  });
  return {routen: pl ? {R: pl.R, routes: pl.routes.map(r => ({site: r.site, dt: r.dt, n: r.n, a: r.a, dorf: r.dorf.length}))} : null,
          nach: g.coins, ohne: ohne.coins, ov: g.ov, mengen: g.mengen, viaRoute: g.viaRoute, viaKlick: g.viaKlick,
          einfach, einfachShare: pkg > EPS ? inTime / pkg : 1, mengenEinfach: mengenEinfach(src, {pkg, inTime, inWin}, P),
          d: {rows, curve, doneAt}, stufen};
}
/* Nötiger Klickabstand zusätzlich zu den Routen: größter Abstand (auch „gar nicht“), bei dem alles rechtzeitig ankommt;
   sonst der größte mit 98 % des Bestwerts. */
function noetigMitRouten(stufen) {
  if (!stufen || !stufen.length) return null;
  const full = stufen.filter(x => x.share >= 1 - 1e-6);
  if (full.length) return {kind: "voll", min: Math.max(...full.map(x => x.min))};
  const top = Math.max(...stufen.map(x => x.share));
  return {kind: "plateau", min: Math.max(...stufen.filter(x => x.share >= 0.98 * top).map(x => x.min)), top};
}

/* ---------- Nächstes Prägedorf adeln (10.17, Wunsch Dennis 09.11.2026; 1: auch eigener Stamm, 2a, Top 10) ----------
   Kandidaten aus den Weltdaten der Seite (villages.json) im Rechteck um die eigenen Dörfer plus opt.rand Felder:
   Barbarendörfer, Dörfer anderer Spieler, Dörfer des eigenen Stammes (die man sich schenken lassen kann) und eigene
   Dörfer ohne Adelshof, je nach opt. Ein fremdes Dorf zählt nur als Empfänger: Adelshof gebaut, keine eigenen Pakete,
   keine Produktion (vorsichtig). Je Zahl Flaggendoppler k: bei k = 1 ist der Kandidat das Prägedorf, sonst ersetzt
   er eines der k eigenen Prägedörfer der besten eigenen Aufstellung. Vorfilter mit dem Zeitplan der eigenen
   Aufstellung, danach für die besten opt.genau Kandidaten der Zeitplan neu angepasst.
   Schneller seit 17.11.2026 (Dennis 02:45: Suche dauerte Minuten): Die Zeit steckte nicht im Vorfilter (alle
   Kandidaten, wenige Sekunden), sondern in der ganzen Paketkurve je genau gerechnetem Kandidaten (6 bis 15 s) und in
   der Gesamtrechnung vorab. Jetzt: Zeitplan der eigenen Aufstellung als warmer Start, nur verschoben (bei fester
   Paketzahl dieselben Münzen wie die ganze Kurve, gemessen an Dennis' 109 Dörfern), bei automatischer Paketzahl
   von der eigenen Zahl aus Paket für Paket hoch oder runter; die Seite gibt ihre Rechnung als opt.basis mit.
   Die eigene Aufstellung wird genauso nachgerechnet, damit „mehr als jetzt“ fair vergleicht.
   welt: {rows: [[x*1000+y, Spielerzeile, Punkte, Bonus, Name]], players: [[id, Name, Stamm-ID]], tags: {Stamm-ID: Kürzel}}
   opt.basis (optional): {pos, eigen: [{k, n, pos, sites: [[x, y], …], vgl}]} aus der Rechnung der Seite; vgl = Münzen der
   Spalte im Vergleich. opt.nurK: nur diese Zahlen Flaggendoppler (für mehrere Worker). */
function anpassenWarm(src, P, sites, pos0, auto) {
  const Kc = lastClick(P), maxPer = maxPerClick(P), evalFn = c => lockstep(src, P, sites, c);
  const fix = pos => improveSchedule(pos, evalFn, Kc, maxPer, 8, P, false);
  let cur = fix(pos0);
  if (auto) {
    // wie „optimal“ in packageCurve: ein weiteres Paket zählt, solange es zulässig bleibt und mindestens
    // optThreshold % des Höchstwerts eines Pakets bringt; von der eigenen Paketzahl aus hoch, sonst runter
    const value = packageValue(src, P), thr = P.optThreshold / 100 - 1e-9, limit = Math.min(N_MAX, maxPer * (Kc + 1));
    const gain = (a, b) => (a.coins - b.coins) / value;
    const plusEins = pos => {
      const c = toCnt(pos, Kc);
      let w = null;
      for (let k = 0; k <= Kc; k++) {
        if (c[k] >= maxPer) continue;
        c[k]++; const v = evalFn(c); c[k]--;
        if (!w || besser(v, w, P, 0)) w = {pos: pos.concat([k]), coins: v.coins, ov: v.ov};
      }
      return w;
    };
    const minusEins = pos => {
      let w = null;
      new Set(pos).forEach(k => {
        const q = pos.slice(); q.splice(q.indexOf(k), 1);
        const v = evalFn(toCnt(q, Kc));
        if (!w || besser(v, w, P, 0)) w = {pos: q, coins: v.coins, ov: v.ov};
      });
      return w;
    };
    // liegt das Optimum weiter weg als zwei Pakete, ist die ganze Kurve schneller und genauer
    let hoch = false, schritte = 0, weit = false;
    while (cur.pos.length < limit) {
      const w = plusEins(cur.pos);
      if (!w) break;
      const up = fix(w.pos);
      if (!zulaessig(up, P) || gain(up, cur) < thr) break;
      cur = up; hoch = true;
      if (++schritte > 2) { weit = true; break; }
    }
    while (!hoch && cur.pos.length > 0) {
      const down = fix(minusEins(cur.pos).pos);
      if (zulaessig(cur, P) && gain(cur, down) >= thr) break;
      cur = down;
      if (++schritte > 2) { weit = true; break; }
    }
    if (weit) {
      const cv = packageCurve(src, P, sites, false), z = cv.curve[Math.min(cv.optimal || 0, cv.curve.length - 1)];
      if (besser(z, cur, P, 0) || z.pos.length !== cur.pos.length) cur = {pos: z.pos, coins: z.coins, ov: z.ov};
    }
  }
  const pos = cur.pos.slice().sort((a, b) => a - b);
  return {n: pos.length, pos, coins: cur.coins, ov: cur.ov, ok: zulaessig(cur, P), ohne: ohneUeberlauf(src, P, sites, toCnt(pos, Kc))};
}
function fremdeSuche(villages, P0, passive, welt, opt) {
  opt = Object.assign({rand: 8, barbaren: true, spieler: true, stamm: true, eigene: true, maxPts: 0, genau: 12, genauEigen: 3, top: 10}, opt || {});
  const melde = typeof opt.fortschritt === "function" ? opt.fortschritt : () => {};
  // „Rohstoffprozentpunkte vorgeben“ (17.11.2026): dieselbe Paketzahl wie oben (Prozentpunkte ÷ Paketgröße) und damit
  // dieselben eigenen Prägedörfer wie im Vergleich; bis dahin optimierte die Suche die Paketzahl selbst
  if (P0.mode === "pct" && !P0.pkgCount) P0 = Object.assign({}, P0, {pkgCount: Math.max(1, Math.round(P0.pkgPct / P0.pkgSize + 1e-9))});
  if (P0.fest) P0 = Object.assign({}, P0, {fest: null});                     // gesucht wird ohne festgelegtes Dorf
  const xy = s => s.x * 1000 + s.y;
  // eigene Aufstellungen je Zahl Flaggendoppler wie im Vergleich: aus der Rechnung der Seite, sonst selbst gerechnet
  let P = P0, src = prepare(villages, P0), idx = new Map(src.map((s, i) => [xy(s), i])), eigen0 = null;
  const B = opt.basis;
  if (B && Array.isArray(B.eigen) && B.eigen.length && B.eigen.every(e => e.sites.every(([x, y]) => idx.has(x * 1000 + y))))
    eigen0 = B.eigen.map(e => ({k: e.k, n: e.n, pos: e.pos, vgl: e.vgl, sites: e.sites.map(([x, y]) => idx.get(x * 1000 + y))}));
  else {
    const R = planPackages(villages, P0, passive), pk = R.pkg;
    P = R.P; src = R.src; idx = new Map(src.map((s, i) => [xy(s), i]));
    eigen0 = (pk.perK ? pk.perK.map(o => ({k: o.k, n: o.n, pos: o.pos, vgl: o.coins, sites: o.sites.map(s => idx.get(xy(s)))}))
                      : R.configs.map((c, q) => ({k: q + 1, n: pk.chosen, pos: pk.pos, vgl: pk.configCoins[q], sites: c.sites})))
      .slice(0, R.configs.length);
    delete src._ls;
  }
  if (opt.nurK) eigen0 = eigen0.filter(e => opt.nurK.includes(e.k));
  const auto = !P.pkgCount;
  // eigener Spieler: häufigster Besitzer der eigenen Dörfer; eigener Stamm über players
  const zahl = new Map();
  welt.rows.forEach(r => { if (idx.has(r[0]) && r[1] >= 0) zahl.set(r[1], (zahl.get(r[1]) || 0) + 1); });
  let ich = -1, best = 0;
  zahl.forEach((n, p) => { if (n > best) { best = n; ich = p; } });
  if (best < src.length / 2) ich = -1;                                       // nur, wenn die Mehrheit der Dörfer passt (z. B. nicht beim Beispiel)
  const stamm = ich >= 0 ? welt.players[ich][2] || 0 : 0;
  const xs = src.map(s => s.x), ys = src.map(s => s.y), d = opt.rand;
  const x0 = Math.min(...xs) - d, x1 = Math.max(...xs) + d, y0 = Math.min(...ys) - d, y1 = Math.max(...ys) + d;
  const kand = [];
  welt.rows.forEach(r => {
    const x = Math.floor(r[0] / 1000), y = r[0] % 1000;
    if (x < x0 || x > x1 || y < y0 || y > y1) return;
    let typ;
    if (idx.has(r[0])) { if (!opt.eigene || src[idx.get(r[0])].snob) return; typ = "eigen"; }
    else if (r[1] < 0) { if (!opt.barbaren) return; typ = "barbar"; }
    else if (stamm && welt.players[r[1]][2] === stamm) { if (!opt.stamm || r[1] === ich) return; typ = "stamm"; }
    else { if (!opt.spieler) return; typ = "spieler"; }
    if (opt.maxPts > 0 && typ !== "eigen" && r[2] > opt.maxPts) return;
    const pl = r[1] >= 0 ? welt.players[r[1]] : null;
    kand.push({x, y, name: r[4], pts: r[2], typ, wer: typ === "eigen" ? "" : pl ? pl[1] : "", tag: pl ? (welt.tags[pl[2]] || "") : ""});
  });
  const pseudo = c => ({i: src.length, name: c.name, x: c.x, y: c.y, b: {}, cap: P.ignoreRatio ? storageCap(30) : 0, merchants: 0, snob: true,
                        leer: true, pkg: {wood: 0, stone: 0, iron: 0}, prod: {wood: 0, stone: 0, iron: 0}});
  const Kc = lastClick(P);
  const schritte = eigen0.length * (2 + opt.genau + opt.genauEigen);
  let fertig = 0;
  const proK = eigen0.map(e => {
    // eigene Aufstellung genauso nachgerechnet wie die Kandidaten
    const eg = anpassenWarm(src, P, e.sites, e.pos, auto);
    delete src._ls;
    melde(++fertig, schritte);
    const cnt = toCnt(e.pos, Kc);
    const alle = kand.map(c => {
      const s2 = src.concat([pseudo(c)]), j = src.length;
      let bc = -1, bst = null;
      (e.k === 1 ? [[j]] : e.sites.map((_, a) => { const st = e.sites.slice(); st[a] = j; return st; })).forEach(st => {
        const v = lockstep(s2, P, st, cnt, false).coins;
        if (v > bc) { bc = v; bst = st; }
      });
      return {c, st: bst, v: bc};
    }).sort((a, b) => b.v - a.v);
    melde(++fertig, schritte);
    // genau nachrechnen: die besten fremden und die besten eigenen Dörfer ohne Adelshof getrennt
    const genau = liste => liste.map(({c, st}) => {
      const s2 = src.concat([pseudo(c)]), z = anpassenWarm(s2, P, st, e.pos, auto);
      melde(++fertig, schritte);
      const bleibt = st.filter(i => i < src.length).map(i => src[i].name), bleibtXY = st.filter(i => i < src.length).map(i => [src[i].x, src[i].y]);
      const ersetzt = e.k === 1 ? [] : e.sites.filter(i => !st.includes(i)).map(i => src[i].name);
      return Object.assign({}, c, {coins: z.coins, ohne: z.ohne, n: z.n, ov: z.ov, ok: z.ok, bleibt, bleibtXY, ersetzt});
    }).sort((a, b) => b.coins - a.coins || a.pts - b.pts);
    const top = genau(alle.filter(x => x.c.typ !== "eigen").slice(0, opt.genau)).slice(0, opt.top);
    const eigeneTop = genau(alle.filter(x => x.c.typ === "eigen").slice(0, opt.genauEigen));
    return {k: e.k, eigen: {coins: eg.coins, ohne: eg.ohne, ov: eg.ov, n: eg.n, vgl: e.vgl, sites: e.sites.map(i => src[i].name)}, top, eigeneTop};
  });
  return {kandidaten: kand.length, stamm: stamm ? (welt.tags[stamm] || "") : "", proK, festN: P0.pkgCount || null};
}

/* Markttausch als Obergrenze (10.15, Dennis 2a): Der nicht prägbare Überschuss (mit „Verhältnis ignorieren“
   der Rest im Prägedorf) wird 1:1 gegen den fehlenden Rohstoff getauscht und im Prägedorf zum Flaggenpreis
   am Ende der 48 h geprägt. Nicht eingerechnet, weil unsicher: Händler müssen den Überschuss bringen und jemand
   muss die Angebote annehmen. */
function tauschObergrenze(m, P) {
  const res = [0, 1, 2].map(r => m.S[r] + (P.ignoreRatio ? m.sov[r] : 0));
  const units = (res[0] + res[1] + res[2]) / P.unitRes;
  return {res, units, coins: units / (1 - reduction(P.window, P))};
}

function nearestSite(src, i, sites) {
  let best = sites[0], bd = Infinity;
  for (const c of sites) { const d = dist(src[i], src[c]); if (d < bd - EPS) { bd = d; best = c; } }
  return best;
}

/* Ganzes Konto für einen Zeitplan. Im Prägeverhältnis kommt jede Lieferung im Verhältnis an und wird sofort
   ganz geprägt, die Münzen werden deshalb direkt beim Versand gezählt. Mit ignoreRatio sammelt das Prägedorf
   die Lieferungen und prägt nach dem knappsten Rohstoff. detail: Überlauf je Dorf und je Klick. */
function lockstep(src, P, sites, cnt, detail) {
  P = mitFlaggen(src, P, sites);
  const n = src.length, K = cnt.length;
  const key = sites.join(",");
  if (!src._ls || src._ls.key !== key || src._ls.P !== P) {
    const site = src.map((_, i) => nearestSite(src, i, sites));
    src._ls = {key, P, site, tau: src.map((s, i) => site[i] === i ? 0 : travelHours(s, src[site[i]], P))};
  }
  const {site, tau} = src._ls;
  const out = detail ? {overflow: new Float64Array(n), pkgRes: new Float64Array(n), lokalDorf: new Float64Array(n), ovClick: new Float64Array(K), site} : null;
  const m = detail ? mengenNeu() : null;
  let coins = 0, units = 0, ovSum = 0, pkSum = 0, lokal = 0;
  const bins = P.ignoreRatio ? new Map(sites.map(j => [j, new Array(K + 1)])) : null;
  let cur = null, Pz = P;                                                    // Pz: P mit der Flagge des Prägedorfs
  const sinkRatio = (ta, a0) => { coins += a0 / P.coin.wood / (1 - reduction(ta, Pz)); units += a0 / P.coin.wood; };
  const sinkBin = (ta, a0, a1, a2) => {
    const k = Math.min(K, Math.floor(ta / P.interval + EPS));
    (cur[k] || (cur[k] = [])).push(ta, a0, a1, a2);
  };
  for (let i = 0; i < n; i++) {
    if (site[i] === i) continue;
    if (bins) cur = bins.get(site[i]);
    Pz = siteP(P, site[i]);
    const acc = m ? {ov: [0, 0, 0], arr: [0, 0, 0], arrW: [0, 0, 0], lok: [0, 0, 0]} : null;
    const r = villageRun(src[i], tau[i], P, cnt, src[i].merchants, bins ? sinkBin : sinkRatio, true, out && out.ovClick, acc);
    ovSum += r.overflow; pkSum += r.pkgRes;
    // im Lieferdorf geprägt (10.15): Grundpreis, eine Münze je Einheit
    if (r.lokal > 0) { coins += r.lokal; units += r.lokal; lokal += r.lokal; }
    if (out) { out.overflow[i] = r.overflow; out.pkgRes[i] = r.pkgRes; out.lokalDorf[i] = r.lokal; }
    if (m) mengenDorf(m, P, r.pkgRes / 3, acc.ov, acc.arr, acc.lok, acc.arrW);
  }
  for (const j of sites) {
    const acc = m ? {arr: [0, 0, 0], arrW: [0, 0, 0], sov: m.sov} : null;
    const r = siteRun(src[j], siteP(P, j), cnt, bins ? bins.get(j) : null, acc);
    coins += r.coins; units += r.minted; pkSum += r.pkgRes;
    if (out) out.pkgRes[j] = r.pkgRes;
    if (m) mengenDorf(m, P, r.pkgRes / 3, [0, 0, 0], acc.arr, null, acc.arrW);
  }
  const ov = pkSum > 0 ? ovSum / pkSum : 0;
  if (out) { out.coins = coins; out.units = units; out.lokal = lokal; out.ov = ov; out.mengen = mengenFertig(m); return out; }
  return {coins, ov, units, lokal};
}

/* Münzen ohne Überlauf (Wunsch Dennis 17.11.2026): derselbe Zeitplan, aber ohne Speichergrenze; was sonst überläuft,
   bleibt im Dorf und wird verschickt. Zum Vergleich mit den Münzen nach Überlauf aus lockstep. */
function ohneUeberlauf(src, P, sites, cnt) {
  const r = lockstep(src, Object.assign({}, P, {ohneSpeicher: true}), sites, cnt, false);
  delete src._ls;
  return r.coins;
}

/* Höchstwert eines Pakets: Paketgröße × Summe der Speicher, in Münzen zum Flaggenpreis (Flagge verdoppelt). */
function packageValue(src, P) {
  const capSum = src.reduce((a, s) => a + (s.leer ? 0 : s.cap), 0);
  return P.pkgSize / 100 * capSum / Math.max(...COIN(P)) / (1 - Math.min(0.95, 2 * FLAG_PCT[P.flagLevel] / 100));
}

/* Letzter sinnvoller Einlöseklick: 48 h minus der Zeit, die ein Dorf für ein Paket braucht (Median nach
   Speichergröße über die Herkunftsdörfer: erste Laufzeit plus weitere Fahrten). */
function lastUsefulClick(src, P, sites) {
  const T = P.interval, need = [];
  src.forEach((s, i) => {
    const j = nearestSite(src, i, sites);
    if (j === i) return;
    const tau = travelHours(s, src[j], P), cap = s.merchants * P.carry;
    const vol = P.pkgSize / 100 * s.cap * 3;
    const trips = cap > 0 ? Math.ceil(vol / cap - 1e-9) : 99;
    need.push([tau + (trips - 1) * Math.max(T, 2 * tau), s.cap]);
  });
  if (!need.length) return lastClick(P);
  need.sort((a, b) => a[0] - b[0]);
  const half = need.reduce((a, x) => a + x[1], 0) / 2;
  let acc = 0, h = need[need.length - 1][0];
  for (const [t, w] of need) { acc += w; if (acc >= half) { h = t; break; } }
  return Math.max(0, Math.min(lastClick(P), Math.floor((P.window - h) / T + EPS)));
}

const toCnt = (pos, K) => { const c = new Int8Array(K + 1); pos.forEach(k => c[k]++); return c; };

/* N Pakete gleichmäßig auf die Klicks 0 … L, je Klick höchstens maxPer */
function evenSchedule(N, L, K, maxPer) {
  const c = new Int8Array(K + 1), pos = [];
  for (let j = 0; j < N; j++) {
    let k = N === 1 ? 0 : Math.round(j * L / (N - 1));
    while (k <= K && c[k] >= maxPer) k++;
    if (k > K) { k = 0; while (k <= K && c[k] >= maxPer) k++; }
    if (k > K) break;
    c[k]++; pos.push(k);
  }
  return pos.sort((a, b) => a - b);
}

/* Bewertung eines Zeitplans nach der Überlaufgrenze (10.11), lexikographisch: zulässig (Überlauf höchstens
   P.maxOverflow %) vor unzulässig; unter zulässigen mehr Münzen, unter unzulässigen weniger Überlauf. Mit Grenze
   100 % ist jeder Plan zulässig und es zählen nur die Münzen wie bis v0.5. */
const zulaessig = (r, P) => r.ov * 100 <= P.maxOverflow + 1e-9;
function besser(a, b, P, eps = 1e-6) {
  const za = zulaessig(a, P), zb = zulaessig(b, P);
  if (za !== zb) return za;
  if (za) return a.coins > b.coins + eps;
  return a.ov < b.ov - 1e-9 || (Math.abs(a.ov - b.ov) <= 1e-9 && a.coins > b.coins + eps);
}

/* Einzelne Pakete um 1 bis 3 Klicks verschieben, solange der Plan besser wird. Ist er danach noch unzulässig,
   darf ein Paket an jeden Klick wandern (10.11), danach wieder die kurzen Schritte. */
function improveSchedule(pos, evalFn0, K, maxPer, rounds, P, nurKurz) {
  // auch in der alten Form aufrufbar: evalFn liefert nur Münzen, ohne P keine Grenze
  const evalFn = c => { const v = evalFn0(c); return typeof v === "number" ? {coins: v, ov: 0} : v; };
  P = P || {maxOverflow: 100};
  pos = pos.slice();
  const c = toCnt(pos, K);
  let best = evalFn(c);
  const lauf = (weit, maxRounds) => {
    for (let round = 0; round < maxRounds; round++) {
      let changed = false;
      for (let j = 0; j < pos.length; j++) {
        const ziele = weit ? Array.from({length: K + 1}, (_, k) => k - pos[j]).filter(d => d) : [-1, 1, -2, 2, -3, 3];
        let wahl = null;
        for (const d of ziele) {
          const k = pos[j] + d;
          if (k < 0 || k > K || c[k] >= maxPer) continue;
          c[pos[j]]--; c[k]++;
          const v = evalFn(c);
          c[k]--; c[pos[j]]++;
          if (besser(v, wahl ? wahl.v : best, P)) { wahl = {v, k}; if (!weit) break; }
        }
        if (wahl) { c[pos[j]]--; c[wahl.k]++; pos[j] = wahl.k; best = wahl.v; changed = true; }
      }
      if (!changed) break;
    }
  };
  lauf(false, rounds || 8);
  if (!nurKurz && !zulaessig(best, P)) { lauf(true, 3); lauf(false, rounds || 8); }
  return {pos: pos.sort((a, b) => a - b), coins: best.coins, ov: best.ov};
}

/* Kurve Pakete gegen Münzen.
   Bis „optimal“ und für eine feste Paketzahl je N voll: gleichmäßiger Start und Start aus dem Plan für N − 1 plus
   ein Paket am besten Klick, beide verschoben, der bessere gilt (so bringen mehr Pakete nie weniger Münzen).
   Danach bis „maximal“ nur noch das weitere Paket am besten Klick eingefügt (Näherung für die Kurve).
   optimal: N erhöhen, solange das N-te Paket mindestens optThreshold % des Höchstwerts bringt.
   maximal: dasselbe mit maxThreshold (5 %). */
const N_MAX = 150;
function packageCurve(src, P, sites, untilMax, state) {
  const K = lastClick(P), maxPer = maxPerClick(P);
  const evalFn = c => lockstep(src, P, sites, c);
  const r0 = evalFn(toCnt([], K));
  const cv = state || {curve: [{n: 0, pos: [], coins: r0.coins, ov: r0.ov, ok: zulaessig(r0, P), gain: null}], optimal: null, maximal: null,
                       value: packageValue(src, P), K, L: lastUsefulClick(src, P, sites), maxPer};
  const limit = Math.min(N_MAX, maxPer * (K + 1));
  for (let N = cv.curve.length; N <= limit; N++) {
    if (cv.maximal != null && (!P.pkgCount || N > P.pkgCount)) break;
    if (!untilMax && cv.optimal != null && (!P.pkgCount || N > P.pkgCount)) break;
    const prev = cv.curve[N - 1], full = cv.optimal == null || N === P.pkgCount;
    const c = toCnt(prev.pos, K);
    let warm = null;
    const step = full ? 1 : Math.max(1, Math.round(2 / P.interval));
    for (let k = 0; k <= K; k += step) {
      if (c[k] >= maxPer) continue;
      c[k]++;
      const v = evalFn(c);
      c[k]--;
      if (!warm || besser(v, warm, P, 0)) warm = {pos: prev.pos.concat([k]).sort((a, b) => a - b), coins: v.coins, ov: v.ov};
    }
    let best = warm || {pos: prev.pos, coins: prev.coins, ov: prev.ov};
    if (full) {
      const a = improveSchedule(evenSchedule(N, cv.L, K, maxPer), evalFn, K, maxPer, 4, P, true);
      const b = warm ? improveSchedule(warm.pos, evalFn, K, maxPer, 2, P, true) : a;
      best = besser(b, a, P, 0) ? b : a;           // ohne Toleranz wie bis v0.5
      // weite Verschiebungen nur, wenn beide Starts über der Grenze bleiben, und nur am besseren
      if (!zulaessig(best, P)) best = improveSchedule(best.pos, evalFn, K, maxPer, 2, P);
    }
    const gain = (best.coins - prev.coins) / cv.value, ok = zulaessig(best, P);
    cv.curve.push({n: N, pos: best.pos, coins: best.coins, ov: best.ov, ok, gain, full});
    // optimal und maximal nur mit zulässigem Plan (10.11): ein unzulässiges N beendet beide
    if (cv.optimal == null && (!ok || gain < P.optThreshold / 100 - 1e-9)) cv.optimal = N - 1;
    if (cv.maximal == null && (!ok || gain < P.maxThreshold / 100 - 1e-9)) cv.maximal = N - 1;
  }
  if (untilMax && cv.maximal == null) cv.maximal = cv.curve.length - 1;
  if (cv.optimal == null) cv.optimal = cv.curve.length - 1;
  return cv;
}

/* Einzelheiten zum gewählten Zeitplan: Tabelle je Einlöseklick, Überlauf je Dorf, Dörfer, die den Takt begrenzen
   (Überlauf über 1 % ihrer Paketmenge) mit der Marktstufe, ab der sie nicht mehr überlaufen. */
function scheduleDetails(src, P, sites, pos, passive) {
  const K = lastClick(P), cnt = toCnt(pos, K);
  const vorab = vorabTausch(src, P, sites, cnt);                           // 10.16
  const routen = routenPlan(src, P, sites, cnt, 8);                          // 10.18
  const r = lockstep(src, P, sites, cnt, true);
  const rows = [];
  let sum = 0;
  for (let k = 0; k <= K; k++) {
    if (!cnt[k]) continue;
    sum += cnt[k];
    let pk = 0;
    src.forEach(s => { if (!s.leer) pk += cnt[k] * P.pkgSize / 100 * s.cap * 3; });
    rows.push({h: k * P.interval, n: cnt[k], sumPct: sum * P.pkgSize, overflow: r.ovClick[k], share: pk > 0 ? r.ovClick[k] / pk : 0});
  }
  const limiting = [];
  src.forEach((s, i) => {
    if (r.site[i] === i || r.pkgRes[i] <= 0 || r.overflow[i] / r.pkgRes[i] <= 0.01) return;
    const tau = travelHours(s, src[r.site[i]], P);
    let need = null;
    for (let L = s.b.market + 1; L <= 25; L++) {
      const q = villageRun(s, tau, P, cnt, Math.round(merchantsAt(L) * (s.mFaktor || 1)), null);
      if (q.overflow / q.pkgRes <= 0.01) { need = L; break; }
    }
    limiting.push({i, share: r.overflow[i] / r.pkgRes[i], need});
  });
  limiting.sort((a, b) => b.share - a.share);
  const pas = (passive || []).map(s => { const q = villageRun(s, 0, P, cnt, 0, null, false); return {name: s.name, x: s.x, y: s.y, overflow: q.overflow, pkgRes: q.pkgRes}; });
  const pkgTotal = r.pkgRes.reduce((a, v) => a + v, 0), ovTotal = r.overflow.reduce((a, v) => a + v, 0);
  const lokalDorf = [];
  src.forEach((s, i) => { if (r.lokalDorf[i] > EPS) lokalDorf.push({i, coins: r.lokalDorf[i]}); });
  lokalDorf.sort((a, b) => b.coins - a.coins);
  return {coins: r.coins, coinsOhne: ohneUeberlauf(src, P, sites, cnt), units: r.units, lokal: r.lokal, lokalDorf, mengen: r.mengen, vorab, routen, cnt, sites: sites.slice(), rows,
          overflow: r.overflow, pkgRes: r.pkgRes, limiting, passive: pas, overflowShare: pkgTotal > 0 ? ovTotal / pkgTotal : 0};
}

/* Gesamtrechnung v0.5: Prägedörfer aus der statischen Rechnung mit Paketvolumen = Anzahl × Größe, Paketzahl und
   Zeitplan aus dem Gleichschritt. Bei „automatisch“ wird die Aufstellung einmal mit der gefundenen Zahl nachgerechnet.
   passive: Dörfer ohne Haken „dabei“; sie bekommen die Pakete trotzdem, ihr Überlauf wird nur angezeigt. */
/* Unter 60 Minuten Klickabstand wird der Zeitplan auf einem gröberen Raster gesucht (Vielfaches des Klickabstands
   ab 60 Minuten, also weiter echte Klickzeitpunkte), sonst dauert die Suche viele Sekunden. Jeder Punkt der Kurve
   wird danach mit dem echten Klickabstand nachgerechnet, optimal und maximal folgen aus diesen Werten. */
function coarse(P) {
  if (P.intervalMin >= 60) return {Pc: P, m: 1};
  const m = Math.ceil(60 / P.intervalMin - 1e-9);
  return {Pc: Object.assign({}, P, {intervalMin: P.intervalMin * m, interval: P.interval * m}), m};
}
function refine(src, P, sites, cv, m) {
  if (m === 1) return cv;
  const K = lastClick(P), evalFn = pos => lockstep(src, P, sites, toCnt(pos, K));
  const curve = cv.curve.map(x => { const pos = x.pos.map(k => k * m), r = evalFn(pos);
    return {n: x.n, pos, coins: r.coins, ov: r.ov, ok: zulaessig(r, P), gain: null, full: x.full}; });
  let optimal = null, maximal = null;
  for (let n = 1; n < curve.length; n++) {
    curve[n].gain = (curve[n].coins - curve[n - 1].coins) / cv.value;
    if (optimal == null && (!curve[n].ok || curve[n].gain < P.optThreshold / 100 - 1e-9)) optimal = n - 1;
    if (maximal == null && (!curve[n].ok || curve[n].gain < P.maxThreshold / 100 - 1e-9)) maximal = n - 1;
  }
  return Object.assign({}, cv, {curve, K, L: cv.L * m, maxPer: cv.maxPer,
                                optimal: optimal == null ? curve.length - 1 : optimal, maximal: maximal == null ? curve.length - 1 : maximal});
}

/* Optimale Paketzahl für die Aufstellung mit k Prägedörfern. Die Prägedörfer kommen aus der einfachen Rechnung
   mit Paketvolumen = Anzahl × Größe; ändert sich dadurch die Aufstellung, wird mit der neuen Paketzahl nachgerechnet
   (höchstens dreimal). Mit fester Paketzahl (P0.pkgCount) gilt die empfohlene Aufstellung der einfachen Rechnung. */
function bestForK(villages, P0, k, N0) {
  let N = N0, R = null, cur = null, key = null, Pc = null, m = 1, cv = null;
  for (let it = 0; it < 3; it++) {
    const P = Object.assign({}, P0, {pkgPct: Math.max(1, N) * P0.pkgSize});
    const Rn = plan(villages, P);
    if (!Rn.src.length) return {R: Rn};
    const nNorm = Rn.fest ? Rn.fest.col - 1 : Rn.configs.length;
    const kk = k === "fest" ? (Rn.fest ? Rn.fest.col : 0) : k || Rn.recommend;
    if (!kk || (k !== "fest" && nNorm < kk)) break;
    const sites = Rn.configs[kk - 1].sites;
    if (cur && key === sites.join(",")) break;          // gleiche Prägedörfer: Kurve bleibt gültig
    R = Rn; R.k = kk;
    ({Pc, m} = coarse(P));
    cur = packageCurve(R.src, Pc, sites, false);
    cur.P = P; cur.src = R.src; key = sites.join(",");
    cv = refine(R.src, P, sites, cur, m);
    const next = P0.pkgCount || cv.optimal;
    if (next === N) break;
    N = next;
  }
  if (!R) return null;
  R.P = cur.P; R.src = cur.src;
  const n = Math.min(P0.pkgCount || cv.optimal, cv.curve.length - 1);
  return {R, k: R.k, cur, cv, Pc, m, sites: R.configs[R.k - 1].sites, n, coins: cv.curve[n].coins};
}

/* Gesamtrechnung v0.5. „automatisch“ (Dennis 3a, 29.10.2026): je Zahl der Flaggendoppler die eigene optimale
   Paketzahl; ein weiterer Flaggendoppler wird empfohlen, solange er damit mindestens minGainPct mehr Münzen bringt
   (Regel 9.1a auf den Gleichschritt übertragen). Gerechnet wird bis zur ersten Aufstellung unter dieser Schwelle und
   mindestens bis K_MIN (8a, 17.11.2026); mit Vorgabe (fdCount) bis zu dieser Zahl, mindestens bis K_MIN. */
function planPackages(villages, P0, passive) {
  let best, perK = null;
  if (P0.pkgCount) best = bestForK(villages, P0, P0.fdCount || 0, P0.pkgCount);
  else {
    // automatisch: weiterer Flaggendoppler ab Mehrertrag; vorgegebene Zahl (fdCount): genau bis dorthin
    perK = [];
    let last = null, frei = true;
    for (let k = 1; k <= (P0.fdCount ? Math.max(P0.fdCount, K_MIN) : K_MAX); k++) {
      const o = bestForK(villages, P0, k, last ? last.n || 1 : 3);
      if (!o || !o.cur) { if (!best) best = o; break; }
      perK.push(o); last = o;
      if (P0.fdCount) { if (k <= P0.fdCount) best = o; continue; }
      if (frei && best && o.coins < best.coins * (1 + P0.minGainPct / 100) - 1e-9) frei = false;
      if (frei) best = o;
      if (!frei && k >= K_MIN) break;
    }
  }
  if (!best || !best.cur) return best ? best.R : plan(villages, P0);
  // festgelegtes Prägedorf (17.11.2026): wie ein Eintrag in perK, Startwert wie in packagesForK
  const festO = perK && P0.fest && best.R.fest ? bestForK(villages, P0, "fest", festStart(P0, perK)) : null;
  const R = best.R, P = R.P, src = R.src, sites = best.sites;
  R.recommend = best.k;
  packageCurve(src, best.Pc, sites, true, best.cur);
  const cv = refine(src, P, sites, best.cur, best.m);
  const chosen = Math.min(P0.pkgCount || cv.optimal, cv.curve.length - 1);
  const pos = cv.curve[chosen].pos;
  R.pkg = Object.assign({}, cv, {chosen, pos, grid: best.m, grenze: grenzeInfo(cv, chosen, P),
    detail: scheduleDetails(src, P, sites, pos, prepare(passive || [], P)),
    perK: perK && perK.map(perKEintrag), festK: festO && festO.cur ? perKEintrag(festO) : null});
  // feste Paketzahl: alle Aufstellungen mit demselben Zeitplan
  const cfg = R.configs.map(c => lockstep(src, P, c.sites, toCnt(pos, cv.K), true));
  R.pkg.configCoins = cfg.map(d => d.coins);
  R.pkg.configUnits = cfg.map(d => d.units);
  R.pkg.configMengen = cfg.map(d => d.mengen);
  R.pkg.configLokal = cfg.map(d => d.lokal);
  R.pkg.configOv = cfg.map(d => d.ov);
  R.pkg.configOhne = R.configs.map(c => ohneUeberlauf(src, P, c.sites, toCnt(pos, cv.K)));
  if (R.src) delete R.src._ls;
  return R;
}

// je Aufstellung mit ihrer eigenen Paketzahl und ihrem Zeitplan: Mengen für Vergleich und Begründung (10.14)
function perKEintrag(o) {
  const pos = o.cv.curve[o.n].pos, c = toCnt(pos, o.cv.K), d = lockstep(o.R.src, o.R.P, o.sites, c, true);
  const e = {k: o.k, n: o.n, coins: o.coins, ohne: ohneUeberlauf(o.R.src, o.R.P, o.sites, c), ov: d.ov, pos,
             units: d.units, lokal: d.lokal, mengen: d.mengen, sites: o.sites.map(i => o.R.src[i]),
             siteFlag: mitFlaggen(o.R.src, o.R.P, o.sites).siteFlag || null};         // Flagge je Prägedorf (20.11.2026)
  delete o.R.src._ls;
  return e;
}
// Startwert der Paketzahl für die festgelegte Aufstellung: die Paketzahl der Aufstellung mit gleich vielen Prägedörfern
function festStart(P0, perK) {
  const k = (P0.fest.bleibt || []).length + 1, e = perK && perK[Math.min(k, perK.length) - 1];
  return P0.pkgCount || (e && e.n) || 3;
}

/* Neue Adelsgeschlechter aus Münzen (Dennis 29.10.2026, Regel 1a): das nächste kostet `naechstes` Münzen (im
   Adelshof abgelesen), jedes weitere eine Münze mehr als das vorige. Verfügbar sind Vorrat plus geprägte Münzen,
   nur ganze Münzen. Ergebnis: Zahl neuer Adelsgeschlechter, verbrauchte Münzen, Rest und was zum nächsten fehlt. */
function adelsgeschlechter(vorrat, gepraegt, naechstes) {
  const mz = Math.floor(Math.max(0, vorrat || 0) + Math.max(0, gepraegt || 0) + 1e-9);
  let n = 0, kosten = Math.max(1, Math.round(naechstes || 1)), summe = 0;
  while (summe + kosten <= mz) { summe += kosten; n++; kosten++; }
  return {n, muenzen: mz, verbraucht: summe, rest: mz - summe, naechstesKostet: kosten, fehlen: summe + kosten - mz};
}

/* Hinweis zur Überlaufgrenze für die gewählte Paketzahl: erreicht oder nicht, kleinster erreichter Überlauf und
   wie viele Pakete höchstens unter der Grenze gehen (größtes zulässiges n der Kurve bis zur gewählten Zahl). */
function grenzeInfo(cv, chosen, P) {
  const c = cv.curve[chosen];
  let maxOk = 0;
  for (let n = 0; n <= chosen && n < cv.curve.length; n++) if (cv.curve[n].ok) maxOk = n;
  return {grenze: P.maxOverflow, ok: c.ok, ov: c.ov, n: chosen, maxOk};
}

/* Berechnung 1 (10.11): Prägedörfer, Münzen und Klickfrequenz aus der einfachen Rechnung mit den vorgegebenen
   Prozentpunkten; dazu ein Zeitplan für die empfohlene Aufstellung mit N = Prozentpunkte ÷ Paketgröße (gerundet),
   gerechnet im Gleichschritt mit Speichergrenze und Überlaufgrenze. */
function planPct(villages, P0, passive, sitesWahl, R0) {
  const R = R0 || plan(villages, P0);
  const N = Math.max(0, Math.round(P0.pkgPct / P0.pkgSize + 1e-9));
  if (!R.src.length || !R.configs) return R;
  const sites = sitesWahl || R.configs[R.recommend - 1].sites;
  const P = Object.assign({}, P0, {pkgCount: N || null});
  const {Pc, m} = coarse(P);
  let cv;
  if (N) cv = refine(R.src, P, sites, packageCurve(R.src, Pc, sites, false), m);
  else { const K = lastClick(P), r = lockstep(R.src, P, sites, toCnt([], K));
         cv = {curve: [{n: 0, pos: [], coins: r.coins, ov: r.ov, ok: zulaessig(r, P)}], K}; }
  const chosen = Math.min(N, cv.curve.length - 1), pos = cv.curve[chosen].pos;
  R.zeitplan = {n: chosen, size: P0.pkgSize, sumPct: chosen * P0.pkgSize, pct: P0.pkgPct, pos, grid: m,
                grenze: grenzeInfo(cv, chosen, P), detail: scheduleDetails(R.src, P, sites, pos, prepare(passive || [], P))};
  // Vergleich (17.11.2026): jede Aufstellung mit diesem Zeitplan, nach und ohne Überlauf; eine nachgerechnete
  // Aufstellung (packagesForK) bringt ihren eigenen Zeitplan mit
  if (!sitesWahl) {
    const c = toCnt(pos, cv.K), cfg = R.configs.map(x => lockstep(R.src, P, x.sites, c, true));
    R.zeitplan.configCoins = cfg.map(d => d.coins);
    R.zeitplan.configOv = cfg.map(d => d.ov);
    R.zeitplan.configMengen = cfg.map(d => d.mengen);
    R.zeitplan.configOhne = R.configs.map(x => ohneUeberlauf(R.src, P, x.sites, c));
    delete R.src._ls;
  }
  return R;
}

/* Aufstellung mit k Prägedörfern nachrechnen (10.12), wenn sie gewählt, aber nicht empfohlen ist.
   Berechnung 2: wie planPackages für dieses k, also bei „automatisch“ die eigene optimale Paketzahl (10.9) mit
   demselben Startwert wie in planPackages, damit die Werte mit der Spalte im Vergleich übereinstimmen; bei fester
   Paketzahl dieselbe Zahl. Berechnung 1: Zeitplan für die Prägedörfer der einfachen Rechnung.
   perK: R.pkg.perK der Gesamtrechnung (nur für den Startwert). Ergebnis {k, pkg} bzw. {k, zeitplan} oder null. */
function packagesForK(villages, P0, k, passive, perK, fest) {
  if (P0.mode === "pct") {
    const R = plan(villages, P0), q = fest ? (R.fest ? R.fest.col : 0) : k;
    if (!R.configs || !q || !R.configs[q - 1]) return null;
    const z = planPct(villages, P0, passive, R.configs[q - 1].sites, R);
    return {k, zeitplan: z.zeitplan};
  }
  const prev = perK && perK[Math.min(k, perK.length + 1) - 2];
  // fest (17.11.2026): die festgelegte Aufstellung, Spalte k auf der Seite
  const o = fest ? bestForK(villages, P0, "fest", festStart(P0, perK))
    : bestForK(villages, P0, k, P0.pkgCount || (k === 1 ? 3 : (prev && prev.n) || 1));
  if (!o || !o.cur) return null;
  const P = o.R.P, src = o.R.src, sites = o.sites;
  packageCurve(src, o.Pc, sites, true, o.cur);
  const cv = refine(src, P, sites, o.cur, o.m);
  const chosen = Math.min(P0.pkgCount || cv.optimal, cv.curve.length - 1), pos = cv.curve[chosen].pos;
  return {k, sites, pkg: Object.assign({}, cv, {chosen, pos, grid: o.m, grenze: grenzeInfo(cv, chosen, P),
    detail: scheduleDetails(src, P, sites, pos, prepare(passive || [], P))})};
}

/* Gewählte Aufstellung nach einer Neuberechnung (10.12): bleibt, solange diese Zahl gerechnet wurde, sonst die
   Empfehlung. */
function wahlNach(vorher, R, aktiv) {
  const n = R && R.configs ? R.configs.length : 0;
  // 10.14: nur eine aktiv angeklickte Wahl bleibt; ohne aktive Wahl folgt die Ansicht der Empfehlung
  if (aktiv === false) return (R && R.recommend) || 1;
  return vorher && vorher >= 1 && vorher <= n ? vorher : (R && R.recommend) || 1;
}

/* Zwischenspeicher je Zahl der Flaggendoppler. sig kennzeichnet die Eingabe; eine andere sig verwirft alles. */
function aufstellungsCache() {
  let sig = null;
  const m = new Map();
  const pruef = s => { if (s !== sig) { sig = s; m.clear(); } };
  return {get: (s, k) => { pruef(s); return m.get(k); }, set: (s, k, v) => { pruef(s); m.set(k, v); },
          has: (s, k) => { pruef(s); return m.has(k); }, size: () => m.size};
}

const api = {ROUTEN_DOERFER, anpassenWarm, festAufstellung, festDorf, adelsgeschlechter, zulaessig, besser, grenzeInfo, planPct, packagesForK, wahlNach, aufstellungsCache, RES, MERCHANTS, STORAGE, FLAG_PCT, DOUBLER_HOURS, DECREE_HOURS, DECREE_PCT, LADDER, LONG_HORIZON,
             WORLD_DEFAULT, K_MAX, K_MIN, storageCap, alternativen, siteWahlIdx, prodMenge, mitFlaggen, siteP, flaggenZuordnung, flaggenMuenzen, flaggenFuer, merchantsAt, baseProd, parseOverview, prodFactorFrom, params, reduction,
             coinPrice, prepare, dist, travelHours, simulate, Planner, details, plan, ladderStep, requiredInterval,
             MAX_PER_CLICK, N_MAX, maxPerClick, lastClick, villageRun, siteRun, lockstep, ohneUeberlauf, routeKlickRun, lockstepRouten, simulateRoute, vergleichRouten, noetigMitRouten, packageValue, lastUsefulClick,
             toCnt, evenSchedule, improveSchedule, packageCurve, scheduleDetails, coarse, refine, bestForK, planPackages,
             mengenNeu, mengenDorf, mengenFertig, mengenEinfach, rohstoffeAus, tauschObergrenze, vorabTausch, lagerTausch, parseLager, routeRun, routeMenge, routenPlan, ROUTE_DT, fremdeSuche, startBestand};
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.Praegen = api;
})(typeof window !== "undefined" ? window : globalThis);
