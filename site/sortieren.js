/* Dörfer sortieren (Wunsch Dennis 12.11.2026): Truppenübersicht einfügen, jedes Dorf nach den Truppen, die zum Dorf
   gehören, als Off, Deff oder noch nicht zugeordnet einordnen, Listen als Koordinaten zum Kopieren.

   Truppen des Dorfs (Dennis 18:38, an seiner echten Übersicht geprüft 18:50): Ansicht „Alle“, Zeilen „eigene“ +
   „auswärts“ + „unterwegs“. Die Zeile „insgesamt“ ist im Dorf + auswärts + unterwegs und enthält damit auch fremde
   Unterstützung, die im Dorf steht (sonst zählt eine Deff im Stapeldorf doppelt). Sie dient nur als Ende eines Dorfs und
   zur Probe. Ansichten mit einer Zeile je Dorf („Eigene“, „Im Dorf“ …) werden abgelehnt.

   Einordnung (Standard, auf der Seite änderbar; 18:50 nach Dennis' Deff-Dörfern mit LKav und Katapulten):
   - Speer bis raubzug gelten als Raubzug-Speer und zählen nicht.
   - Kern Off: Axt, Rammen. Kern Deff: übrige Speer, Schwert, Bogen. Hat der größere Kern mindestens min_bh, bekommt seine
     Seite auch die Begleiter LKav, berittene Bogen, Katapulte und SKav (Deff-Dörfer mit LKav und Katapulten). Sonst
     zählen LKav, berittene Bogen, Katapulte zu Off und SKav zu Deff (LKav-Dorf mit 5 Schwert bleibt Off).
     Späher, Paladin, Adelsgeschlechter und Miliz zählen nicht.
   - Unter min_bh zusammen: noch nicht zugeordnet. Hat die stärkere Seite weniger als anteil Prozent: gemischt, ebenfalls
     noch nicht zugeordnet.
   Ohne DOM, im Browser window.Sortieren (braucht window.Angriff aus angriff-core.js), in Node module.exports. */
