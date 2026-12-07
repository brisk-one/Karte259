/* DS Ultimate Boosteranpasser (Wunsch Dennis 07.12.2026 21:33): einen Plan aus DS-Ultimate mit geplanten Unterstützungen
   einlesen und alle Unterstützungen an die kürzere Laufzeit anpassen, wenn der Stammesskill „Freundschaft“ (1 bis 20 %) oder
   das „Banner der Bedrängnis“ (10, 20 oder 30 %) aktiv ist. Beide sind nicht stapelbar: entweder das eine oder das andere.

   Spielregel (InnoGames-Hilfe, Tribe Skills und Unit Items, geprüft 07.12.2026): eintreffende Unterstützung, die abgeschickt
   wird, während der Effekt aktiv ist, läuft n % schneller; schon laufende Unterstützung bleibt, wie sie ist. Beide Effekte
   wirken 48 Stunden ab dem Aktivieren. Das Banner gilt laut Hilfe nur für ein Dorf, die Freundschaft für die Dörfer des Spielers.

   Rechnung wie DS-Ultimate (ds-ultimatev2, AttackListItem::calcSend): Laufzeit = round(Minuten je Feld × 60 × Entfernung
   / (1 + support_boost + tribe_skill)) Sekunden, Abschick = Ankunft − Laufzeit. DS-Ultimate liest beide Felder beim
   JSON-Import und rechnet die Abschickzeit selbst; der Anpasser setzt deshalb nur diese Felder, die Ankunft bleibt fest.
   Großes Belagerungsdorf (Bonus 11 bis 21): Entfernung immer 15 Felder, Späher 3 (wie DS-Ultimate).

   Wann ein Befehl den Boost bekommt (Umsetzung Claude, Code-Ebene): nur Unterstützungen (Symbole 0, 1, 7, 46) auf
   ausgewählte Zieldörfer. Die neue Abschickzeit muss im Wirkzeitraum liegen (Aktivierung bis Aktivierung plus 48 h), sonst
   wird sie ohne Boost abgeschickt. Liegt die neue Zeit außerhalb, die alte aber innerhalb, ist die Ankunft nicht genau zu
   treffen (Konflikt): der Befehl bleibt ohne Boost und wird gemeldet.
   Ohne DOM, im Browser window.Booster (braucht window.Angriff), in Node module.exports. */
