/* AG-Lieferungen (Wunsch Dennis 18.12.2026 16:12): Rohstoffe aus Dörfern mit viel Lager in markierte Dörfer schicken,
   in denen AGs gebaut werden sollen. Ergebnis: Marktplatz-Lieferungen mit Absprung ins Spiel.

   Entscheidungen Dennis 18.12.2026 16:15: je Zieldorf Anzahl AGs oder „bis Speicher voll“ (1a); Bedarf nur AG-Rohstoffe,
   Münzen sind geprägt (2a); Lieferdörfer behalten einen Rest in % ihres Speichers (3a); Höchstlaufzeit (4a);
   Händlerbonus +50 % Tragkraft und +50 % Tempo (5, Screenshot); Link öffnet den Markt des Lieferdorfs, Mengen trägt man
   selbst ein (6a); laufende Lieferungen zählen mit (7a).

   Umsetzung (Claude, Code-Ebene):
   - Eingabe: Übersichten › Produktion (Strg+A). Lesen wie im Prägerechner (parseLager), hier als eigene Kopie, damit
     sich Prägerechner und AG-Lieferungen beim Testen nicht berühren. Zusätzlich der Dorfname.
   - Nie mehr ins Ziel, als bei Ankunft in den Speicher passt: Obergrenze je Rohstoff = Speicher × (1 − Puffer) − Lager
     − schon laufende Lieferungen. Der Puffer fängt die Produktion während der Laufzeit ab (die Produktionsübersicht
     nennt keine Produktion je Dorf). Was darüber hinaus für die AGs fehlt, ist eine spätere Runde.
   - Anfordern statt Einzelversand (Dennis 1a und 2a, 18.12.2026 16:52): jedes Lieferdorf beliefert genau ein Ziel, Mengen
     auf volle 10.000 abgerundet; im Spiel fordert man je Ziel auf der Seite „Rohstoffe anfordern“ von allen auf einmal an.
   - Verteilung: alle Paare (Lieferdorf, Ziel) innerhalb der Höchstlaufzeit nach Entfernung, das nächste zuerst. Je Paar
     so viel, wie Ziel braucht, Lieferdorf abgeben kann und dessen freie Händler tragen. Reichen die Händler nicht,
     wird anteilig zum offenen Bedarf gekürzt. Lieferungen unter der Mindestmenge entfallen (zu viele Klicks).
   - Händler: Tragkraft 1.000 × Bonus, 6 Minuten je Feld / Weltgeschwindigkeit / Bonus (Prägerechner, bestätigt
     28.10.2026: 34,48 Felder mit Händlerbonus 1:26:12).
   - AG-Kosten fest 40.000 Holz, 50.000 Lehm, 50.000 Eisen (Dennis 18.12.2026 16:31: gilt immer, kein Eingabefeld).
   Ohne DOM, im Browser window.Liefer, in Node module.exports. */
