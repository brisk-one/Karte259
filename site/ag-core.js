/* AG-Planer (Wunsch Dennis 18.12.2026 04:52): AGs aus den eigenen Dörfern auf Ziele planen, nach dem Vorbild des Deffplaners,
   Export für DS-Ultimate.

   Eingaben: Ziele (Koordinaten, je Zeile optional eine eigene Ankunft) und Truppenübersicht, Ansicht „Alle“.
   Modus (Dennis): die AGs eines Dorfs
   - einzeln: jedes AG des Dorfs geht auf ein anderes Ziel, ein Ziel bekommt seine AGs aus mehreren Dörfern,
   - als 2er-Train: je zwei AGs eines Dorfs zusammen auf ein Ziel,
   - als 4er-Train: je vier AGs eines Dorfs zusammen auf ein Ziel.
   Umsetzung (Claude, Code-Ebene):
   - Ein Zug = n AG-Befehle aus einem Dorf auf ein Ziel (n = 1, 2 oder 4). Ein Dorf mit a AGs stellt floor(a / n) Züge,
     der Rest bleibt im Dorf und wird gemeldet.
   - Je Ziel agsJeZiel AGs, also ceil(agsJeZiel / n) Züge aus verschiedenen Dörfern. Ankunft der AGs eines Ziels nacheinander im
     Abstand abstandMs ab der Zielankunft; die Züge eines Ziels laufen in der Reihenfolge ihres Abschicks ein.
   - Verteilung: Ziele mit den wenigsten erreichbaren Zügen zuerst, je Ziel die nächsten Dörfer (kürzeste Laufzeit). Erreichbar
     heißt Abschick frühestens jetzt plus vorlaufMin.
   - Begleitschutz je AG: begleitBH BH aus den Truppen des Dorfs (Zeile „eigene“), Äxte zuerst (wie im Angriffsplaner).
     Reicht er nicht für alle AGs, geht das AG mit dem, was da ist; gemeldet wird es in der Liste.
   Ohne DOM, im Browser window.AG (braucht window.Angriff), in Node module.exports. */