(function (root) {
"use strict";
const node = typeof module !== "undefined" && module.exports;
const K = node ? require("./angriff-core.js") : root.Angriff;

/** DS-Ultimate-Symbole der Unterstützungen (ds-ultimatev2, attackPlannerTypeIconsGrouped „defensive“). */
const SUPPORT_TYPES = {0: "Unterstützung", 1: "Stehende Unterstützung", 7: "Schnelle Unterstützung", 46: "Fake-Unterstützung"};
/** Stufen wie in DS-Ultimate: Freundschaft 1 bis 20 % (Feld tribe_skill), Banner 10, 20, 30 % (Feld support_boost). */
const FREUNDSCHAFT = Array.from({length: 20}, (_, i) => i + 1);
const BANNER = [10, 20, 30];
const EFFEKTE = {
  freundschaft: {feld: "tribe_skill", name: "Freundschaft", stufen: FREUNDSCHAFT},
  banner: {feld: "support_boost", name: "Banner der Bedrängnis", stufen: BANNER},
};
const DAUER_MS = 48 * 3600000;

const istUnterstuetzung = it => it != null && Object.prototype.hasOwnProperty.call(SUPPORT_TYPES, it.type);
const zahl = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : 0; };

/**
 * Gewählter Effekt aus {freundschaft: Prozent, banner: Prozent}; 0 oder leer heißt aus.
 * Ergebnis null (kein Effekt), {art, feld, prozent, wert} oder {fehler} (beide gewählt, Stufe ungültig).
 */
function effekt(wahl) {
  const w = wahl || {};
  const an = Object.keys(EFFEKTE).filter(a => zahl(w[a]) > 0);
  if (!an.length) return null;
  if (an.length > 1) return {fehler: "Freundschaft und Banner sind nicht stapelbar: nur eines wählen"};
  const art = an[0], p = Math.round(zahl(w[art]));
  if (!EFFEKTE[art].stufen.includes(p)) return {fehler: EFFEKTE[art].name + ": Stufe " + p + " % gibt es nicht"};
  return {art, feld: EFFEKTE[art].feld, prozent: p, wert: p / 100};
}

/** Entfernung wie DS-Ultimate (calcDistance), mit großem Belagerungsdorf. von und nach: {x, y, b}. */
function entfernung(von, nach, slow) {
  if (nach.b >= 11 && nach.b <= 21) return slow === "spy" ? 3 : 15;
  return Math.sqrt(Math.pow(von.x - nach.x, 2) + Math.pow(von.y - nach.y, 2));
}
/** Laufzeit in Sekunden wie DS-Ultimate: round(Minuten je Feld × 60 × Entfernung / (1 + Boost)). */
function laufzeitS(world, slow, d, boost) {
  return Math.round((world.speed[slow] * 60) * d / (1 + (boost || 0)));
}

/**
 * Plan lesen: nur der JSON-Export von DS-Ultimate, denn nur er trägt die Boost-Felder (Workbench-Zeilen kennen sie nicht,
 * DS-Ultimate würde die Abschickzeit dort ohne Boost rechnen). Ergebnis {items, fehler, kopf} mit items wie Angriff.parsePlan
 * (roh: der eingelesene Befehl) und kopf: die Felder außerhalb von items (title, uvMode, world, twWorld).
 */
function planLesen(text) {
  const s = String(text || "").trim();
  if (!s) return {items: [], fehler: [], kopf: null};
  if (s[0] !== "{" && s[0] !== "[")
    return {items: [], fehler: ["Bitte den JSON-Export von DS-Ultimate einfügen („Export“, Text für den Import). Workbench-Zeilen können keinen Boost tragen."], kopf: null};
  const p = K.parsePlan(s);
  let kopf = null;
  try {
    const d = JSON.parse(s);
    kopf = Array.isArray(d) ? {} : Object.fromEntries(Object.entries(d).filter(([k]) => k !== "items"));
  } catch (e) { kopf = null; }
  return {items: p.items, fehler: p.fehler, kopf};
}

/** Zieldörfer der Unterstützungen eines Plans: [{id, anzahl}], nach Zahl der Unterstützungen, dann Dorf-ID. */
function zielDoerfer(items) {
  const n = new Map();
  items.filter(istUnterstuetzung).forEach(it => n.set(it.destination, (n.get(it.destination) || 0) + 1));
  return [...n].map(([id, anzahl]) => ({id, anzahl})).sort((a, b) => b.anzahl - a.anzahl || a.id - b.id);
}

/**
 * Alle Befehle des Plans neu bewerten.
 * opt: {items (planLesen), world (Angriff.makeWorld), lage(id) → {x, y, b} oder null, wahl: {freundschaft, banner},
 *       ab: Aktivierung in ms, aus: Set der Zieldorf-IDs, auf die der Effekt nicht wirkt (leer: alle), now}
 * Ergebnis {effekt, ab, bis, zeilen, zahl}. Je Befehl eine Zeile {it, unterst, typ, d, slow, ankunft, alt, neu, status, vorbei}
 * mit alt/neu = {tribe_skill, support_boost, lauf (s), send (ms)}; ohne Lage (Dorf nicht in den Weltdaten) lauf und send null.
 * status (nur Unterstützungen): schneller, gleich (Plan hatte den Boost schon), ohneEffekt, nichtGewaehlt, vorAktivierung,
 * nachAblauf, konflikt, ohneLage (Boost gesetzt, Zeiten nicht prüfbar). Andere Befehle: andere, unverändert.
 */
function anpassen(opt) {
  const o = opt || {}, items = o.items || [], W = o.world || K.makeWorld();
  const e = effekt(o.wahl);
  const ab = Number.isFinite(o.ab) ? o.ab : (Number.isFinite(o.now) ? o.now : Date.now());
  const bis = ab + DAUER_MS, now = Number.isFinite(o.now) ? o.now : Date.now();
  const aus = o.aus instanceof Set ? o.aus : new Set(o.aus || []);
  const lage = typeof o.lage === "function" ? o.lage : () => null;
  const imFenster = t => t >= ab && t <= bis;
  const zeilen = items.map(it => {
    const roh = it.roh || {};
    const alt = {tribe_skill: zahl(roh.tribe_skill), support_boost: zahl(roh.support_boost)};
    const von = lage(it.source), nach = lage(it.destination);
    const d = von && nach ? entfernung(von, nach, it.slow) : null;
    const zeit = b => {
      if (d == null || !(W.speed[it.slow] > 0)) return {lauf: null, send: null};
      const lauf = laufzeitS(W, it.slow, d, b.tribe_skill + b.support_boost);
      return {lauf, send: it.arrivalMs - lauf * 1000};
    };
    Object.assign(alt, zeit(alt));
    const z = {it, unterst: istUnterstuetzung(it), typ: SUPPORT_TYPES[it.type] || null, d, slow: it.slow, ankunft: it.arrivalMs, alt};
    if (!z.unterst) {
      z.neu = Object.assign({}, alt); z.status = "andere";
    } else {
      const ohne = {tribe_skill: 0, support_boost: 0}, mit = Object.assign({}, ohne);
      if (e && !e.fehler) mit[e.feld] = e.wert;
      const tOhne = zeit(ohne), tMit = zeit(mit);
      let boost = ohne, status;
      if (!e || e.fehler) status = "ohneEffekt";
      else if (aus.has(it.destination)) status = "nichtGewaehlt";
      else if (tMit.send == null) { boost = mit; status = "ohneLage"; }
      else if (imFenster(tMit.send)) { boost = mit; status = alt.tribe_skill === mit.tribe_skill && alt.support_boost === mit.support_boost ? "gleich" : "schneller"; }
      else if (!imFenster(tOhne.send)) status = tMit.send < ab ? "vorAktivierung" : "nachAblauf";
      else status = "konflikt";
      z.neu = Object.assign({}, boost, boost === mit ? tMit : tOhne);
      z.status = status;
    }
    z.vorbei = z.neu.send != null && z.neu.send < now;
    z.geaendert = z.alt.tribe_skill !== z.neu.tribe_skill || z.alt.support_boost !== z.neu.support_boost;
    return z;
  });
  const u = zeilen.filter(z => z.unterst), anz = st => u.filter(z => z.status === st).length;
  const spaeter = u.filter(z => z.alt.send != null && z.neu.send != null).map(z => z.neu.send - z.alt.send);
  const zahl_ = {befehle: zeilen.length, unterst: u.length, andere: zeilen.length - u.length,
    schneller: anz("schneller") + anz("gleich") + anz("ohneLage"), geaendert: u.filter(z => z.geaendert).length,
    vorAktivierung: anz("vorAktivierung"), nachAblauf: anz("nachAblauf"), konflikt: anz("konflikt"), nichtGewaehlt: anz("nichtGewaehlt"),
    ohneLage: anz("ohneLage"), vorbei: u.filter(z => z.vorbei).length,
    spaeterMaxMs: spaeter.length ? Math.max(...spaeter) : 0};
  return {effekt: e, ab, bis, zeilen, zahl: zahl_};
}

/** Exportreihenfolge: nach neuer Abschickzeit (Dennis: Exporte für DS-Ultimate immer nach Abschickzeit), ohne bekannte
    Abschickzeit nach Ankunft; stabil. */
function nachAbschick(zeilen) {
  const k = z => z.neu.send != null ? z.neu.send : z.ankunft;
  return zeilen.map((z, i) => ({z, i})).sort((a, b) => k(a.z) - k(b.z) || a.z.ankunft - b.z.ankunft || a.i - b.i).map(x => x.z);
}

/**
 * JSON für den Import in DS-Ultimate: Kopf wie eingelesen (fehlende Felder wie Angriff.toDSU), jeder Befehl unverändert,
 * nur bei Unterstützungen tribe_skill und support_boost neu. Ergebnis {text, n}.
 */
function exportDSU(erg, kopf) {
  const k = Object.assign({title: null, uvMode: 0}, kopf || {});
  if (!k.world) k.world = k.twWorld || "de259";
  if (!k.twWorld) k.twWorld = k.world;
  const items = nachAbschick(erg.zeilen).map(z => {
    const r = Object.assign({}, z.it.roh);
    if (z.unterst) { r.tribe_skill = z.neu.tribe_skill; r.support_boost = z.neu.support_boost; }
    return r;
  });
  return {text: JSON.stringify(Object.assign(k, {items})), n: items.length};
}

/** Dauer h:mm:ss. */
function fmtDauer(ms) {
  const s = Math.round(Math.abs(ms) / 1000);
  return Math.floor(s / 3600) + ":" + String(Math.floor(s / 60) % 60).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

const api = {SUPPORT_TYPES, FREUNDSCHAFT, BANNER, EFFEKTE, DAUER_MS, istUnterstuetzung, effekt, entfernung, laufzeitS, planLesen,
             zielDoerfer, anpassen, nachAbschick, exportDSU, fmtDauer};
if (node) module.exports = api;
else root.Booster = api;
})(typeof window !== "undefined" ? window : globalThis);