(function (root) {
"use strict";

const RES = ["wood", "stone", "iron"];
const AG_KOSTEN = {wood: 40000, stone: 50000, iron: 50000};
const WELT = {speed: 1.6, minJeFeld: 6, traeger: 1000, bonus: 1.5};
const STANDARD = {restPct: 20, maxMin: 120, pufferPct: 5, minMenge: 10000};
/** Mengen auf volle 10.000 abgerundet (Dennis 2a, 18.12.2026 16:52: schneller einzutragen, genau muss es nicht sein). */
const RUNDEN = 10000;
/** Erlaubter Überlauf im Ziel je Rohstoff in Anteilen des Speichers (Dennis 18.12.2026 16:56). */
const UEBERLAUF = 0.1;
const GRENZEN = {restPct: [0, 95], maxMin: [1, 2880], pufferPct: [0, 50], minMenge: [0, 100000]};

/* ---------- Produktionsübersicht ----------
   Je Dorf nach (x|y) K..: Punkte, Holz, Lehm, Eisen, Speicher, Händler frei/gesamt, Bauernhof. Ein Dorf darf über mehrere
   Zeilen laufen. Gesucht werden vier Zahlen hintereinander, deren letzte (Speicher) mindestens so groß ist wie die drei
   davor. Name: der Text vor (x|y) in derselben Zeile. */
function leseProduktion(text) {
  const t = String(text || "").replace(/\u00a0/g, " "), re = /\((\d{1,3})\|(\d{1,3})\)\s*K\d{1,3}/g, hits = [];
  let m;
  while ((m = re.exec(t))) hits.push({x: +m[1], y: +m[2], at: m.index, from: m.index + m[0].length});
  const doerfer = [], seen = new Set();
  hits.forEach((h, j) => {
    const key = h.x + "|" + h.y;
    if (seen.has(key)) return;
    const end = j + 1 < hits.length ? Math.max(h.from, t.lastIndexOf("\n", hits[j + 1].at)) : t.length;
    const seg = t.slice(h.from, end);
    const nums = (seg.match(/(?:^|[\s(])(\d{1,3}(?:\.\d{3})+|\d+)(?=$|[\s)])/g) || [])
      .map(x => parseInt(x.replace(/[\s(.]/g, ""), 10)).filter(x => !isNaN(x));
    for (const i of [1, 0, 2]) {
      if (i + 3 >= nums.length) continue;
      const [a, b, c, S] = nums.slice(i, i + 4);
      if (S >= 1000 && S <= 5e6 && a <= S && b <= S && c <= S) {
        const zs = t.lastIndexOf("\n", h.at) + 1;
        const name = t.slice(zs, h.at).replace(/\s+/g, " ").trim() || key;
        const d = {name, x: h.x, y: h.y, wood: a, stone: b, iron: c, storage: S, frei: null, gesamt: null};
        const hm = seg.match(/(?:^|\s)(\d{1,4})\s*\/\s*(\d{1,4})(?=$|\s)/);
        if (hm && +hm[1] <= +hm[2]) { d.frei = +hm[1]; d.gesamt = +hm[2]; }
        seen.add(key); doerfer.push(d);
        break;
      }
    }
  });
  return {doerfer};
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Laufzeit eines Händlers in Minuten. */
const laufMin = (a, b, welt) => { const w = Object.assign({}, WELT, welt || {}); return dist(a, b) * w.minJeFeld / w.speed / w.bonus; };
const klemm = (v, k) => { const g = GRENZEN[k], n = +v; return isFinite(n) ? Math.max(g[0], Math.min(g[1], n)) : STANDARD[k]; };
const key = d => d.x + "|" + d.y;

/* Laufende Lieferungen (abgehakt auf der Seite): {von, nach, wood, stone, iron, sendMs, arrMs}.
   Stand der Produktionsübersicht ist standMs (Zeitpunkt des Einfügens).
   - abgeschickt nach dem Stand: im Lieferdorf noch im Lager, also dort abziehen; im Ziel noch nicht da, also dazu.
   - abgeschickt vor dem Stand, Ankunft danach: unterwegs, nur im Ziel dazu.
   - angekommen vor dem Stand: steckt schon in der Übersicht. */
function laufendeWirkung(laufend, standMs) {
  const ab = {}, zu = {};
  (laufend || []).forEach(l => {
    if (!(l.arrMs > standMs)) return;
    const add = (o, k, s) => { o[k] = o[k] || {wood: 0, stone: 0, iron: 0}; RES.forEach(r => { o[k][r] += s * (l[r] || 0); }); };
    add(zu, l.nach, 1);
    if (l.sendMs > standMs) { add(ab, l.von, 1); ab[l.von].haendler = (ab[l.von].haendler || 0) + (l.haendler || 0); }
  });
  return {ab, zu};
}

/* Bedarf eines Ziels.
   ziel: {modus: "ags"|"voll", ags}; d: Dorf; unterwegs: {wood, stone, iron}. */
function bedarf(ziel, d, unterwegs, cfg, kosten) {
  const u = unterwegs || {wood: 0, stone: 0, iron: 0};
  const platz = {}, will = {}, gesamt = {};
  let runden = 1;
  RES.forEach(r => {
    const da = d[r] + u[r];
    platz[r] = Math.max(0, Math.floor(d.storage * (1 - cfg.pufferPct / 100)) - da);
    if (ziel.modus === "voll") { gesamt[r] = platz[r]; will[r] = platz[r]; }
    else {
      gesamt[r] = Math.max(0, (ziel.ags | 0) * kosten[r] - da);
      will[r] = Math.min(gesamt[r], platz[r]);
      if (gesamt[r] > 0) runden = Math.max(runden, Math.ceil((ziel.ags * kosten[r]) / Math.max(1, d.storage * (1 - cfg.pufferPct / 100))));
    }
  });
  const zuKlein = ziel.modus !== "voll" && RES.some(r => kosten[r] > d.storage * (1 - cfg.pufferPct / 100));
  return {platz, will, gesamt, runden, zuKlein};
}

/* Plan.
   E: {doerfer, ziele: {"x|y": {modus, ags}}, cfg, kosten, welt, laufend, standMs, now}
   Ergebnis: {lieferungen, ziele: [{d, ziel, bed, geliefert, offen, agsDanach}], quellen: Map} */
function planen(E) {
  const cfg = {}; Object.keys(STANDARD).forEach(k => { cfg[k] = klemm((E.cfg || {})[k] != null ? E.cfg[k] : STANDARD[k], k); });
  const kosten = Object.assign({}, AG_KOSTEN, E.kosten || {});
  const welt = Object.assign({}, WELT, E.welt || {});
  const traeger = welt.traeger * welt.bonus;
  const now = E.now != null ? E.now : Date.now();
  const lw = laufendeWirkung(E.laufend, E.standMs != null ? E.standMs : now);
  const doerfer = E.doerfer || [], zielMap = E.ziele || {};

  const ziele = [], quellen = [];
  doerfer.forEach(d => {
    const z = zielMap[key(d)];
    if (z) {
      const bed = bedarf(z, d, lw.zu[key(d)], cfg, kosten);
      ziele.push({d, ziel: z, bed, offen: Object.assign({}, bed.will), geliefert: {wood: 0, stone: 0, iron: 0}, n: 0});
    } else {
      const ab = lw.ab[key(d)] || {wood: 0, stone: 0, iron: 0};
      const rest = Math.ceil(d.storage * cfg.restPct / 100);
      const frei = {};
      RES.forEach(r => { frei[r] = Math.max(0, d[r] - ab[r] - rest); });
      // freie Händler: ohne Angabe aus der Übersicht so viele, wie das Lager tragen würde
      // laufende Lieferungen, die nach dem Stand abgehakt wurden, belegen noch Händler
      const haendler = Math.max(0, (d.frei != null ? d.frei : Math.ceil((frei.wood + frei.stone + frei.iron) / traeger)) - (ab.haendler || 0));
      quellen.push({d, ab, frei, haendler, start: {frei: Object.assign({}, frei), haendler}});
    }
  });

  const paare = [];
  ziele.forEach(z => quellen.forEach(q => {
    const min = laufMin(q.d, z.d, welt);
    if (min <= cfg.maxMin) paare.push({z, q, min, f: dist(q.d, z.d)});
  }));
  paare.sort((a, b) => a.f - b.f || a.q.d.x - b.q.d.x || a.q.d.y - b.q.d.y);

  /* Anhaken auf „Rohstoffe anfordern“ (Dennis 18.12.2026 16:55): ein Haken fordert die volle Händlerladung an, das Spiel trägt sie
     selbst ein (Screenshots: 206 × 1.500 = 309.000, 258 × 1.500 = 387.000). Aufteilung auf Holz, Lehm, Eisen im Verhältnis
     zum Lager (Annahme, ungeprüft); hat das Dorf weniger als die Ladung, alles. Ein Dorf wird nur genommen, wenn seine
     Ladung je Rohstoff in den freien Speicher des Ziels passt, bis 10 % des Speichers Überlauf erlaubt; mehr als nötig ist erlaubt.
     Aufteilung im Verhältnis zum Lager von Dennis bestätigt (16:56). Lieferdörfer
     müssen danach noch den Rest behalten. Nächste Paare zuerst, jedes Lieferdorf genau einmal. */
  ziele.forEach(z => {
    z.platz = Object.assign({}, z.bed.platz); z.rest = Object.assign({}, z.bed.gesamt);
    // Rohstoffe, die das Ziel nicht braucht, werden im Spiel in der Kopfzeile abgewählt; die Ladung verteilt sich dann auf die übrigen (Annahme)
    z.res = RES.filter(r => z.rest[r] > 0);
  });
  const lieferungen = [];
  for (const p of paare) {
    const {z, q} = p;
    if (q.haendler <= 0 || q.vergeben) continue;
    if (RES.every(r => z.rest[r] <= 0)) continue;
    const lager = {}, menge = {wood: 0, stone: 0, iron: 0};
    RES.forEach(r => { lager[r] = Math.max(0, q.d[r] - (q.ab[r] || 0)); });
    const sumL = z.res.reduce((a, r) => a + lager[r], 0), kap = q.haendler * traeger;
    if (sumL <= 0) continue;
    const f = Math.min(1, kap / sumL);
    z.res.forEach(r => { menge[r] = Math.floor(lager[r] * f); });
    const rest = q.d.storage * cfg.restPct / 100;
    if (RES.some(r => lager[r] - menge[r] < rest)) continue;          // Lieferdorf würde unter den Rest fallen
    // etwas Überlauf ist in Ordnung (Dennis 18.12.2026 16:56: schnell anfordern zählt mehr als die genaue Menge)
    if (RES.some(r => menge[r] > z.platz[r] + UEBERLAUF * z.d.storage)) continue;
    const nutzen = RES.reduce((a, r) => a + Math.min(menge[r], z.rest[r]), 0);
    if (nutzen < cfg.minMenge) continue;
    const summe = menge.wood + menge.stone + menge.iron, h = Math.min(q.haendler, Math.ceil(summe / traeger));
    RES.forEach(r => { z.platz[r] -= menge[r]; z.rest[r] = Math.max(0, z.rest[r] - menge[r]); z.geliefert[r] += menge[r]; q.frei[r] -= menge[r]; });
    q.haendler -= h;
    q.vergeben = true;
    z.n++;
    lieferungen.push({von: q.d, nach: z.d, wood: menge.wood, stone: menge.stone, iron: menge.iron, summe, haendler: h, voll: f < 1,
                      min: p.min, felder: p.f, sendMs: now, arrMs: now + Math.round(p.min * 60000)});
  }
  ziele.forEach(z => {
    const d = z.d, u = lw.zu[key(d)] || {wood: 0, stone: 0, iron: 0};
    const nach = r => d[r] + u[r] + z.geliefert[r];
    z.agsDanach = Math.min.apply(null, RES.map(r => Math.floor(nach(r) / kosten[r])));
    z.unterwegs = u;
    z.fehlt = {};
    RES.forEach(r => { z.fehlt[r] = Math.max(0, z.bed.gesamt[r] - z.geliefert[r]); });
  });
  lieferungen.sort((a, b) => key(a.nach).localeCompare(key(b.nach)) || a.min - b.min);
  return {lieferungen, ziele, quellen, cfg, kosten, welt, traeger};
}

const api = {RES, RUNDEN, AG_KOSTEN, WELT, STANDARD, GRENZEN, leseProduktion, laufMin, laufendeWirkung, bedarf, planen, dist};
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.Liefer = api;
})(this);