(function (root) {
"use strict";
const K = typeof module !== "undefined" && module.exports ? require("./angriff-core.js") : root.Angriff;

const STANDARD = {raubzug: 1000, min_bh: 500, anteil: 67};
const GRENZEN = {raubzug: [0, 100000], min_bh: [0, 100000], anteil: [50, 100]};
const OFF_KERN = ["axe", "ram"], DEFF_KERN = ["sword", "archer"];          // Speer getrennt (Raubzug-Speer)
const BEGLEIT_OFF = ["light", "marcher", "catapult"], BEGLEIT_DEFF = ["heavy"];
const ART_NAME = {off: "Off", deff: "Deff", offen: "Noch nicht zugeordnet"};   // Bezeichnung Dennis 12.11.2026 15:25

/** Einstellungen auf erlaubte Ganzzahlen bringen, fehlende Werte aus dem Standard. */
function einstellungen(cfg) {
  const c = Object.assign({}, STANDARD);
  Object.keys(STANDARD).forEach(k => {
    const v = cfg && cfg[k] != null && cfg[k] !== "" ? Math.round(+cfg[k]) : NaN;
    if (Number.isFinite(v)) c[k] = Math.min(GRENZEN[k][1], Math.max(GRENZEN[k][0], v));
  });
  return c;
}

/**
 * Einordnung eines Dorfes nach seinen Einheiten.
 * @returns {{art: "off"|"deff"|"offen", offBH, deffBH, raubzug, begleitZu: "off"|"deff"|"eigen", grund}}
 */
function einordnen(units, cfg, pop) {
  const c = einstellungen(cfg), P = pop || K.POP, u = k => Math.max(0, +(units && units[k]) || 0);
  const bh = liste => liste.reduce((s, k) => s + u(k) * P[k], 0);
  const raubzug = Math.min(u("spear"), c.raubzug);
  const offKern = bh(OFF_KERN), deffKern = (u("spear") - raubzug) * P.spear + bh(DEFF_KERN);
  const bOff = bh(BEGLEIT_OFF), bDeff = bh(BEGLEIT_DEFF);
  // Begleiter folgen dem größeren Kern, wenn der mindestens min_bh hat; sonst zählen sie zu ihrer eigenen Seite
  const begleitZu = offKern !== deffKern && Math.max(offKern, deffKern) >= Math.max(1, c.min_bh) ? (offKern > deffKern ? "off" : "deff") : "eigen";
  const offBH = Math.round(offKern + (begleitZu === "off" ? bOff + bDeff : begleitZu === "eigen" ? bOff : 0));
  const deffBH = Math.round(deffKern + (begleitZu === "deff" ? bOff + bDeff : begleitZu === "eigen" ? bDeff : 0));
  const summe = offBH + deffBH;
  const r = {offBH, deffBH, raubzug, begleitZu, grund: ""};
  if (summe < c.min_bh || summe === 0) {
    r.art = "offen";
    if (summe === 0) r.grund = raubzug > 0 ? "nur Raubzug-Speer" : "keine Truppen";
    else r.grund = "zu wenig Truppen";
    return r;
  }
  const off = offBH >= deffBH, staerker = off ? offBH : deffBH;
  if (staerker * 100 < c.anteil * summe) {
    r.art = "offen";
    r.grund = "gemischt";
    return r;
  }
  r.art = off ? "off" : "deff";
  return r;
}

/** Anteil der Off-Seite in Prozent, gerundet; null ohne Truppen. */
const offAnteil = e => e.offBH + e.deffBH > 0 ? Math.round(100 * e.offBH / (e.offBH + e.deffBH)) : null;

const nachName = (a, b) => a.name.localeCompare(b.name, "de", {numeric: true, sensitivity: "base"}) || a.x - b.x || a.y - b.y;

/* ---------- Truppenübersicht, Ansicht „Alle“ ---------- */
const KOORD = /\((\d{1,3})\|(\d{1,3})\)\s*K(\d{1,2})/;
const NUM = /^(\d{1,3}(?:\.\d{3})+|\d+)$/;
const ANSICHT = {"": "Eigene", im: "Im Dorf", "auswärts": "Auswärts", unterwegs: "Unterwegs", verteidigung: "Verteidigung",
                 "unterstützungen": "Unterstützungen", insgesamt: "Insgesamt"};
const ZUM_DORF = ["eigene", "auswärts", "unterwegs"];

/** Bezeichnung (erstes Wort vor den Zahlen, klein) und Zahlen einer Zeile. */
function zeile(rest) {
  let label = "";
  const nums = [];
  String(rest).split(/\s+/).filter(Boolean).forEach(t => {
    if (NUM.test(t)) nums.push(+t.replace(/\./g, ""));
    else if (!nums.length && !label) label = t.toLowerCase();
  });
  return {label, nums};
}

/**
 * Liest je Dorf die Truppen, die zum Dorf gehören: eigene + auswärts + unterwegs. Ein Dorf beginnt mit der Zeile mit
 * Koordinaten (Bezeichnung „eigene“) und endet mit der Zeile „insgesamt“. Die Spalte Miliz darf fehlen.
 * @returns {{villages, errors, warnings}} je Dorf {name, x, y, k, line, units, fremd, eigene (Zeile „eigene“: im Dorf, sendbar)}
 */
function leseDorfTruppen(text, columns) {
  columns = columns || K.OVERVIEW_COLUMNS;
  const noetig = columns.filter(c => c !== "militia").length;
  const villages = [], errors = [], warnings = [], seen = new Set(), ohne = [], probe = [];
  let dorf = null, erwartet = null, einzeilig = 0, ansicht = "";
  const leer = () => Object.fromEntries(K.UNITS.map(u => [u, 0]));
  const zuUnits = nums => { const u = leer(); columns.forEach((c, j) => { if (c in u && j < nums.length) u[c] = nums[j]; }); return u; };
  const abschluss = () => { if (dorf && dorf.zeilen.eigene) ohne.push(dorf.v.name || dorf.v.x + "|" + dorf.v.y); dorf = null; };
  const zeileMerken = (z, nr) => {
    if (z.nums.length < noetig) { errors.push("Zeile " + nr + ": " + z.nums.length + " Zahlen, erwartet " + noetig + " (" + dorf.v.name + ")"); dorf.kaputt = true; return; }
    dorf.zeilen[z.label] = zuUnits(z.nums);
  };
  const fertig = (insg, nr) => {
    const d = dorf;
    dorf = null;
    if (d.kaputt) return;
    if (!d.zeilen.eigene) return;
    const units = leer();
    ZUM_DORF.forEach(l => { const z = d.zeilen[l]; if (z) K.UNITS.forEach(u => { units[u] += z[u]; }); });
    // Probe: die Truppen des Dorfs stecken in „insgesamt“ (dort zusätzlich fremde Unterstützung im Dorf)
    if (insg && K.UNITS.some(u => units[u] > insg[u])) probe.push(d.v.name);
    const key = d.v.x * 1000 + d.v.y;
    if (seen.has(key)) { warnings.push("Zeile " + nr + ": Dorf " + d.v.x + "|" + d.v.y + " doppelt, nur das erste zählt"); return; }
    seen.add(key);
    const fremd = insg ? K.UNITS.reduce((s, u) => s + Math.max(0, insg[u] - units[u]), 0) : 0;
    // eigene: was davon gerade im Dorf steht und abgeschickt werden kann (Deffplaner, Dennis 14.11.2026 04:46)
    villages.push(Object.assign(d.v, {units, fremd, eigene: Object.assign(leer(), d.zeilen.eigene)}));
  };
  String(text || "").split(/\r?\n/).forEach((line, i) => {
    const nr = i + 1;
    const d = line.match(/^\s*Dorf \((\d+)\)/);
    if (d) erwartet = +d[1];
    const m = line.match(KOORD);
    if (m) {
      abschluss();
      const v = {name: line.slice(0, m.index).trim(), x: +m[1], y: +m[2], k: +m[3], line: nr};
      const z = zeile(line.slice(m.index + m[0].length));
      if (z.nums.length && z.label !== "eigene") {       // eine Zeile je Dorf: Ansicht „Eigene“, „Im Dorf“ …
        einzeilig++;
        if (!ansicht) ansicht = ANSICHT[z.label] || z.label;
        return;
      }
      dorf = {v, zeilen: {}, kaputt: false};
      if (z.nums.length) zeileMerken(z, nr);             // ohne Zahlen: Kopfzeile des aktiven Dorfs oder Zahlen folgen
      return;
    }
    if (!dorf) return;
    const z = zeile(line);
    if (!z.nums.length) return;                          // Menüzeilen wie „Eigene“ ohne Zahlen
    if (ZUM_DORF.includes(z.label)) zeileMerken(z, nr);
    else if (z.label === "insgesamt") fertig(z.nums.length >= noetig ? zuUnits(z.nums) : null, nr);
  });
  abschluss();
  if (einzeilig) {
    errors.push("Ansicht „" + ansicht + "“ erkannt (" + einzeilig + (einzeilig === 1 ? " Dorf" : " Dörfer") +
                "): sie zeigt nicht alle Truppen, die zum Dorf gehören. Bitte Ansicht „Alle“ einfügen.");
  }
  if (ohne.length) {
    warnings.push("Ohne Zeile „insgesamt“, nicht gelesen: " + ohne.slice(0, 5).join(", ") + (ohne.length > 5 ? " und " + (ohne.length - 5) + " weitere" : ""));
  }
  if (probe.length) {
    warnings.push("Mehr Truppen als in „insgesamt“, bitte prüfen: " + probe.slice(0, 5).join(", ") + (probe.length > 5 ? " und " + (probe.length - 5) + " weitere" : ""));
  }
  if (erwartet != null && erwartet !== villages.length && villages.length) {
    warnings.push("Übersicht nennt " + erwartet + " Dörfer, gelesen " + villages.length +
                  (erwartet > villages.length ? " (weitere Seiten? „Dörfer pro Seite“ hochstellen)" : ""));
  }
  if (!villages.length && !errors.length) errors.push("Keine Dörfer erkannt. Erwartet wird die Truppenübersicht, Ansicht „Alle“.");
  return {villages, errors, warnings};
}

/**
 * Truppenübersicht lesen und einordnen.
 * @returns {{off, deff, offen, gelesen, errors, warnings}} Listen nach Dorfname sortiert, je Dorf {name, x, y, k, units, fremd, e}
 */
function sortieren(text, cfg, columns, pop) {
  const r = leseDorfTruppen(text, columns);
  const aus = {off: [], deff: [], offen: [], gelesen: r.villages.length, errors: r.errors, warnings: r.warnings};
  r.villages.forEach(v => {
    const e = einordnen(v.units, cfg, pop);
    aus[e.art].push(Object.assign({}, v, {e}));
  });
  ["off", "deff", "offen"].forEach(a => aus[a].sort(nachName));
  return aus;
}

/** Koordinaten mit Leerzeichen getrennt, wie im Feld „Koordinaten hinzufügen“ der Gruppenverwaltung im Spiel. */
const koordText = liste => liste.map(v => v.x + "|" + v.y).join(" ");

/* ---------- Nach Koordinate filtern (Wunsch Dennis 23.12.2026 13:29) ----------
   Nur Dörfer oberhalb oder unterhalb einer y-Koordinate bzw. links oder rechts einer x-Koordinate. Oberhalb heißt wie auf der
   Karte kleineres y, links kleineres x. Die Grenze selbst zählt bei oberhalb und links mit (Dennis 13:30), so teilen
   oberhalb/unterhalb und links/rechts die Dörfer ohne Lücke und ohne Doppelte. */
const RICHTUNG = {oben: ["y", -1, true], unten: ["y", 1, false], links: ["x", -1, true], rechts: ["x", 1, false]};

/** Dörfer jenseits der Grenze, nach Koordinate sortiert (die Achse der Grenze zuerst, nahe der Grenze oben); ohne gültige Grenze null. */
function nachKoord(doerfer, richtung, wert) {
  const r = RICHTUNG[richtung], w = wert === "" || wert == null ? NaN : Math.round(+wert);
  if (!r || !Number.isFinite(w)) return null;
  const [a, sg, mit] = r, b = a === "x" ? "y" : "x";
  return doerfer.filter(v => mit ? sg * (v[a] - w) >= 0 : sg * (v[a] - w) > 0)
    .sort((p, q) => sg * (p[a] - q[a]) || p[b] - q[b]);
}

/** Koordinaten eine pro Zeile. */
const koordZeilen = liste => liste.map(v => v.x + "|" + v.y).join("\n");

const api = {STANDARD, GRENZEN, ART_NAME, OFF_KERN, DEFF_KERN, BEGLEIT_OFF, BEGLEIT_DEFF, einstellungen, einordnen, offAnteil,
             leseDorfTruppen, sortieren, koordText,
             RICHTUNG, nachKoord, koordZeilen};
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.Sortieren = api;
})(typeof window !== "undefined" ? window : globalThis);
