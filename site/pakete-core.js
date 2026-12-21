/* Deffpakete (Wunsch Dennis 20.12.2026 18:43): Truppenübersicht „Unterstützungen“ eines Spielers einlesen und je unterstütztem
   Zieldorf zählen, wie viele Deffpakete der Account dort stehen hat. Zweck: Den Spieler adeln und danach die Pakete ersetzen,
   die beim Adeln wegfallen.

   Eingabe: Strg+A, Strg+C der Ansicht Übersichten › Truppen › Unterstützungen. Unter jedem eigenen Dorf („… im Dorf“) stehen die
   Unterstützungen, die dieses Dorf losgeschickt hat: Ziel, Entfernung, Einheiten (Speer, Schwert, Axt, Bogen, Späher, …).
   Paket (Dennis): 126 Speer, 200 Schwert, 170 Bogen, 2 Späher. Angeschlagene Pakete (nach Angriffen auf das Ziel) zählen
   anteilig: je Zeile Mittel aus Speer/126, Schwert/200, Bogen/170, gerundet auf ganze Pakete (Claude, Code-Ebene).
   Ziele, die selbst Dörfer des Spielers sind (kein Besitzer in Klammern hinter den Koordinaten), werden beim Adeln mitgenommen und standardmäßig nicht gezählt.
   Ohne DOM, im Browser window.Pakete, in Node module.exports. */
(function (root) {
"use strict";
const PAKET = {spear: 126, sword: 200, archer: 170, spy: 2};
// Spalten der Übersicht (Welt 259, mit Bogen): Speer, Schwert, Axt, Bogen, Späher, LKav, BBogen, SKav, Ramme, Kata, Paladin, AG
const SPALTEN = ["spear", "sword", "axe", "archer", "spy", "light", "marcher", "heavy", "ram", "catapult", "knight", "snob"];
const KOORD = /\((\d{1,3})\|(\d{1,3})\)\s*K\d+/;
const koord = d => d.x + "|" + d.y;

/** Pakete in einer Unterstützung: Mittel der drei Deff-Einheiten im Paketverhältnis, gerundet. */
function paketeIn(u) {
  const anteil = ((u.spear || 0) / PAKET.spear + (u.sword || 0) / PAKET.sword + (u.archer || 0) / PAKET.archer) / 3;
  return {anteil, pakete: Math.round(anteil)};
}

/** Zeile zerlegen: Name/Ziel vor den Koordinaten, Besitzer in Klammern dahinter, Zahlen danach. */
function zeile(z) {
  const m = KOORD.exec(z);
  if (!m) return null;
  const vor = z.slice(0, m.index).trim(), nach = z.slice(m.index + m[0].length);
  const teile = nach.split("\t"), kopf = teile.shift().trim();
  const besitzer = (/^\((.*)\)$/.exec(kopf) || [])[1] || "";
  return {name: vor, x: +m[1], y: +m[2], besitzer, felder: teile.map(s => s.trim())};
}

/**
 * Übersicht lesen. Ergebnis {quellen: [{x, y, name}], ziele: [{t, name, besitzer, eigen, pakete, anteil, truppen, von: [...]}],
 * fehler: [Zeilen]}; quellen[].drin: Herkunftsdorf im Bereich. ziele nach Paketen absteigend.
 */
function imBereich(d, b) {
  const g = k => b && b[k] !== "" && b[k] != null && Number.isFinite(+b[k]) ? +b[k] : null;
  const [a, z, c, e] = ["xMin", "xMax", "yMin", "yMax"].map(g);
  return (a == null || d.x >= a) && (z == null || d.x <= z) && (c == null || d.y >= c) && (e == null || d.y <= e);
}
/** bereich (optional, Dennis 21.12.2026 11:42): {xMin, xMax, yMin, yMax}, leer = offen; zählt nur Unterstützungen aus
    Herkunftsdörfern im Bereich, also aus den Dörfern, die geadelt werden sollen. Eigene Dörfer erkennt die Seite weiter aus allen. */
function lesen(text, bereich) {
  const zeilen = String(text || "").split(/\r?\n/), quellen = [], m = new Map(), fehler = [];
  let quelle = null, imTeil = false;
  zeilen.forEach(roh => {
    if (/^\s*Dorf \(\d+\)\s*\tEntfernung/.test(roh)) { imTeil = true; return; }
    if (!imTeil) return;
    if (/alle auswählen|Dörfer pro Seite/.test(roh)) { imTeil = false; return; }
    const z = zeile(roh);
    if (!z) return;
    if (z.felder[0] === "im Dorf") { quelle = {x: z.x, y: z.y, name: z.name, drin: imBereich(z, bereich)}; quellen.push(quelle); return; }
    if (!quelle) return;
    const zahlen = z.felder.filter(f => f !== "").map(Number);
    if (zahlen.length < 1 + SPALTEN.length || zahlen.some(n => !Number.isFinite(n))) { fehler.push(roh.trim().slice(0, 60)); return; }
    if (!quelle.drin) return;
    const u = {};
    SPALTEN.forEach((s, i) => { u[s] = zahlen[1 + i]; });
    const k = koord(z);
    if (!m.has(k)) m.set(k, {t: {x: z.x, y: z.y}, name: z.name, besitzer: z.besitzer, pakete: 0, anteil: 0, truppen: {spear: 0, sword: 0, archer: 0, spy: 0}, von: []});
    const ziel = m.get(k), p = paketeIn(u);
    ziel.pakete += p.pakete; ziel.anteil += p.anteil;
    ["spear", "sword", "archer", "spy"].forEach(s => { ziel.truppen[s] += u[s]; });
    ziel.von.push({von: quelle, entfernung: zahlen[0], units: u, pakete: p.pakete});
  });
  const eigene = new Set(quellen.map(koord));
  // eigen: Dorf des Spielers (steht als „im Dorf“ in der Liste) oder ohne Besitzer in Klammern; fremde Ziele tragen „(Spieler [Stamm])“ oder „(---)“
  const ziele = [...m.values()].map(z => Object.assign(z, {eigen: eigene.has(koord(z.t)) || !z.besitzer}))
    .sort((a, b) => b.pakete - a.pakete || b.anteil - a.anteil || a.t.x - b.t.x || a.t.y - b.t.y);
  return {quellen, ziele, fehler};
}

/** Liste zum Kopieren: je Zeile Koordinaten, Pakete, Dorf und Besitzer (tab-getrennt). */
function liste(ziele) {
  return ziele.filter(z => z.pakete > 0).map(z => [koord(z.t), z.pakete, z.name, z.besitzer].join("\t")).join("\n");
}

const api = {PAKET, SPALTEN, paketeIn, imBereich, lesen, liste};
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.Pakete = api;
})(typeof window !== "undefined" ? window : globalThis);
