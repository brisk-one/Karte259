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
   - Verteilung (Dennis 18.12.2026 05:26): Ziele mit den meisten laufenden Offs zuerst, bei gleich vielen die mit den wenigsten
     erreichbaren Zügen; je Ziel die nächsten Dörfer (kürzeste Laufzeit). Ein Ziel wird nur ganz belegt, sonst gar nicht, damit
     keine AGs in halben Trains stecken. Erreichbar heißt Abschick frühestens jetzt plus vorlaufMin.
   - Begleitschutz je AG (Dennis 18.12.2026 05:55): nur Äxte, LKav oder SKav, nie Speer oder Schwert (daran stirbt das AG). Standard
     begleitAxt = 100 Äxte, ersatzweise LKav, sonst SKav, je 1 für 2 Äxte (also 50 LKav oder 50 SKav); aus der Zeile „eigene“ des Dorfs. Reicht es nicht,
     geht das AG mit dem, was da ist; gemeldet wird es in der Liste.
   - Option offSplit (Dennis 18.12.2026 05:59): die Off-Truppen des Dorfs (Axt, LKav, BBogen, SKav, Ramme, Katapult; Zeile
     „eigene“) gehen gleichmäßig verteilt mit allen AGs, die das Dorf im Plan schickt, Rest auf die ersten AGs. Deff-Dörfer
     (Einordnung wie „Dörfer sortieren“) geben nur ihre SKav mit. Ersetzt den Begleitschutz; reicht es nicht für begleitAxt,
     steht das AG als knapp in der Liste.
   - Option spam (AG-Spam, Dennis 18.12.2026 06:10): nach dem Vollbelegen alle übrigen AGs so früh wie möglich hinter die letzte
     Off, bis spamMax AGs je Ziel, für möglichst viele Timing-Versuche.
   Ohne DOM, im Browser window.AG (braucht window.Angriff und window.Sortieren), in Node module.exports. */