(function (root) {
"use strict";
const node = typeof module !== "undefined" && module.exports;
const K = node ? require("./angriff-core.js") : root.Angriff;

const MODI = {einzeln: 1, zug2: 2, zug4: 4};
const STANDARD = {agsJeZiel: 4, begleitBH: 100, vorlaufMin: 5, abstandMs: 50};
const GRENZEN = {agsJeZiel: [1, 20], begleitBH: [0, 20000], vorlaufMin: [0, 600], abstandMs: [0, 999]};
/** DS-Ultimate-Symbol AG (wie im Angriffsplaner, DSU_TYPE.ag). */
const DSU_AG = 11;
const koord = d => d.x + "|" + d.y;

function einstellungen(cfg) {
  const c = Object.assign({}, STANDARD, {modus: cfg && MODI[cfg.modus] ? cfg.modus : "einzeln"});
  Object.keys(STANDARD).forEach(k => {
    const v = cfg && cfg[k] != null && cfg[k] !== "" ? +String(cfg[k]).replace(",", ".") : NaN;
    if (Number.isFinite(v)) c[k] = Math.min(GRENZEN[k][1], Math.max(GRENZEN[k][0], Math.round(v)));
  });
  return c;
}

const ZEIT = /(\d{1,2})\.(\d{1,2})\.(\d{2,4})?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[:.,](\d{1,3}))?/;
/** Ankunft „18.12.2026 20:00:00:000“ (Jahr, Sekunden, ms optional) → UTC ms, sonst null. */
function parseZeit(text, now) {
  const m = ZEIT.exec(String(text || ""));
  if (!m) return null;
  const j = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : K.berlinParts(now != null ? now : Date.now()).y;
  return K.berlinToUtc(j, +m[2], +m[1], +m[4], +m[5], +(m[6] || 0), m[7] ? +m[7].padEnd(3, "0") : 0);
}
/** Ziele: je Zeile Koordinaten (mehrere erlaubt) und optional eine eigene Ankunft; sonst gilt die allgemeine. Doppelte zählen einmal. */
function leseZiele(text, ankunft, now) {
  const ziele = [], fehler = [], da = new Set();
  String(text || "").split(/\r?\n/).forEach(z => {
    if (!z.trim()) return;
    const ks = [...z.matchAll(/(\d{1,3})\|(\d{1,3})/g)];
    if (!ks.length) { fehler.push(z.trim().slice(0, 40)); return; }
    const eigen = parseZeit(z.replace(/\d{1,3}\|\d{1,3}/g, " "), now);
    ks.forEach(k => {
      const t = {x: +k[1], y: +k[2]};
      if (da.has(koord(t))) return;
      da.add(koord(t));
      ziele.push({t, ankunft: eigen != null ? eigen : ankunft, eigen: eigen != null});
    });
  });
  return {ziele, fehler};
}
/** AG-Dörfer aus der Truppenübersicht (Zeile „eigene“): Dörfer mit mindestens einem AG im Dorf. */
function agDoerfer(villages) {
  return (villages || []).filter(v => v.eigene && (v.eigene.snob || 0) > 0)
    .map(v => ({x: v.x, y: v.y, name: v.name, ags: v.eigene.snob, truppen: Object.assign({}, v.eigene)}));
}

/**
 * Plan rechnen. eingabe {ziele (leseZiele), villages (leseDorfTruppen), world, now, cfg}.
 * Ergebnis {ziele: [{t, ankunft, zuege: [[cmd]], ags, soll, erreicht, kandidaten}], befehle (nach Abschick),
 *           doerfer: [{…, zuege, frei, rest}], c}. cmd {von, nach, units, slow, sendMs, arrivalMs, nr, zug, begleitBH, knapp}.
 */
function planen(eingabe) {
  const c = einstellungen(eingabe.cfg), world = eingabe.world || K.WORLD_DEFAULT, pop = world.pop || K.POP, n = MODI[c.modus];
  const ab = (eingabe.now != null ? eingabe.now : Date.now()) + c.vorlaufMin * 60000;
  const laufMs = (v, t) => K.travelS(world, "snob", K.dist(v, t)) * 1000;
  const doerfer = agDoerfer(eingabe.villages).map(d => Object.assign(d, {zuege: Math.floor(d.ags / n), frei: Math.floor(d.ags / n), rest: d.ags % n, av: Object.assign({}, d.truppen)}));
  const zuegeJe = Math.ceil(c.agsJeZiel / n);
  const ziele = (eingabe.ziele || []).filter(z => z.ankunft != null).map(z => ({t: z.t, ankunft: z.ankunft, zuege: [], ags: 0, soll: zuegeJe * n}));
  ziele.forEach(z => { z.kandidaten = doerfer.filter(d => d.zuege > 0 && z.ankunft - laufMs(d, z.t) >= ab); });
  ziele.slice().sort((a, b) => a.kandidaten.length - b.kandidaten.length || a.ankunft - b.ankunft).forEach(z => {
    z.kandidaten.filter(d => d.frei > 0).sort((a, b) => K.dist(a, z.t) - K.dist(b, z.t)).slice(0, zuegeJe).forEach(d => {
      d.frei--;
      const lauf = laufMs(d, z.t), zug = [];
      for (let i = 0; i < n; i++) {
        const esc = K.begleitschutz(d.av, c.begleitBH, pop), units = Object.fromEntries(K.UNITS.map(u => [u, esc[u] || 0]));
        units.snob = 1;
        const bh = K.UNITS.filter(u => u !== "snob").reduce((s, u) => s + units[u] * pop[u], 0);
        zug.push({von: {x: d.x, y: d.y, name: d.name}, nach: z.t, units, slow: K.langsamste(units, world), laufMs: lauf, begleitBH: bh, knapp: bh < c.begleitBH});
      }
      z.zuege.push(zug); z.ags += n;
    });
    // Ankunft: Züge in Abschick-Reihenfolge, innerhalb des Zugs nacheinander, je abstandMs
    let k = 0;
    z.zuege.sort((a, b) => b[0].laufMs - a[0].laufMs).forEach((zug, zi) => zug.forEach((b, i) => {
      b.arrivalMs = z.ankunft + k++ * c.abstandMs; b.sendMs = b.arrivalMs - b.laufMs; b.nr = i + 1; b.zug = zi + 1;
    }));
    z.erreicht = z.ags >= c.agsJeZiel;
  });
  const befehle = ziele.flatMap(z => z.zuege.flat()).sort((a, b) => a.sendMs - b.sendMs || a.arrivalMs - b.arrivalMs);
  doerfer.forEach(d => { delete d.av; });
  return {ziele, befehle, doerfer, ab, c, n, zuegeJe};
}

/** Export für den JSON-Import von DS-Ultimate (nach Abschickzeit); idVon(x, y) liefert die Dorf-ID. */
function exportDSU(befehle, idVon, meta) {
  const m = meta || {}, items = [], fehlt = [];
  befehle.slice().sort((a, b) => a.sendMs - b.sendMs).forEach(b => {
    const s = idVon(b.von.x, b.von.y), d = idVon(b.nach.x, b.nach.y);
    if (s == null || d == null) { fehlt.push(b); return; }
    const o = {source: s, destination: d, slowest_unit: K.UNITS.indexOf(b.slow), arrival_time: Math.floor(b.arrivalMs / 1000),
               type: DSU_AG, support_boost: 0, tribe_skill: 0, ms: b.arrivalMs % 1000};
    K.UNITS.forEach(u => { o[u] = b.units[u] || 0; });
    items.push(o);
  });
  return {text: JSON.stringify({title: m.title || "AGs", uvMode: 0, world: m.world || "de259", twWorld: m.world || "de259", items}), n: items.length, fehlt};
}
/** Dieselben Befehle als DS-Workbench-Zeilen (DS-Ultimate „Import Workbench“), Aufbau wie im Deffplaner. */
function exportWB(befehle, idVon) {
  const b64 = t => typeof Buffer !== "undefined" ? Buffer.from(t).toString("base64") : btoa(t);
  const zeilen = [], fehlt = [];
  befehle.slice().sort((a, b) => a.sendMs - b.sendMs).forEach(b => {
    const s = idVon(b.von.x, b.von.y), d = idVon(b.nach.x, b.nach.y);
    if (s == null || d == null) { fehlt.push(b); return; }
    const truppen = K.UNITS.map(u => u + "=" + b64(String(b.units[u] || 0))).concat("militia=" + b64("0"));
    zeilen.push([s, d, b.slow, Math.round(b.arrivalMs), DSU_AG, "false", "false", truppen.join("/")].join("&"));
  });
  return {text: zeilen.join("\n"), n: zeilen.length, fehlt};
}

const api = {MODI, STANDARD, GRENZEN, DSU_AG, einstellungen, parseZeit, leseZiele, agDoerfer, planen, exportDSU, exportWB};
if (node) module.exports = api;
else root.AG = api;
})(typeof window !== "undefined" ? window : globalThis);
