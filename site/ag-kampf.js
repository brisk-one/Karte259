/* Kampfrechnung für die Clean-Prognose des AG-Planers (Wunsch Dennis 30.12.2026 13:46): laufende Offs eines Ziels nacheinander
   gegen eine angenommene Belegung rechnen und sagen, ob das Dorf danach leer („clean“) ist.

   Formeln wie im quelloffenen DS Workbench (NewSimulator, Apache-2.0), eigene Umsetzung, gegen dessen Ergebnisse geprüft
   (tests/ag.test.js):
   - drei Runden getrennt nach Infanterie, Kavallerie und Bogenschützen; die Deff verteilt sich im Verhältnis der Angriffsstärken,
   - Verlust des Stärkeren (Schwächerer / Stärkerer) hoch 1,5, der Schwächere verliert in der Klasse alles,
   - Wall: 1,037 je Stufe auf die Truppen, Grundverteidigung 20 + 50 je Stufe nur in Runde 1; Rammen senken ihn vor dem Kampf
     (höchstens auf die Hälfte) und bleibend danach, der nächste Angriff trifft den gesunkenen Wall,
   - Moral und Glück auf den Angriff, Nachtbonus verdoppelt die Truppen der Deff.
   Abweichung: Rammen, Katapulte und AGs kämpfen als Infanterie, der Paladin als Kavallerie (im DS Workbench ohne Klasse, dort
   sterben sie nie). Schmiede, Flaggen, Kirche, Paladinwaffen und Tagesboni bleiben außen vor: es ist eine Schätzung.
   Ohne DOM, im Browser window.AGKampf, in Node module.exports. */
(function (root) {
"use strict";
/** Angriff, Verteidigung gegen Infanterie, Kavallerie, Bogenschützen (Weltdaten de259, data/unit_info.json). */
const WERTE = {spear: [10, 15, 45, 20], sword: [25, 50, 15, 40], axe: [40, 10, 5, 10], archer: [15, 50, 40, 5], spy: [0, 2, 1, 2],
               light: [130, 30, 40, 30], marcher: [120, 40, 30, 50], heavy: [150, 200, 80, 180], ram: [2, 20, 50, 20],
               catapult: [100, 100, 50, 100], knight: [150, 250, 400, 150], snob: [30, 100, 50, 100]};
const KLASSE = {spear: 0, sword: 0, axe: 0, ram: 0, catapult: 0, snob: 0, light: 1, heavy: 1, knight: 1, spy: 1, archer: 2, marcher: 2};
const EINHEITEN = Object.keys(WERTE);
const rund = x => Math.floor(x + 0.5);
const summe = u => EINHEITEN.reduce((s, e) => s + (u[e] || 0), 0);
const voll = u => Object.fromEntries(EINHEITEN.map(e => [e, Math.max(0, Math.round((u && u[e]) || 0))]));

/** Angriffsstärke ohne Moral und Glück. */
const staerke = u => EINHEITEN.reduce((s, e) => s + ((u && u[e]) || 0) * WERTE[e][0], 0);

/**
 * Ein Kampf. off, def: Einheiten; o {wall, moral (0..1), glueck (-0.25..0.25), nacht}. Ergebnis {off, def, wall, clean}.
 */
function kampf(off, def, o) {
  const a0 = voll(off), d0 = voll(def), a = Object.assign({}, a0), d = Object.assign({}, d0);
  const wall = Math.max(0, Math.round(o.wall || 0)), faktor = (o.moral == null ? 1 : o.moral) * (1 + (o.glueck || 0)), nacht = o.nacht ? 2 : 1;
  const rammen = a0.ram, wallKampf = Math.max(rund(wall / 2), wall - rund(rammen / (4 * Math.pow(1.09, wall))));
  for (let r = 0; r < 3; r++) {
    const A = [0, 0, 0], D = [0, 0, 0];
    EINHEITEN.forEach(e => { A[KLASSE[e]] += a[e] * WERTE[e][0] * faktor; });
    const ges = A[0] + A[1] + A[2];
    for (let k = 0; k < 3; k++) {
      const anteil = ges > 0 ? A[k] / ges : 0;
      let s = 0;
      EINHEITEN.forEach(e => { s += d[e] * WERTE[e][k + 1]; });
      D[k] = s * anteil * nacht * Math.pow(1.037, wallKampf) + (r === 0 ? (20 + 50 * wallKampf) * anteil : 0);
    }
    const verlust = (x, y) => x === 0 || y === 0 ? 0 : x > y ? Math.pow(y / x, 1.5) : 1;
    const vOff = A.map((x, k) => verlust(x, D[k])), vDef = D.map((x, k) => verlust(x, A[k]));
    const anteilDef = ges > 0 ? A.reduce((s, x, k) => s + x * vDef[k], 0) / ges : 0;
    const spaeh = a.spy, spaehDef = d.spy;
    EINHEITEN.forEach(e => {
      if (e !== "spy") a[e] = rund(a[e] * (1 - vOff[KLASSE[e]]));
      else if (r === 0 && spaeh) a.spy = spaehDef / spaeh >= 2 ? 0 : rund(spaeh - spaeh * Math.pow((spaehDef + 1) / (spaeh * 2), 1.5));
      d[e] = rund(d[e] - d[e] * anteilDef);
    });
  }
  const clean = summe(d) === 0;
  let neu = wall;
  if (rammen > 0 && clean) {
    const g = summe(a0) - a0.spy, weg = g - (summe(a) - a.spy), max = rammen * WERTE.ram[0] / (4 * Math.pow(1.09, wall));
    neu = Math.max(0, wall - rund(max - max / 2 * (g ? weg / g : 0)));
  } else if (rammen > 0) {
    const g = summe(d0);
    neu = Math.max(0, wall - rund(rammen * (g ? (g - summe(d)) / g : 0) * 2 / (8 * Math.pow(1.09, wall))));
  }
  return {off: a, def: d, wall: neu, clean};
}

/**
 * Angriffe nacheinander auf dieselbe Belegung. angriffe [{units, moral, nacht}] in Reihenfolge der Ankunft, o {wall, glueck, pop}.
 * Ergebnis {clean, rest, restBH, startBH, wall, schritte: [{vorBH, nachBH, wall}], nachOff}; nachOff: Nummer der Off, nach der
 * das Dorf leer ist (sonst 0).
 */
function folge(angriffe, def, o) {
  const pop = o.pop || {}, bh = u => EINHEITEN.reduce((s, e) => s + u[e] * (pop[e] != null ? pop[e] : 1), 0);
  let d = voll(def), wall = o.wall || 0, nachOff = 0;
  const startBH = bh(d), schritte = [];
  (angriffe || []).forEach((x, i) => {
    const vorBH = bh(d), leer = summe(d) === 0;
    const k = kampf(x.units, d, {wall, moral: x.moral, glueck: o.glueck, nacht: x.nacht});
    d = k.def; wall = k.wall;
    if (!leer && k.clean) nachOff = i + 1;
    schritte.push({vorBH, nachBH: bh(d), wall});
  });
  return {clean: summe(d) === 0, rest: d, restBH: bh(d), startBH, wall, schritte, nachOff};
}

const api = {WERTE, KLASSE, staerke, kampf, folge};
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.AGKampf = api;
})(typeof window !== "undefined" ? window : globalThis);