(function (root) {
"use strict";
const node = typeof module !== "undefined" && module.exports;
const K = node ? require("./angriff-core.js") : root.Angriff;
const So = node ? require("./sortieren.js") : root.Sortieren;

const MODI = {einzeln: 1, zug2: 2, zug4: 4};
const STANDARD = {spamMax: 6, agsJeZiel: 4, begleitAxt: 100, vorlaufMin: 5, abstandMs: 50, nachOffMs: 100};
const GRENZEN = {spamMax: [1, 40], agsJeZiel: [1, 20], begleitAxt: [0, 5000], vorlaufMin: [0, 600], abstandMs: [0, 999], nachOffMs: [0, 600000]};
/** DS-Ultimate-Symbol AG (wie im Angriffsplaner, DSU_TYPE.ag). */
const DSU_AG = 11;
/** Off-Einheiten, die mit offSplit auf die AGs verteilt werden. */
const OFF_SPLIT = ["axe", "light", "marcher", "heavy", "ram", "catapult"];
const koord = d => d.x + "|" + d.y;

function einstellungen(cfg) {
  const c = Object.assign({}, STANDARD, {modus: cfg && MODI[cfg.modus] ? cfg.modus : "einzeln", offSplit: !!(cfg && cfg.offSplit), spam: !!(cfg && cfg.spam)});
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
    .map(v => ({x: v.x, y: v.y, name: v.name, ags: v.eigene.snob, truppen: Object.assign({}, v.eigene), deff: So.einordnen(v.units || v.eigene, null, K.POP).art === "deff"}));
}

/* Angriffsübersicht je Dorf (Dennis 18.12.2026 05:11): Dorfseite eines Ziels mit Strg+A kopiert, mehrere hintereinander möglich
   (je Seite bis „Serverzeit“). Gelesen werden Koordinaten, Spieler und die Zeilen unter „Eigene Befehle“ (Herkunft, Ankunft).
   Ob ein Befehl eine Off ist, steht dort nicht: standardmäßig gelten alle als volle Off, abwählbar je Befehl (Schlüssel befehlKey). */
const SZ = /Serverzeit:\s*\d{1,2}:\d{2}:\d{2}\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/;
const ANK = /(heute|morgen|am\s+(\d{1,2})\.(\d{1,2})\.(\d{2,4})?)\s+um\s+(\d{1,2}):(\d{2}):(\d{2})(?::(\d{1,3}))?/;
function leseDorfseiten(text, now) {
  const seiten = [];
  let akt = [];
  String(text || "").split(/\r?\n/).forEach(z => { akt.push(z); if (SZ.test(z)) { seiten.push(akt); akt = []; } });
  if (akt.some(z => /Koordinaten:/.test(z))) seiten.push(akt);
  const heute = K.berlinParts(now != null ? now : Date.now());
  return seiten.map(zs => {
    const km = zs.map(z => /Koordinaten:\s*(\d{1,3})\|(\d{1,3})/.exec(z)).find(Boolean);
    if (!km) return null;
    const sz = zs.map(z => SZ.exec(z)).find(Boolean);
    const tag = sz ? {y: +sz[3], mo: +sz[2], d: +sz[1]} : heute;
    const sp = zs.find(z => /^\s*Spieler:/.test(z));
    const t = {x: +km[1], y: +km[2]}, befehle = [];
    const ab = zs.findIndex(z => /Eigene Befehle/.test(z));
    (ab >= 0 ? zs.slice(ab + 1) : []).forEach(z => {
      const m = ANK.exec(z);
      if (!m) return;
      let ms;
      if (m[2]) ms = K.berlinToUtc(m[4] ? (m[4].length === 2 ? 2000 + +m[4] : +m[4]) : tag.y, +m[3], +m[2], +m[5], +m[6], +m[7], 0);
      else ms = K.berlinToUtc(tag.y, tag.mo, tag.d, +m[5], +m[6], +m[7], 0) + (m[1] === "morgen" ? 86400000 : 0);
      ms += m[8] ? +m[8].padEnd(3, "0") : 0;
      befehle.push({von: z.slice(0, m.index).trim(), arrivalMs: ms});
    });
    befehle.sort((a, b) => a.arrivalMs - b.arrivalMs);
    return {t, spieler: sp ? sp.replace(/^\s*Spieler:\s*/, "").trim() : "", befehle};
  }).filter(Boolean);
}
/** Laufende Angriffe aus der Befehlsübersicht (K.parseBefehle) je Ziel im Format der Dorfseiten. */
function seitenAusBefehle(befehle) {
  const m = new Map();
  (befehle || []).filter(b => b && b.nach && b.arrivalMs).forEach(b => {
    const k = koord(b.nach);
    if (!m.has(k)) m.set(k, {t: {x: b.nach.x, y: b.nach.y}, spieler: "", befehle: []});
    m.get(k).befehle.push({von: b.von ? (b.von.name ? b.von.name + " " : "") + koord(b.von) : "", arrivalMs: b.arrivalMs, ag: (b.units && b.units.snob) || 0});
  });
  return [...m.values()].map(s => Object.assign(s, {befehle: s.befehle.sort((a, b) => a.arrivalMs - b.arrivalMs)}));
}
/** Dorfseiten und Befehlsübersicht zusammenführen; derselbe Befehl (Ziel und Ankunft auf die ms) zählt einmal. */
function seitenZusammen(...listen) {
  const m = new Map();
  listen.flat().forEach(s => {
    const k = koord(s.t);
    if (!m.has(k)) { m.set(k, {t: s.t, spieler: s.spieler, befehle: s.befehle.slice()}); return; }
    const z = m.get(k), da = new Set(z.befehle.map(b => b.arrivalMs));
    s.befehle.forEach(b => { if (!da.has(b.arrivalMs)) z.befehle.push(b); });
    z.befehle.sort((a, b) => a.arrivalMs - b.arrivalMs);
  });
  return [...m.values()];
}
const befehlKey = (t, b) => koord(t) + "@" + b.arrivalMs;
/** Ziele um die Dorfseiten ergänzen: hat ein Ziel markierte Offs, kommt das erste AG nachOffMs nach der letzten an (vor jeder
    anderen Ankunftsangabe). keinOff: Schlüssel der Befehle, die keine Off sind. */
function zieleMitOffs(ziele, seiten, keinOff, cfg) {
  const c = einstellungen(cfg), aus = new Set(keinOff || []), m = new Map((ziele || []).map(z => [koord(z.t), Object.assign({}, z)]));
  (seiten || []).forEach(s => {
    // Laufende AGs (Befehle mit AG, nur aus der Befehlsübersicht erkennbar; Dennis 18.12.2026 07:18) zählen fürs Ziel mit und sind
    // keine Off. Neue AGs kommen hinter den letzten laufenden Befehl (Off oder AG).
    const ags = s.befehle.filter(b => b.ag > 0), offs = s.befehle.filter(b => !b.ag && !aus.has(befehlKey(s.t, b)));
    const z = m.get(koord(s.t)) || {t: s.t, ankunft: null};
    const zeiten = offs.concat(ags).map(b => b.arrivalMs);
    if (zeiten.length) Object.assign(z, {ankunft: Math.max(...zeiten) + c.nachOffMs, ausOffs: offs.length, laufendeAGs: ags.reduce((n, b) => n + b.ag, 0)});
    m.set(koord(s.t), z);
  });
  return [...m.values()];
}

/** Begleitschutz eines AG: n Äxte, fehlende Äxte durch LKav ersetzt, dann durch SKav (je 1 für 2 Äxte, also 50 LKav oder 50 SKav
    für 100 Äxte; Verhältnis SKav von Claude angenommen, wie LKav); zieht die Einheiten von av ab. */
function begleit(av, n) {
  const axe = Math.min(av.axe || 0, n), light = Math.min(av.light || 0, Math.ceil((n - axe) / 2));
  const heavy = Math.min(av.heavy || 0, Math.ceil(Math.max(0, n - axe - 2 * light) / 2));
  av.axe = (av.axe || 0) - axe; av.light = (av.light || 0) - light; av.heavy = (av.heavy || 0) - heavy;
  return {axe, light, heavy};
}

/**
 * Plan rechnen. eingabe {ziele (leseZiele), villages (leseDorfTruppen), world, now, cfg}.
 * Ergebnis {ziele: [{t, ankunft, offs, zuege: [[cmd]], ags, soll, erreicht, kandidaten, zuWenig}], befehle (nach Abschick),
 *           doerfer: [{…, zuege, frei, rest}], c}. cmd {von, nach, units, slow, sendMs, arrivalMs, nr, zug, begleitBH, knapp}.
 */
function planen(eingabe) {
  const c = einstellungen(eingabe.cfg), world = eingabe.world || K.WORLD_DEFAULT, pop = world.pop || K.POP, n = MODI[c.modus];
  const ab = (eingabe.now != null ? eingabe.now : Date.now()) + c.vorlaufMin * 60000;
  const laufMs = (v, t) => K.travelS(world, "snob", K.dist(v, t)) * 1000;
  const doerfer = agDoerfer(eingabe.villages).map(d => Object.assign(d, {zuege: Math.floor(d.ags / n), frei: Math.floor(d.ags / n), rest: d.ags % n, av: Object.assign({}, d.truppen)}));
  const zuegeJe = Math.ceil(c.agsJeZiel / n);
  const ziele = (eingabe.ziele || []).filter(z => z.ankunft != null).map(z => ({t: z.t, ankunft: z.ankunft, offs: z.ausOffs || 0, laufend: z.laufendeAGs || 0, zuege: [], ags: 0, soll: zuegeJe * n}));
  ziele.forEach(z => { z.kandidaten = doerfer.filter(d => d.zuege > 0 && z.ankunft - laufMs(d, z.t) >= ab); });
  const zugDazu = (d, z) => {
    d.frei--;
    const lauf = laufMs(d, z.t), zug = [];
    for (let i = 0; i < n; i++) {
      const esc = begleit(d.av, c.begleitAxt), units = Object.fromEntries(K.UNITS.map(u => [u, esc[u] || 0]));
      units.snob = 1;
      const bh = K.UNITS.filter(u => u !== "snob").reduce((s, u) => s + units[u] * pop[u], 0);
      zug.push({von: {x: d.x, y: d.y, name: d.name}, nach: z.t, units, slow: K.langsamste(units, world), laufMs: lauf, begleitBH: bh, knapp: esc.axe + 2 * esc.light + 2 * esc.heavy < c.begleitAxt});
    }
    z.zuege.push(zug); z.ags += n;
  };
  ziele.slice().sort((a, b) => b.offs - a.offs || a.kandidaten.length - b.kandidaten.length || a.ankunft - b.ankunft).forEach(z => {
    const brauche = Math.ceil(Math.max(0, c.agsJeZiel - z.laufend) / n), frei = z.kandidaten.filter(d => d.frei > 0);
    if (!brauche) return;                                              // laufende AGs reichen schon
    if (frei.length < brauche) { z.zuWenig = true; z.erreicht = false; return; }   // nur ganz belegen, halbe Trains adeln nicht
    frei.sort((a, b) => K.dist(a, z.t) - K.dist(b, z.t)).slice(0, brauche).forEach(d => zugDazu(d, z));
  });
  // AG-Spam (Dennis 18.12.2026 06:10): alle übrigen Trains so früh wie möglich hinter die letzte Off, auch über agsJeZiel hinaus
  // bis spamMax je Ziel; je Ziel höchstens ein Train je Dorf. Belegte Ziele zuerst, sonst das früheste Abschicken.
  if (c.spam) for (;;) {
    let best = null;
    doerfer.filter(d => d.frei > 0).forEach(d => ziele.forEach(z => {
      if (z.laufend + z.ags + n > c.spamMax || z.zuege.some(zg => zg[0].von.x === d.x && zg[0].von.y === d.y)) return;
      const send = z.ankunft - laufMs(d, z.t);
      if (send < ab) return;
      const key = [z.ags + z.laufend > 0 ? 0 : 1, send];
      if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) best = {d, z, key};
    }));
    if (!best) break;
    zugDazu(best.d, best.z); best.z.spam = (best.z.spam || 0) + n;
  }
  // Ankunft: Züge in Abschick-Reihenfolge, innerhalb des Zugs nacheinander, je abstandMs
  ziele.forEach(z => {
    let k = 0;
    z.zuege.sort((a, b) => b[0].laufMs - a[0].laufMs).forEach((zug, zi) => zug.forEach((b, i) => {
      b.arrivalMs = z.ankunft + k++ * c.abstandMs; b.sendMs = b.arrivalMs - b.laufMs; b.nr = i + 1; b.zug = zi + 1;
    }));
    z.erreicht = z.laufend + z.ags >= c.agsJeZiel;
  });
  if (c.offSplit) doerfer.forEach(d => {          // Off-Truppen gleichmäßig auf die AGs des Dorfs
    const cmds = ziele.flatMap(z => z.zuege.flat()).filter(b => b.von.x === d.x && b.von.y === d.y).sort((a, b) => a.arrivalMs - b.arrivalMs);
    if (!cmds.length) return;
    cmds.forEach(b => { OFF_SPLIT.forEach(u => { b.units[u] = 0; }); });
    (d.deff ? ["heavy"] : OFF_SPLIT).forEach(u => {
      const n = d.truppen[u] || 0, je = Math.floor(n / cmds.length);
      cmds.forEach((b, i) => { b.units[u] = je + (i < n % cmds.length ? 1 : 0); });
    });
    cmds.forEach(b => {
      b.begleitBH = K.UNITS.filter(u => u !== "snob").reduce((s, u) => s + b.units[u] * pop[u], 0);
      b.knapp = b.units.axe + 2 * b.units.light + 2 * b.units.heavy + 2 * b.units.marcher < c.begleitAxt;
      b.slow = K.langsamste(b.units, world); b.split = true;
    });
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

const api = {MODI, STANDARD, GRENZEN, DSU_AG, einstellungen, begleit, parseZeit, leseZiele, leseDorfseiten, seitenAusBefehle, seitenZusammen, befehlKey, zieleMitOffs, agDoerfer, planen, exportDSU, exportWB};
if (node) module.exports = api;
else root.AG = api;
})(typeof window !== "undefined" ? window : globalThis);
