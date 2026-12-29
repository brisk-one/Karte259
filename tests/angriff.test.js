// Tests für den Rechenkern des Angriffsplaners. Aufruf: node --test tests/angriff.test.js
// Nur Kunstdaten: Spieler, Dörfer, Namen und Koordinaten sind erfunden.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../site/angriff-core.js");

const W = K.makeWorld();

test("Zeitfelder: Tag und Uhrzeit getrennt, Prüfung und Format", () => {
  assert.deepEqual(K.parseDatum("3.11.26"), {y: 2026, mo: 11, d: 3});
  assert.equal(K.parseDatum("31.11.2026"), null);
  assert.equal(K.parseDatum("03.11.2026 08:00"), null);
  assert.deepEqual(K.parseUhrzeit("8"), {h: 8, mi: 0, s: 0, ms: 0});
  assert.deepEqual(K.parseUhrzeit("08:00:10:2"), {h: 8, mi: 0, s: 10, ms: 200});
  assert.equal(K.parseUhrzeit("24:00"), null);
  assert.equal(K.parseUhrzeit("08:60"), null);
  assert.equal(K.fmtDatum({y: 2026, mo: 11, d: 3}), "03.11.2026");
  assert.equal(K.fmtUhrzeit({h: 8, mi: 5, s: 0, ms: 0}), "08:05");
  assert.equal(K.fmtUhrzeit({h: 8, mi: 5, s: 0, ms: 0}, true), "08:05:00:000");
  assert.equal(K.fmtUhrzeit({h: 8, mi: 5, s: 1, ms: 20}), "08:05:01:020");
});

test("Zeitraum aus Feldern: gleiche Ergebnisse wie die Texteingabe, Zeitpunkt nur mit Freigabe", () => {
  const f = (vonDatum, vonZeit, bisDatum, bisZeit) => ({vonDatum, vonZeit, bisDatum, bisZeit});
  assert.ok(K.zeitraumAusFeldern(f("", "", "", ""), true).leer);
  const alt = K.parseAnkunft("03.11.2026 08:00:00:000 bis 09:00:00:000");
  assert.deepEqual(K.zeitraumAusFeldern(f("03.11.2026", "08:00:00:000", "", "09:00:00:000"), true), alt);
  const punkt = K.zeitraumAusFeldern(f("03.11.2026", "08:00:10:200", "", ""), true);
  assert.equal(punkt.from, punkt.to);
  // ohne Ende offen (Dennis 08.12.2026 14:33)
  const of = K.zeitraumAusFeldern(f("03.11.2026", "08:00", "", ""), false);
  assert.deepEqual([of.fehler, of.offen, of.to - of.from], [undefined, true, K.OFFEN_MS]);
  const nacht = K.zeitraumAusFeldern(f("03.11.2026", "23:30", "", "00:30"), false);    // über Mitternacht
  assert.equal(nacht.to - nacht.from, 3600000);
  assert.equal(K.zeitraumAusFeldern(f("03.11.2026", "23:30", "03.11.2026", "00:30")).fehler, "Ende liegt vor dem Anfang");
  const lang = K.zeitraumAusFeldern(f("03.11.2026", "22:00", "05.11.2026", "01:00"), false);
  assert.equal(lang.to - lang.from, 27 * 3600000);
  assert.equal(K.zeitraumAusFeldern(f("", "08:00", "", "")).fehler, "Starttag fehlt");
  assert.equal(K.zeitraumAusFeldern(f("03.11.2026", "", "", "")).fehler, "Startzeit fehlt");
  assert.equal(K.zeitraumAusFeldern(f("03.11.2026", "08:00", "04.11.2026", "")).fehler, "Endzeit fehlt");
  assert.match(K.zeitraumAusFeldern(f("31.11.2026", "08:00", "", "")).fehler, /Tag nicht erkannt/);
  assert.match(K.zeitraumAusFeldern(f("03.11.2026", "25:00", "", "")).fehler, /Uhrzeit nicht erkannt/);
});

test("Abschickzeiträume aus Zeilen: leere Zeilen zählen nicht, Fehler nennen die Zeile", () => {
  const z = (vonDatum, vonZeit, bisDatum, bisZeit) => ({vonDatum, vonZeit, bisDatum, bisZeit});
  const r = K.fensterAusZeilen([z("02.11.2026", "16:00", "", "20:00"), z("", "", "", ""), z("02.11.2026", "22:00", "", "23:30")]);
  assert.deepEqual(r.fehler, []);
  assert.deepEqual(r.fenster, K.parseFenster("02.11.2026 16:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster);
  const f = K.fensterAusZeilen([z("02.11.2026", "16:00", "", "20:00"), z("02.11.2026", "22:00", "", "")]);
  // ohne Ende offen (Dennis 08.12.2026 14:33): kein Fehler, ab 22:00 ohne Grenze
  assert.deepEqual(f.fehler, []);
  assert.equal(f.fenster.length, 2);
  assert.equal(f.fenster[1][1] - f.fenster[1][0], K.OFFEN_MS);
});
const leer = () => Object.fromEntries(K.UNITS.map(u => [u, 0]));
const truppen = o => Object.assign(leer(), o);
const OFF = () => truppen({axe: 6000, light: 3000, ram: 300, catapult: 50, spy: 100});              // 19.900 BH
const DEFF = n => truppen({spear: 5000, sword: 5000, archer: 3000, spy: 150, heavy: 200, catapult: 100, snob: n});

// Zeile der Truppenübersicht, Ansicht „Alle“: Kopfzeile mit „eigene“, dann vier weitere Zeilen
function block(name, x, y, k, u) {
  const z = K.OVERVIEW_COLUMNS.map(c => u[c] || 0).join("\t");
  const nullen = K.OVERVIEW_COLUMNS.map(() => 0).join("\t");
  return [name + " (" + x + "|" + y + ") K" + k + "  \teigene\t" + z + "\tBefehle", "im Dorf\t" + z + "\tTruppen",
          "auswärts\t" + nullen, "unterwegs\t" + nullen + "\tBefehle", "insgesamt\t" + z + "\tTruppen"].join("\n");
}

test("Spielwerte und Formeln", () => {
  assert.equal(K.popOf(truppen({axe: 5000, light: 2500, ram: 250})), 16250);           // Off-Richtwert
  assert.equal(K.travelS(W, "ram", 10), 18000);                                       // 30 min je Feld
  assert.equal(K.travelS(W, "snob", Math.hypot(3, 4)), 10500);
  assert.equal(K.travelS(W, "snob", Math.hypot(1, 1)), Math.round(35 * 60 * Math.SQRT2));
  assert.ok(Math.abs(K.erfolgsChance(4) - 0.867) < 0.001);
  assert.equal(K.erfolgsChance(5), 1);
  assert.ok(Math.abs(K.moral(3, 10000, 1000, 1) - 0.552) < 1e-9);                     // wie Moral-Seite: 55 %
  assert.equal(K.moral(3, 100000, 90000, 10), 1);
  assert.equal(K.moral(0, 100000, 1, 0), 1);
});

test("Zeiten in Serverzeit", () => {
  const a = K.parseAnkunft("03.11.2026 08:00:10:200");
  assert.equal(a.from, Date.UTC(2026, 10, 3, 7, 0, 10, 200));                         // MEZ = UTC+1
  assert.equal(a.to, a.from);
  assert.equal(K.fmtZeit(a.from, true), "03.11.2026 08:00:10:200");
  const s = K.parseAnkunft("15.07.2026 08:00:00:000 bis 09:30:00:000");               // MESZ = UTC+2
  assert.equal(s.from, Date.UTC(2026, 6, 15, 6, 0, 0));
  assert.equal(s.to - s.from, 90 * 60000);
  const m = K.parseAnkunft("03.11.2026 23:30:00:000 bis 00:30:00:000");               // über Mitternacht
  assert.equal(m.to - m.from, 3600000);
  const f = K.parseFenster("02.11.2026 16:00 bis 20:00\n02.11.2026 22:00-23:30; 03.11.2026 23:00 bis 01:00");
  assert.deepEqual(f.fehler, []);
  assert.equal(f.fenster.length, 3);
  assert.equal(f.fenster[2][1] - f.fenster[2][0], 2 * 3600000);
  assert.ok(K.parseAnkunft("08:00").fehler);
  assert.ok(K.istNacht(W, K.parseAnkunft("03.11.2026 07:59:59").from));
  assert.ok(!K.istNacht(W, K.parseAnkunft("03.11.2026 08:00:00").from));
});

test("Truppenübersicht, Ansicht Alle", () => {
  const text = [
    "Rangliste", "(12.|345.678 P)",
    "[007] Aktives Dorf\t(101|102) K11\t",                     // Kopfzeile des aktiven Dorfes, darunter Rohstoffe
    "29805\t\t65211\t\t452\t\t400000\t\t(738)19738/20476",
    "Dorf (3)\t\t\tAktion",
    block("[001] Erstes Dorf", 101, 102, 11, OFF()),
    block("[002] Zweites Dorf, mit Komma", 103, 104, 11, DEFF(3)),
    block("Frisch geadelt", 99, 100, 10, truppen({axe: 135, snob: 2})),
    "Dörfer pro Seite:", "100",
  ].join("\n");
  const r = K.parseOverview(text);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.header, {rank: 12, points: 345678});
  assert.equal(r.villages.length, 3);
  assert.deepEqual(r.villages.map(v => [v.x, v.y]), [[101, 102], [103, 104], [99, 100]]);
  assert.equal(r.villages[0].units.axe, 6000);
  assert.equal(r.villages[1].units.snob, 3);
  assert.equal(r.villages[1].name, "[002] Zweites Dorf, mit Komma");
  assert.equal(r.villages[2].units.snob, 2);
});

test("Stammes-Truppenübersicht eines Spielers (Dennis 12.11.2026): Punkte vorn, Einheiten ohne Miliz, Rest ignoriert", () => {
  // Kunstdaten im Format von Stamm › Mitglieder › Truppen (Kopf, Spielername, Erklärsatz, Kopfzeile, eine Zeile je Dorf)
  const z = (u, rest) => K.UNITS.map(c => u[c] || 0).concat(rest).join("\t");
  const text = [
    "Rangliste", "(12.|345.678 P)", "Truppen", "Kunstspieler",
    "Die Truppenübersicht zeigt die Anzahl der Truppen jedes Dorfes, einschließlich der Truppen, die sich derzeit nicht im Dorf befinden.",
    "Dorf\tPunkte\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t (0)",
    "0001.01 (101|102) K11\t9.866\t" + z(OFF(), [0, 3, 0]),
    "0001.02 (103|104) K11\t706\t" + z(DEFF(1), [0, 0, 0]),
    "Serverzeit: 18:24:07 12/11/2026",
  ].join("\n");
  const r = K.parseOverview(text);
  assert.equal(r.stamm, true);
  assert.deepEqual(r.errors, []);
  assert.equal(r.villages.length, 2);
  assert.deepEqual(r.villages[0].units, Object.assign(truppen({}), OFF()));
  assert.equal(r.villages[1].units.snob, 1);
  assert.equal(r.villages[1].units.spear, DEFF(1).spear);
  assert.match(r.warnings.join(" "), /Stammes-Truppenübersicht: zählt auch Truppen/);
  // ohne Kopfzeile (Dennis 14.11.2026 00:30: eine Zeile kopiert, Punkte als Speere gelesen, 2 SKav als Rammen): an der Zahl der
  // Werte erkannt und, mit Weltdaten, an den Dorfpunkten; passen die Punkte nicht, Hinweis statt stiller Fehllesung
  const zeile = "0001.01 (101|102) K11\t9.866\t" + z(OFF(), [0, 3, 0]);
  const ohne = K.parseOverview(zeile);
  assert.equal(ohne.stamm, true);
  assert.deepEqual(ohne.villages[0].units, Object.assign(truppen({}), OFF()));
  assert.match(ohne.warnings.join(" "), /ohne Kopfzeile als Stammes-Truppenübersicht gelesen/);
  assert.deepEqual(K.parseOverview(zeile, null, () => 9800).villages[0].units, Object.assign(truppen({}), OFF()));
  const falsch = K.parseOverview(zeile, null, () => 500);
  assert.equal(falsch.stamm, false);
  assert.match(falsch.warnings.join(" "), /Kopfzeile „Dorf Punkte“/);
  // Welt mit 13 Spalten, nur zwei Zahlen hinter den Einheiten (Format der Zeile von 00:30)
  const kurzRest = K.parseOverview("X (101|102) K11\t9.512\t" + z(OFF(), [0, 0]));
  assert.equal(kurzRest.villages[0].units.ram, OFF().ram);
  // Ansicht „Eigene“ ohne Bezeichnung bleibt, wie sie ist
  assert.equal(K.parseOverview("[001] Eins (10|20) K21\t" + K.OVERVIEW_COLUMNS.map(c => OFF()[c] || 0).join("\t")).villages[0].units.ram, OFF().ram);
  // zu wenige Zahlen
  const kurz = K.parseOverview("Dorf\tPunkte\n0001.01 (101|102) K11\t9.866\t1\t2\t3");
  assert.match(kurz.errors[0], /3 Zahlen nach den Punkten, erwartet 12/);
});

test("Truppenübersicht, Ansicht Eigene und Fehlerfälle", () => {
  const z = K.OVERVIEW_COLUMNS.map(c => OFF()[c] || 0).join("\t");
  const r = K.parseOverview("[001] Eins (10|20) K21\t" + z + "\tBefehle\n[002] Zwei (11|20) K21\t" + z);
  assert.equal(r.villages.length, 2);
  assert.equal(r.villages[1].units.ram, 300);
  const kurz = K.parseOverview("[001] Eins (10|20) K21\teigene\t1\t2\t3");
  assert.equal(kurz.villages.length, 0);
  assert.match(kurz.errors[0], /3 Zahlen, erwartet 13/);
  const falsch = K.parseOverview("[001] Eins (10|20) K21\tim Dorf\t" + z);
  assert.match(falsch.errors[0], /Ansicht/);
  const doppelt = K.parseOverview([block("A", 1, 1, 0, OFF()), block("B", 1, 1, 0, OFF())].join("\n"));
  assert.equal(doppelt.villages.length, 1);
  assert.equal(doppelt.warnings.length, 1);
  const seiten = K.parseOverview("Dorf (5)\n" + block("A", 1, 1, 0, OFF()));
  assert.match(seiten.warnings[0], /nennt 5 Dörfer, gelesen 1/);
});

test("Einordnung: Off, knappe Off, Fakelimit", () => {
  const rw = {units: truppen({axe: 5000, light: 2500, ram: 250}), pts: 10000};
  const c = K.classify(rw, W, {}, 0);
  assert.equal(c.offPop, 16250);
  assert.ok(c.isOff);
  assert.equal(c.fakeMin, 105);                                     // 1 % von 10.000 plus 5 Zuschlag
  const knapp = {units: truppen({axe: 5000, light: 2500, ram: 240}), pts: 10000};
  assert.ok(!K.classify(knapp, W, {}, 0).isOff);
  assert.ok(!K.classify(knapp, W, {}, 0).knapp);
  assert.ok(K.classify(knapp, W, {}, 0.5).knapp);                  // 240 + 0,5 × 20 Rammen
  assert.equal(K.classify(knapp, W, {}, 0).fehltRammen, 10);
  const deff = {units: DEFF(0), pts: 9000};
  const d = K.classify(deff, W, {}, 10);
  assert.ok(!d.isOff);
  assert.equal(d.offPop, 100 * 8);                                  // SKav zählt im Deff-Dorf nicht
});

test("Fakes aus Katapulten und Spähern: immer ein Späher, höchstens eine Ramme und nur ohne Katapult (Dennis 10.11.2026)", () => {
  const f = K.fakeAus({catapult: 50, spy: 100, ram: 0}, 105, W.pop, "kata");
  assert.deepEqual(f, {catapult: 13, spy: 1, ram: 0});              // 104 + 2 BH
  const s = K.fakeAus({catapult: 50, spy: 100, ram: 0}, 105, W.pop, "spaeher");
  assert.deepEqual(s, {catapult: 1, spy: 49, ram: 0});
  assert.deepEqual(K.fakeAus({catapult: 50, spy: 100, ram: 0}, 104, W.pop, "kata"), {catapult: 13, spy: 1, ram: 0});   // Katapulte allein reichen: Späher trotzdem
  assert.equal(K.fakeAus({catapult: 50, spy: 0, ram: 30}, 105, W.pop, "kata"), null);   // ohne Späher kein Fake
  assert.equal(K.fakeAus({catapult: 0, spy: 100, ram: 0}, 105, W.pop, "kata"), null);   // ohne Katapult und Ramme kein Fake
  assert.deepEqual(K.fakeAus({catapult: 0, spy: 100, ram: 30}, 105, W.pop, "kata"), {catapult: 0, spy: 50, ram: 1});   // eine Ramme, Rest Späher
  assert.deepEqual(K.fakeAus({catapult: 2, spy: 100, ram: 30}, 105, W.pop, "kata"), {catapult: 2, spy: 45, ram: 0});   // Katapult vor Ramme
  assert.equal(K.fakeAus({catapult: 0, spy: 10, ram: 30}, 105, W.pop, "kata"), null);   // Standard: höchstens eine Ramme
  // Rammen je Fake je Spieler einstellbar (Dennis 10.11.2026 01:17): erst Katapulte und Späher, dann Rammen bis zur Grenze
  assert.deepEqual(K.fakeAus({catapult: 0, spy: 10, ram: 30}, 105, W.pop, "kata", 20), {catapult: 0, spy: 10, ram: 17});
  assert.equal(K.fakeAus({catapult: 0, spy: 10, ram: 30}, 105, W.pop, "kata", 10), null);
  assert.deepEqual(K.fakeAus({catapult: 5, spy: 10, ram: 30}, 105, W.pop, "kata", 20), {catapult: 5, spy: 10, ram: 9});
  assert.equal(K.fakeAus({catapult: 0, spy: 100, ram: 30}, 105, W.pop, "kata", 0), null);   // 0: keine Rammen
  assert.equal(K.fakeAus({catapult: 5, spy: 10, ram: 0}, 105, W.pop, "kata"), null);   // reicht nicht
});

/* ---------- Kunstszenario ----------
   Zielspieler „Ziel“ bei 470|500, AG-Dörfer 22 Felder östlich, Offs 29 bis 30 Felder östlich.
   Ankunft 03.11.2026 08:00 bis 09:00, Abschicken 02.11.2026 16:00 bis 20:00 und 22:00 bis 23:30. */
function szenario(cfg, extra) {
  const v = (id, x, y, units, pts) => ({id, name: "D" + id, x, y, pts: pts || 10000, units, nobles: units.snob});
  const alpha = {id: 101, name: "Alpha", points: 300000, villages: [
    v(1, 492, 500, DEFF(5)), v(2, 492, 502, Object.assign(OFF(), {snob: 4})),
    v(3, 499, 500, OFF()), v(4, 499, 502, OFF()), v(5, 499, 498, OFF()), v(6, 500, 501, OFF()), v(7, 500, 499, OFF()),
    v(8, 498, 503, OFF()), v(9, 495, 496, DEFF(0)), v(10, 496, 505, truppen({axe: 3000, light: 1500, ram: 120, catapult: 40, spy: 30}))]};
  const beta = {id: 102, name: "Beta", points: 250000, villages: [
    v(21, 492, 498, DEFF(4)), v(22, 499, 504, OFF()), v(23, 499, 496, OFF()), v(24, 497, 494, DEFF(0))]};
  const z = (id, x, y) => ({id, x, y, owner: 900});
  const agTargets = [z(901, 470, 500), z(902, 471, 502), z(903, 469, 498), z(904, 472, 499)];
  const fakeTargets = [z(905, 468, 503), z(906, 473, 504), z(907, 466, 497), z(908, 474, 495)];
  // übrige Offs bleiben in den älteren Tests frei (Verhalten vor 12.11.2026); eigener Test für die Verteilung auf AG-Ziele
  return Object.assign({world: W, cfg: Object.assign({seed: 3, uebrige_auf_ag: "aus", max_lauf_ag_h: 0, clean_eigene: "nachrang"}, cfg), attackers: [alpha, beta], agTargets, fakeTargets,
    arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 09:00:00:000"),
    windows: K.parseFenster("02.11.2026 16:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster,
    now: Date.UTC(2026, 10, 2, 12, 0)}, extra);
}
const ofZiel = (r, id) => r.items.filter(i => i.t.id === id && i.kind !== "fake").sort((a, b) => a.arrivalMs - b.arrivalMs);

test("Plan: Abschickzeiträume je Angreifer, ohne eigene gelten die gemeinsamen", () => {
  const input = szenario({}, {windows: K.parseFenster("02.11.2026 16:00 bis 20:00").fenster});
  const eigen = K.parseFenster("02.11.2026 19:00 bis 20:00").fenster;
  input.attackers[1].windows = eigen;
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const von = id => r.items.filter(i => i.att === id);
  assert.ok(von(102).length > 0);
  von(102).forEach(i => assert.ok(K.ivHas(eigen, i.sendMs), "Beta nur im eigenen Zeitraum"));
  assert.ok(von(101).some(i => i.sendMs < eigen[0][0]), "Alpha nutzt den gemeinsamen Zeitraum");
});

test("Plan: ganze Trains, Clean-Offs vorneweg, alle Regeln eingehalten", () => {
  const input = szenario({});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, 3);                                 // Trains: D1 (5 AGs), D2 (4), D21 (4)
  r.ziele.filter(z => z.geadelt).forEach(z => {
    const its = ofZiel(r, z.id);
    const offs = its.filter(i => i.kind === "clean"), ags = its.filter(i => i.kind === "ag");
    assert.equal(offs.length, 2, "Richtwert 2 Clean-Offs");
    assert.equal(ags.length, 4);
    assert.equal(new Set(ags.map(i => i.v.id)).size, 1, "ganzer Train aus einem Dorf");
    assert.equal(ags[0].arrivalMs - offs[1].arrivalMs, 200, "letzte Clean-Off 200 ms vor dem ersten AG");
    for (let i = 1; i < 4; i++) assert.equal(ags[i].arrivalMs - ags[i - 1].arrivalMs, 200);
    assert.equal(offs[0].units.ram > 0, true);
  });
  const nicht = r.ziele.filter(z => !z.geadelt);
  assert.equal(nicht.length, 1);
  assert.match(nicht[0].grund, /AG/);
  // Train mit Off: D2 (Off-Dorf mit 4 AGs) trägt seine Off komplett beim ersten AG, ist keine Clean-Off
  const d2 = r.items.filter(i => i.v.id === 2);
  assert.ok(d2.every(i => i.kind === "ag" || i.kind === "fake"));
  const d2ags = d2.filter(i => i.kind === "ag").sort((a, b) => a.offset - b.offset);
  assert.ok(d2ags[0].units.axe > 5000 && d2ags[0].units.ram === 300);
  assert.deepEqual([d2ags[1].units.axe, d2ags[2].units.axe, d2ags[3].units.axe], [100, 100, 100]);
  // Fakes: Pflichtziele plus das nicht geadelte AG-Ziel
  // seit 08.12.2026 (Dennis 16:27) keine Fakes in der Sitzung des ersten AG: hier eine Sitzung für alles, höchstens 2 je Ziel
  [905, 906, 907, 908, nicht[0].id].forEach(id => assert.ok(r.items.filter(i => i.kind === "fake" && i.t.id === id).length <= 2));
  r.items.filter(i => i.kind === "fake").forEach(i => assert.equal(i.units.ram, 0, "keine Rammen aus Off-Dörfern"));
});

test("Plan: Off splitten, 2er-Trains und einzeln", () => {
  const split = K.plan(szenario({split_full: true}));
  const d2 = split.items.filter(i => i.v.id === 2 && i.kind === "ag");
  assert.equal(d2.length, 4);
  assert.deepEqual(d2.map(i => i.units.ram), [75, 75, 75, 75]);
  assert.ok(Math.max(...d2.map(i => i.units.axe)) - Math.min(...d2.map(i => i.units.axe)) <= 3);

  const zwei = szenario({train_form: "zwei"});
  const rz = K.plan(zwei);
  assert.deepEqual(K.pruefePlan(rz, zwei), []);
  rz.ziele.filter(z => z.geadelt).forEach(z => {
    const ags = ofZiel(rz, z.id).filter(i => i.kind === "ag");
    const jeDorf = new Map();
    ags.forEach(i => jeDorf.set(i.v.id, (jeDorf.get(i.v.id) || 0) + 1));
    assert.ok([...jeDorf.values()].every(n => n <= 2), "höchstens 2 AGs je Dorf und Ziel");
  });
  // 2er-Train aus dem Off-Dorf D2: Off Hälfte und Hälfte
  // D2 hat 4 AGs, also zwei 2er-Trains; nur der erste trägt die Off, Hälfte und Hälfte
  const d2z = rz.items.filter(i => i.v.id === 2 && i.kind === "ag");
  const jeZiel = new Map();
  d2z.forEach(i => { if (!jeZiel.has(i.t.id)) jeZiel.set(i.t.id, []); jeZiel.get(i.t.id).push(i); });
  const mitOff = [...jeZiel.values()].filter(g => g.some(i => i.units.ram > 0));
  if (d2z.length) {
    assert.equal(mitOff.length, 1);
    assert.deepEqual(mitOff[0].map(i => i.units.ram), [150, 150]);
  }

  const einzeln = szenario({train_form: "einzeln"});
  const re = K.plan(einzeln);
  assert.deepEqual(K.pruefePlan(re, einzeln), []);
  re.ziele.filter(z => z.geadelt).forEach(z => {
    const ags = ofZiel(re, z.id).filter(i => i.kind === "ag");
    assert.equal(new Set(ags.map(i => i.v.id)).size, ags.length, "jedes AG aus einem anderen Dorf");
  });
});

test("Plan: Clean-Off ist Pflicht, Richtwert wird mit den Offs abgeglichen", () => {
  const wenig = szenario({clean_per_target: 3});
  wenig.attackers[0].villages = wenig.attackers[0].villages.filter(v => ![4, 5, 6, 7, 8].includes(v.id));
  wenig.attackers[1].villages = wenig.attackers[1].villages.filter(v => v.id !== 23);
  const r = K.plan(wenig);
  assert.deepEqual(K.pruefePlan(r, wenig), []);
  // Offs: D3 und D22, dazu D2 nur, wenn sein Train nicht gebraucht wird
  r.ziele.filter(z => z.geadelt).forEach(z => assert.ok(ofZiel(r, z.id).some(i => i.kind === "clean")));
  assert.ok(r.warnings.some(w => w.art === "richtwert"));
  const keine = szenario({});
  keine.attackers.forEach(a => { a.villages = a.villages.filter(v => v.units.snob > 0 && !(v.units.axe > 0)); });
  const r2 = K.plan(keine);
  assert.equal(r2.stats.geadelt, 0);
  // zwei Ziele hätten einen Train (D1, D21), aber keine Clean-Off; die anderen beiden haben kein AG mehr
  assert.equal(r2.ziele.filter(z => /Clean-Off/.test(z.grund)).length, 2);
  assert.equal(r2.ziele.filter(z => /AG/.test(z.grund)).length, 2);
});

test("Plan: Abschicken der Clean-Off vor den AGs, Mindestabstand je Angreifer", () => {
  const input = szenario({min_send_gap_s: 30});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  r.ziele.filter(z => z.geadelt).forEach(z => assert.ok(z.offZuerst, "Off-Dörfer liegen 7/6 weiter weg"));
});

test("Plan: fester Zeitpunkt, zugewiesene Ziele, übrige Offs auf Nicht-AG-Dörfer", () => {
  const fest = szenario({}, {arrival: K.parseAnkunft("03.11.2026 08:30:00:000")});
  const rf = K.plan(fest);
  assert.deepEqual(K.pruefePlan(rf, fest).filter(x => !/Mindestabstand/.test(x)), []);
  // Blockbeginn auf dem festen Zeitpunkt; gestaffelte Clean-Offs landen vorher, nie im Nachtbonus (13.11.2026)
  rf.ziele.filter(z => z.geadelt).forEach(z => ofZiel(rf, z.id).forEach(i => {
    assert.equal(i.arrivalMs - i.offset, fest.arrival.from);
    assert.ok(i.arrivalMs >= fest.arrival.from - 15 * 60000 - 1000 && !K.istNacht(K.makeWorld(), i.arrivalMs));
  }));

  const zu = szenario({});
  zu.agTargets.forEach(t => { t.assignee = 102; });
  const rz = K.plan(zu);
  assert.equal(rz.stats.geadelt, 1);                                // Beta hat nur D21 mit 4 AGs
  assert.ok(rz.items.filter(i => i.kind === "ag").every(i => i.att === 102));

  const rest = szenario({rest_offs: "nicht_ag"});
  const rr = K.plan(rest);
  assert.deepEqual(K.pruefePlan(rr, rest), []);
  const restOffs = rr.items.filter(i => i.kind === "rest");
  assert.ok(restOffs.length > 0);
  assert.equal(new Set(restOffs.map(i => i.t.id)).size, restOffs.length);
  assert.equal(rr.freieOffs.length + restOffs.length, K.plan(szenario({})).freieOffs.length);
});

test("Plan: zusätzliche Fakeziele nur bei ausreichender Moral", () => {
  // seit 10.11.2026 eigene Zahl je Zieldorf für Stammesmitglieder (Standard 1), hier 2 wie zuvor
  const input = szenario({extra_fakes: true, extra_fakes_per_village: 2}, {extraFakeTargets: [
    {id: 950, x: 470, y: 510, owner: 951, ownerPoints: 200000, ownerDays: 60},   // stark: Moral 100 %
    {id: 960, x: 471, y: 511, owner: 961, ownerPoints: 5000, ownerDays: 60}]}); // schwach: Moral unter 100 %
  const r = K.plan(input);
  assert.equal(r.items.filter(i => i.kind === "fake" && i.t.id === 950).length, 2);
  assert.equal(r.items.filter(i => i.kind === "fake" && i.t.id === 960).length, 0);
});

test("Plan ist mit gleichem Startwert gleich, mit anderem verteilt", () => {
  const a = K.plan(szenario({seed: 5})), b = K.plan(szenario({seed: 5})), c = K.plan(szenario({seed: 6}));
  const sig = r => r.items.map(i => i.v.id + ">" + i.t.id + "@" + i.arrivalMs).join(",");
  assert.equal(sig(a), sig(b));
  assert.notEqual(sig(a), sig(c));
});

test("Export im Format von DS-Ultimate", () => {
  const r = K.plan(szenario({}));
  const d = K.toDSU(r.items);
  assert.deepEqual(Object.keys(d), ["title", "uvMode", "world", "twWorld", "items"]);
  assert.equal(d.world, "de259");
  // AG-Trains als ein Befehl (Dennis 14.11.2026 02:42)
  const exp = K.zuegeBuendeln(r.items);
  assert.equal(d.items.length, exp.length);
  assert.ok(exp.length < r.items.length, "Trains zusammengefasst");
  const keys = ["source", "destination", "slowest_unit", "arrival_time", "type", "support_boost", "tribe_skill", "ms"].concat(K.UNITS);
  d.items.forEach(x => assert.deepEqual(Object.keys(x), keys));
  const typ = new Set(d.items.map(x => x.type + "/" + x.slowest_unit));
  assert.deepEqual([...typ].sort(), ["11/11", "14/8", "8/8"]);
  const ag = d.items.find(x => x.type === 11);
  assert.equal(typeof ag.axe, "string");
  assert.equal(d.items.filter(x => x.type === 11).reduce((n, x) => n + +x.snob, 0), r.items.filter(i => i.kind === "ag").reduce((n, i) => n + i.units.snob, 0), "alle AGs drin");
  // DS-Ultimate rechnet die Abschickzeit selbst: Ankunft minus round(Minuten je Feld × 60 × Entfernung)
  const sortiert = K.nachAbschick(exp);
  d.items.forEach((x, i) => {
    const src = sortiert[i].v, dst = sortiert[i].t;
    assert.equal(x.arrival_time * 1000 + x.ms, sortiert[i].arrivalMs);
    const lauf = Math.round(W.speed[K.UNITS[x.slowest_unit]] * 60 * Math.hypot(src.x - dst.x, src.y - dst.y));
    assert.equal((x.arrival_time - lauf) * 1000 + x.ms, sortiert[i].sendMs);
  });
});

test("Plan: zwei gleich weit entfernte Dörfer eines Angreifers nicht im selben Block", () => {
  // 499|501 und 499|499 liegen gleich weit von 470|500: Abschicken fast gleichzeitig, also nicht beide als Clean-Off
  const v = (id, x, y, units) => ({id, name: "D" + id, x, y, pts: 10000, units, nobles: units.snob});
  const input = {world: W, cfg: {seed: 1, clean_per_target: 2, max_lauf_ag_h: 0}, attackers: [{id: 101, name: "Alpha", points: 300000, villages: [
      v(1, 492, 500, DEFF(4)), v(2, 499, 501, OFF()), v(3, 499, 499, OFF())]}],
    agTargets: [{id: 901, x: 470, y: 500, owner: 900}], fakeTargets: [],
    arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 09:00:00:000"),
    windows: K.parseFenster("02.11.2026 16:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster};
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.items.filter(i => i.kind === "clean").length, 1);
  assert.ok(r.warnings.some(w => w.art === "richtwert"));
});

test("Plan: zu wenige Offs, Variante weniger Clean-Offs oder weniger Ziele", () => {
  const knapp = cfg => {
    const input = szenario(Object.assign({clean_per_target: 2}, cfg));
    input.attackers[0].villages = input.attackers[0].villages.filter(v => ![5, 6, 7, 8].includes(v.id));
    input.attackers[1].villages = input.attackers[1].villages.filter(v => v.id !== 23);
    return input;
  };
  const a = knapp({}), ra = K.plan(a);                              // Standard: weniger Clean-Offs je Ziel
  const b = knapp({clean_knapp: "weniger_ziele"}), rb = K.plan(b);
  assert.deepEqual(K.pruefePlan(ra, a), []);
  assert.deepEqual(K.pruefePlan(rb, b), []);
  assert.ok(ra.knapp.unterRichtwert > 0);
  assert.ok(rb.knapp.gestrichen > 0);
  assert.ok(rb.stats.geadelt < ra.stats.geadelt);
  rb.ziele.filter(z => z.geadelt).forEach(z => assert.equal(z.clean, 2));
  assert.ok(rb.ziele.some(z => /weniger Ziele/.test(z.grund || "")));
});

test("Dorfliste aus Links oder Koordinaten", () => {
  const text = [
    "[Probe 033 (639|602) K66](https://de259.die-staemme.de/game.php?village=1&screen=info_village&id=26656)",
    "[Probe 034 (640|603) K66](https://de259.die-staemme.de/game.php?village=1&screen=info_village&id=28767)",
    "634|605", "Probe 012 (635|605) K66", "(639|602)", "Rangliste (104.|420.855 P)"].join("\n");
  const r = K.parseKoordListe(text);
  assert.deepEqual(r.keys, [639602, 640603, 634605, 635605]);
  assert.equal(r.doppelt, 1);
});

test("Teilnahme je Spieler und Dorfauswahl für Offs und AGs", () => {
  const input = szenario({});
  input.attackers[1].rollen = {off: false, ag: false, fake: true};          // Beta schickt nur Fakes
  input.attackers[0].auswahl = [492 * 1000 + 500, 499 * 1000 + 500, 499 * 1000 + 502, 499 * 1000 + 498];
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const beta = r.items.filter(i => i.att === 102);
  assert.ok(beta.length > 0 && beta.every(i => i.kind === "fake"));
  const alphaAngriff = r.items.filter(i => i.att === 101 && i.kind !== "fake");
  assert.ok(alphaAngriff.length > 0);
  assert.ok(alphaAngriff.every(i => [492500, 499500, 499502, 499498].includes(i.v.x * 1000 + i.v.y)), "nur Dörfer aus der Auswahl");
  // Fakes dürfen aus allen Dörfern kommen; Offs außerhalb der Auswahl geben keine Rammen her und bleiben über dem Richtwert
  const ausserhalb = r.items.filter(i => i.kind === "fake" && i.att === 101 && ![492500, 499500, 499502, 499498].includes(i.v.x * 1000 + i.v.y));
  assert.ok(ausserhalb.length > 0);
  ausserhalb.filter(i => [2, 6, 7, 8].includes(i.v.id)).forEach(i => assert.equal(i.units.ram, 0));   // Off-Dörfer; D10 ist keine Off
  const nurAG = szenario({});
  nurAG.attackers[0].rollen = {off: false, ag: true, fake: false};          // AGs ohne Offs: Train ohne mitlaufende Off
  const r2 = K.plan(nurAG);
  assert.deepEqual(K.pruefePlan(r2, nurAG), []);
  r2.items.filter(i => i.att === 101).forEach(i => assert.equal(i.kind, "ag"));
  r2.items.filter(i => i.att === 101).forEach(i => assert.equal(i.units.ram, 0));
});

test("Export getrennt: alles, Offs und AGs, Fakes, je Angreifer", () => {
  const r = K.plan(szenario({}));
  const alle = K.exportAuswahl(r.items, "alle"), angriff = K.exportAuswahl(r.items, "angriff"), fake = K.exportAuswahl(r.items, "fake");
  assert.equal(angriff.length + fake.length, alle.length);
  assert.ok(angriff.every(i => i.kind !== "fake") && fake.every(i => i.kind === "fake"));
  const beta = K.exportAuswahl(r.items, "angriff", 102);
  assert.ok(beta.every(i => i.att === 102 && i.kind !== "fake"));
  assert.deepEqual(new Set(K.toDSU(fake).items.map(x => x.type)), new Set([14]));
});

test("Plan: keine Abschickzeit vor jetzt", () => {
  const input = szenario({}, {now: Date.UTC(2026, 10, 2, 17, 30)});     // 18:30 Serverzeit, erstes Fenster läuft schon
  const r = K.plan(input);
  assert.ok(r.items.length > 0);
  assert.ok(r.items.every(i => i.sendMs >= input.now + 60000));
  assert.ok(!r.warnings.some(w => w.art === "vergangen"));
});

/* ---------- v0.5: Abschickzeiten bündeln (Spezifikation 15) ---------- */
const vorgaenge = (r, att, nurKern) => {
  const m = new Map();
  r.items.filter(i => i.att === att && (!nurKern || i.kind !== "fake")).forEach(i => { const k = i.aktion; if (!m.has(k)) m.set(k, i.sendMs); });
  return [...m.values()].sort((a, b) => a - b);
};

test("v0.5: Zeiträume sind Wunsch, Befehle außerhalb markiert, Hinweise zum Erweitern", () => {
  const breit = K.plan(szenario({}));
  const input = szenario({}, {windows: K.parseFenster("02.11.2026 16:00 bis 17:00").fenster});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, breit.stats.geadelt, "zu kurze Zeiträume kosten keine Ziele");
  const aussen = r.items.filter(i => i.ausserhalb && i.kind !== "fake");
  assert.ok(aussen.length > 0);
  assert.ok(r.items.filter(i => !i.ausserhalb).every(i => K.ivHas(input.windows, i.sendMs)));
  assert.ok(r.hinweise.length > 0 && r.hinweise.every(h => /länger: bis|früher beginnen|zusätzlicher Zeitraum/.test(h.text)));
  // jeder Befehl außerhalb liegt in einem der vorgeschlagenen Zeiträume oder in der vorgeschlagenen Verlängerung
  const abgedeckt = s => r.hinweise.some(h => s >= h.von && s <= h.bis) || input.windows.some(w => s >= w[0] && s <= r.hinweise.reduce((m, h) => Math.max(m, h.bis), w[1]));
  aussen.forEach(i => assert.ok(abgedeckt(i.sendMs), "Hinweis deckt " + K.fmtZeit(i.sendMs) + " ab"));
  assert.ok(r.warnings.some(w => w.art === "ausserhalb"));
  // streng: wie bis v0.4, nichts außerhalb, dafür weniger Ziele
  const st = K.plan(szenario({zeitraeume: "streng"}, {windows: input.windows}));
  assert.ok(st.items.every(i => !i.ausserhalb) && st.stats.geadelt < r.stats.geadelt);
});

test("v0.5: Sitzungen gebündelt, Fakes nur in den Sitzungen, Abstände", () => {
  const input = szenario({});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  [101, 102].forEach(a => {
    const kern = K.sitzungenAus(vorgaenge(r, a, true));
    const alle = vorgaenge(r, a, false);
    // seit 13.11.2026 (Dennis 1a) geht kurze Laufzeit vor kurzen Sitzungen: höchstens drei statt zwei
    assert.ok(kern.length <= 3, "höchstens drei Sitzungen für Offs und AGs bei " + a + ": " + kern.length);
    // seit 08.12.2026 (Dennis 16:27 und 18:17, 2a): Fakes vor der Sitzung des ersten AG, auch in eigenen Sitzungen
    r.items.filter(i => i.att === a && i.kind === "fake").forEach(i => assert.ok(i.sendMs <= fakeGrenze(r), "Fake vor der AG-Sitzung"));
    for (let i = 1; i < alle.length; i++) assert.ok(alle[i] - alle[i - 1] >= 3000, "Mindestabstand");
    const gaps = alle.slice(1).map((s, i) => s - alle[i]).filter(g => g <= K.SITZUNG_PAUSE_MS).sort((p, q) => p - q);
    if (gaps.length) assert.ok(gaps[gaps.length >> 1] >= 10000, "Mindestabstandtendenz im Mittel eingehalten");
  });
  assert.ok(r.sitzungen[101].length >= 1 && r.sitzungen[101].every(z => z.bis >= z.von && z.n > 0));
  // Rangfolge „sitzungen“: nie mehr Sitzungen als „standard“
  const s2 = K.plan(szenario({zeit_rangfolge: "sitzungen"}));
  assert.ok(s2.bewertung.sitzungen <= r.bewertung.sitzungen);
  [101, 102].forEach(a => assert.ok(K.sitzungenAus(vorgaenge(s2, a, true)).length <= 2, "„sitzungen“: höchstens zwei bei " + a));
});

test("v0.5: nachts außerhalb, Rangfolge Nachtruhe", () => {
  // Ankunft 14:00: AGs müssten etwa 01:10 bis 02:10 los, außerhalb der Zeiträume und nachts
  const input = szenario({}, {arrival: K.parseAnkunft("03.11.2026 14:00:00:000 bis 15:00:00:000")});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.ok(r.stats.geadelt > 0);
  const nachts = r.items.filter(i => i.kind === "ag" && i.ausserhalb && i.nachtSenden);
  assert.ok(nachts.length > 0, "AGs nachts außerhalb markiert");
  assert.ok(r.hinweise.some(h => h.nachts));
  const ruhe = K.plan(szenario({zeit_rangfolge: "nachtruhe"}, {arrival: input.arrival}));
  assert.ok(ruhe.stats.geadelt < r.stats.geadelt);
  assert.ok(!ruhe.items.some(i => i.kind !== "fake" && i.ausserhalb && i.nachtSenden && K.istNacht(W, i.sendMs)), "keine Offs und AGs nachts außerhalb");
});

test("v0.5: Ankunftszeitraum ab 1 h mit Hinweis (1,5 h nur Orientierung seit 10.11.2026), Vorschläge nie im Nachtbonus", () => {
  assert.ok(!K.parseAnkunft("03.11.2026 08:00 bis 09:31").fehler, "über 1,5 h erlaubt (Dennis 10.11.2026)");
  assert.ok(!K.parseAnkunft("03.11.2026 08:00 bis 09:30").fehler);
  const r = K.plan(szenario({}, {arrival: K.parseAnkunft("03.11.2026 08:00 bis 09:10")}));
  assert.ok(r.warnings.some(w => w.art === "ankunft"));
  const A = K.parseAnkunft("03.11.2026 08:00 bis 09:00");
  const kand = K.ankunftKandidaten(A, W, {jetzt: Date.UTC(2026, 10, 2, 12, 0)});
  assert.ok(kand.length > 0);
  kand.forEach(k => {
    assert.equal(k.to - k.from, A.to - A.from);
    for (let t = k.from; t <= k.to; t += 60000) assert.ok(!K.istNacht(W, t), "kein Nachtbonus " + K.fmtZeit(t));
  });
  const b = K.bewerteAnkunft(szenario({}), kand[0]);
  assert.ok(b && typeof b.geadelt === "number" && typeof b.sitzungen === "number");
  assert.ok(K.besser({geadelt: 3, aussen: 5, nachtAussen: 0, sitzungen: 4, dauerMin: 9}, {geadelt: 2, aussen: 0, nachtAussen: 0, sitzungen: 1, dauerMin: 1}, "standard"));
  assert.ok(K.besser({geadelt: 2, aussen: 0, nachtAussen: 0, sitzungen: 1, dauerMin: 1}, {geadelt: 3, aussen: 5, nachtAussen: 2, sitzungen: 4, dauerMin: 9}, "nachtruhe"));
});

/* ---------- Einstellungen je Spieler, gleicher Spieler für Clean-Off und Train (Dennis 03.11.2026 15:00/15:12) ---------- */
const vomTrainSpieler = r => r.items.filter(i => i.kind === "clean" && r.items.some(x => x.kind === "ag" && x.t.id === i.t.id && x.att === i.att)).length;

test("Je Spieler: Clean-Offs als Beitrag je Ziel (2b) oder für eigene AG-Ziele (2a)", () => {
  const ohne = szenario({});
  ohne.attackers[0].cleanModus = "beitrag"; ohne.attackers[0].cleanN = 0;      // Alpha stellt keine Clean-Offs
  const r = K.plan(ohne);
  assert.deepEqual(K.pruefePlan(r, ohne), []);
  assert.ok(r.items.filter(i => i.kind === "clean").every(i => i.att === 102));
  const eins = szenario({});
  eins.attackers.forEach(a => { a.cleanModus = "beitrag"; a.cleanN = 1; });   // je Ziel höchstens eine von jedem
  const r1 = K.plan(eins);
  assert.deepEqual(K.pruefePlan(r1, eins), []);
  r1.ziele.filter(z => z.geadelt).forEach(z => {
    const offs = r1.items.filter(i => i.kind === "clean" && i.t.id === z.id);
    assert.ok(new Set(offs.map(i => i.att)).size === offs.length, "höchstens eine Clean-Off je Spieler und Ziel");
  });
  const eigene = szenario({});
  eigene.attackers[0].cleanModus = "eigene"; eigene.attackers[0].cleanN = 1;   // Alphas AG-Ziele mit einer Clean-Off
  const r2 = K.plan(eigene);
  assert.deepEqual(K.pruefePlan(r2, eigene), []);
  r2.ziele.filter(z => z.geadelt).forEach(z => {
    const train = r2.items.find(i => i.kind === "ag" && i.t.id === z.id);
    assert.equal(z.clean, train.att === 101 ? 1 : 2, "Ziel von " + train.att);
  });
  assert.ok(!r2.warnings.some(w => w.art === "richtwert"));
});

test("Je Spieler: Fakes höchstens je Dorf (3a) oder je Fakeziel (3b)", () => {
  const dorf = szenario({});
  dorf.attackers[0].fakeModus = "dorf"; dorf.attackers[0].fakeN = 1;
  const r = K.plan(dorf);
  assert.deepEqual(K.pruefePlan(r, dorf), []);
  const je = new Map();
  r.items.filter(i => i.kind === "fake" && i.att === 101).forEach(i => je.set(i.v.id, (je.get(i.v.id) || 0) + 1));
  assert.ok([...je.values()].every(n => n <= 1) && je.size > 0);
  const ziel = szenario({fakes_per_village: 1});
  ziel.attackers[1].fakeModus = "ziel"; ziel.attackers[1].fakeN = 1;          // Beta je Fakeziel 1, Alpha 1 aus der Konfig
  const r2 = K.plan(ziel);
  assert.deepEqual(K.pruefePlan(r2, ziel), []);
  const proZiel = new Map();
  r2.items.filter(i => i.kind === "fake").forEach(i => { const k = i.t.id + ":" + i.att; proZiel.set(k, (proZiel.get(k) || 0) + 1); });
  assert.ok([...proZiel.values()].every(n => n <= 1), "je Ziel höchstens 1 von Beta und 1 von den übrigen");
  assert.ok([...proZiel.keys()].some(k => k.endsWith(":102")) && [...proZiel.keys()].some(k => k.endsWith(":101")));
});

test("Clean-Offs möglichst vom Spieler des Trains", () => {
  const r = K.plan(szenario({}));
  const clean = r.items.filter(i => i.kind === "clean").length;
  assert.ok(vomTrainSpieler(r) * 2 > clean, vomTrainSpieler(r) + " von " + clean + " vom Train-Spieler");
});

test("Export für DS Workbench: Format aus Dennis' Beispielzeilen (09.11.2026, Dorf-IDs ersetzt) und gleiche Befehle wie im DS-Ultimate-Export", () => {
  const u = x => Object.assign(Object.fromEntries(K.UNITS.map(n => [n, 0])), x);
  const T = 1793603100000;
  const items = [
    {kind: "clean", slow: "ram", v: {id: 1001}, t: {id: 2001}, arrivalMs: T, units: u({axe: 6000, spy: 10, light: 2700, ram: 350})},
    {kind: "ag", slow: "snob", v: {id: 1002}, t: {id: 2002}, arrivalMs: T, units: u({axe: 100, snob: 1})},
    {kind: "fake", slow: "catapult", v: {id: 1003}, t: {id: 2003}, arrivalMs: T, units: u({spy: 22, catapult: 17})},
  ];
  assert.equal(K.toWB(items),
    "1001&2001&ram&1793603100000&8&false&false&spear=MA==/sword=MA==/axe=NjAwMA==/archer=MA==/spy=MTA=/light=MjcwMA==/marcher=MA==/heavy=MA==/ram=MzUw/catapult=MA==/knight=MA==/snob=MA==/militia=MA==\n" +
    "1002&2002&snob&1793603100000&11&false&false&spear=MA==/sword=MA==/axe=MTAw/archer=MA==/spy=MA==/light=MA==/marcher=MA==/heavy=MA==/ram=MA==/catapult=MA==/knight=MA==/snob=MQ==/militia=MA==\n" +
    "1003&2003&ram&1793603100000&14&false&false&spear=MA==/sword=MA==/axe=MA==/archer=MA==/spy=MjI=/light=MA==/marcher=MA==/heavy=MA==/ram=MA==/catapult=MTc=/knight=MA==/snob=MA==/militia=MA==\n");
  const d = K.toDSU(items).items;
  assert.deepEqual(d.map(x => [x.source, x.destination, x.slowest_unit, x.arrival_time, x.type, x.ms]),
    [[1001, 2001, 8, 1793603100, 8, 0], [1002, 2002, 11, 1793603100, 11, 0], [1003, 2003, 8, 1793603100, 14, 0]]);
  // Millisekunden der AG-Abstände bleiben in der Ankunft erhalten, leere Auswahl ergibt leeren Text
  assert.ok(K.toWB([Object.assign({}, items[1], {arrivalMs: T + 200})]).startsWith("1002&2002&snob&1793603100200&11&"));
  assert.equal(K.toWB([]), "");
});

// v0.6 (Dennis 09.11.2026): mehrere Ankunftszeiträume, Fakes verteilt (1a), reine Fake-Pläne, Fakes je Herkunftsdorf
const zweiZeitraeume = () => [K.parseAnkunft("03.11.2026 08:00:00:000 bis 09:00:00:000"), K.parseAnkunft("03.11.2026 11:00:00:000 bis 12:00:00:000")];
// Fakes gehen vor der Sitzung des ersten AG los, mit einer Sitzungspause Abstand (Dennis 08.12.2026 16:27); Grenze im Plan
const fakeGrenze = r => {
  const ags = r.items.filter(i => i.kind === "ag");
  if (!ags.length) return Infinity;
  const ag = ags.reduce((m, i) => (i.sendMs < m.sendMs ? i : m), ags[0]);
  const sitz = K.sitzungenAus(r.items.filter(i => i.att === ag.att && i.kind !== "fake").map(i => i.sendMs).sort((a, b) => a - b));
  return sitz.find(([x, y]) => ag.sendMs >= x && ag.sendMs <= y)[0] - K.SITZUNG_PAUSE_MS;
};
const reinerFakePlan = cfg => {
  const input = szenario(Object.assign({fake_modus: "herkunft", fakes_per_village: 2}, cfg),
    {windows: K.parseFenster("02.11.2026 16:00 bis 23:30").fenster, arrivals: zweiZeitraeume()});
  input.fakeTargets = input.fakeTargets.concat(input.agTargets);
  input.agTargets = [];
  return input;
};

test("v0.6: reiner Fake-Plan über zwei Ankunftszeiträume, Spieler verteilt, alle Regeln eingehalten", () => {
  const input = reinerFakePlan({});
  const r = K.plan(input);
  assert.ok(!r.fehler, r.fehler);
  assert.ok(r.items.length > 0 && r.items.every(i => i.kind === "fake"));
  assert.deepEqual(K.pruefePlan(r, input), []);
  const A = input.arrivals, inZeitraum = ms => A.findIndex(a => ms >= a.from && ms <= a.to);
  r.items.forEach(i => assert.ok(inZeitraum(i.arrivalMs) >= 0, "Ankunft in einem der Zeiträume"));
  assert.equal(new Set(r.items.map(i => inZeitraum(i.arrivalMs))).size, 2, "beide Zeiträume genutzt");
  [101, 102].forEach(a => assert.ok(r.fakeSitzungen.some(z => z.att === a), "beide Spieler schicken"));
  r.fakeSitzungen.forEach(z => assert.ok(z.bis - z.von <= 3600000, "keine Fake-Sitzung über eine Stunde"));
});

// Truppen unterwegs aus der Befehlsübersicht (Dennis 03.12.2026 11:42 bis 11:44), synthetische Zeilen im Format der Übersicht
const BEF_UEB = [
  "Befehl (6)\tHerkunftsdorf\tAnkunft",
  "   Rückkehr von Feinddorf (605|512) K56 \t[001] Heim A (500|500) K55\theute um 18:00:00:000\t0\t0\t3000\t0\t50\t1500\t0\t0\t200\t0\t0\t0",
  "   Rückkehr von Feinddorf (605|512) K56 \t[002] Heim B (500|505) K55\theute um 15:00:00:000\t0\t0\t0\t0\t9\t0\t0\t0\t0\t6\t0\t0",
  "   Angriff auf Ziel (510|500) K55 \t[003] Heim C (500|510) K55\theute um 16:00:00:000\t0\t0\t6000\t0\t0\t3000\t0\t0\t300\t0\t0\t1",
  "   Angriff auf Ziel (510|500) K55 \t[004] Heim D (500|511) K55\theute um 16:00:00:500\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t1",
  "   Angriff auf Ziel (510|500) K55 \t[004] Heim D (500|511) K55\theute um 16:00:00:600\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t1",
  "   Unterstützung für Freund (490|490) K44 \t[005] Heim E (500|512) K55\theute um 17:00:00:000\t5000\t5000\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0",
  "Serverzeit: 12:00:00 02/11/2026"].join("\n");
test("Truppen unterwegs: Rückkehr voll, laufende Angriffe mit Prozent, AG-Train ohne das letzte AG, Fakes zählen nicht", () => {
  const now = Date.UTC(2026, 10, 2, 11, 0);   // 12:00 Serverzeit
  const b = K.parseBefehleAlle(BEF_UEB, now);
  assert.deepEqual(b.befehle.map(x => x.art), ["rueck", "rueck", "angriff", "angriff", "angriff", "unterstuetzung"]);
  assert.equal(K.parseBefehle(BEF_UEB, now).befehle.length, 3, "parseBefehle wie bisher nur Angriffe");
  assert.equal(b.befehle[2].von.x * 1000 + b.befehle[2].von.y, 500510);
  const r = K.rueckkehr(b.befehle, {prozent: 50, now, world: W});
  const a = r.je.get(500500), c = r.je.get(500510), d = r.je.get(500511);
  assert.equal(a.units.axe, 3000, "Rückkehr voll");
  assert.equal(K.fmtZeit(a.ab).slice(11, 19), "18:00:00");
  assert.ok(!r.je.has(500505) && r.ignoriert.klein === 2, "Fake-Rückkehr und das verbrauchte AG blockieren nichts");
  assert.equal(c.units.axe, 3000, "laufende Off zu 50 %");
  assert.equal(c.units.snob, 1, "AG aus Dorf C kommt zurück, das letzte (Dorf D, 16:00:00:600) erobert");
  assert.equal(d.units.snob, 1, "von zwei AGs aus D kommt eines zurück");
  assert.ok(c.ab > b.befehle[2].arrivalMs, "zurück erst nach Ankunft plus Laufzeit");
  assert.equal(r.ignoriert.unterstuetzung, 1);
  const r0 = K.rueckkehr(b.befehle, {prozent: 0, now, world: W});
  assert.equal(r0.je.get(500510).units.axe, 0, "0 %: nur das AG zählt");
  assert.ok(!K.rueckkehr(b.befehle, {prozent: 100, now: Date.UTC(2026, 10, 2, 18, 0), world: W}).je.has(500500), "schon zurück: zählt nicht doppelt");
});

test("Truppen unterwegs: Zeitbezug ist das Einfügen der Truppenübersicht, nicht das Neuladen (Dennis 03.12.2026 15:09)", () => {
  const eingefuegt = Date.UTC(2026, 10, 2, 11, 0), spaeter = Date.UTC(2026, 10, 2, 18, 30);   // 12:00 eingefügt, 19:30 neu geladen
  const b = K.parseBefehleAlle(BEF_UEB, eingefuegt);
  const r = K.rueckkehr(b.befehle, {prozent: 100, now: spaeter, stand: eingefuegt, world: W});
  const a = r.je.get(500500);
  assert.ok(a && a.units.axe === 3000, "um 18:00 zurück, nach der Truppenübersicht: steht nicht darin und zählt");
  assert.ok(a.ab < spaeter, "und ist sofort verfügbar");
  assert.ok(!K.rueckkehr(b.befehle, {prozent: 100, now: spaeter, world: W}).je.has(500500), "ohne Zeit der Truppenübersicht wie bisher: jetzt");
  const neu = K.rueckkehr(b.befehle, {prozent: 100, now: spaeter, stand: Date.UTC(2026, 10, 2, 17, 30), world: W});
  assert.ok(!neu.je.has(500500), "Truppenübersicht nach der Rückkehr eingefügt: steht darin, zählt nicht doppelt");
  // „heute um“: mit der Zeile „Serverzeit“ (ganze Seite kopiert) gilt deren Tag; ohne sie der Tag, an dem eingefügt wurde (die Seite
  // gibt die Zeit des Einfügens mit, sonst verrutschte „heute“ beim Neuladen am nächsten Tag um einen Tag)
  assert.equal(K.parseBefehleAlle(BEF_UEB, eingefuegt + 86400000).befehle[0].arrivalMs, b.befehle[0].arrivalMs, "Serverzeit-Zeile bestimmt den Tag");
  const ohneSz = BEF_UEB.split("\n").filter(z => !/^Serverzeit/.test(z)).join("\n");
  assert.equal(K.parseBefehleAlle(ohneSz, eingefuegt).befehle[0].arrivalMs, b.befehle[0].arrivalMs, "ohne Serverzeit: Tag des Einfügens");
});

test("Truppen unterwegs: Offs und AGs eines Dorfs erst ab der Rückkehr, Fakes aus den Truppen daheim", () => {
  const input = szenario({});
  const basis = K.plan(input);
  const agDorf = basis.items.find(i => i.kind === "ag").v.id;
  const offDorf = basis.items.find(i => i.kind === "clean" && i.v.id !== agDorf).v.id;
  const dorf = id => input.attackers.flatMap(a => a.villages).find(v => v.id === id);
  const erstes = id => Math.min(...basis.items.filter(i => i.v.id === id && i.kind !== "fake").map(i => i.sendMs));
  // Rückkehr 10 Minuten nach dem bisher ersten Abschicken: alle Offs und AGs dieser Dörfer danach (oder gar nicht)
  dorf(agDorf).ab = erstes(agDorf) + 600000;
  dorf(offDorf).ab = erstes(offDorf) + 600000;
  const r = K.plan(input);
  assert.ok(!r.fehler, r.fehler);
  assert.deepEqual(K.pruefePlan(r, input), []);
  r.items.filter(i => i.kind !== "fake" && (i.v.id === agDorf || i.v.id === offDorf)).forEach(i => assert.ok(i.sendMs >= dorf(i.v.id).ab, "nach der Rückkehr"));
  // Rückkehr nach allem: das Dorf schickt keine Off und kein AG mehr, Fakes aus den Truppen daheim gehen weiter
  const spaet = szenario({});
  const s = spaet.attackers.flatMap(a => a.villages).find(v => v.id === offDorf);
  s.ab = Date.UTC(2026, 10, 9);
  s.unitsHeim = Object.assign({}, s.units, {axe: 0, light: 0});
  const rs = K.plan(spaet);
  assert.equal(rs.items.filter(i => i.v.id === offDorf && i.kind !== "fake").length, 0);
  assert.deepEqual(K.pruefePlan(rs, spaet), []);
});

test("Train-Form „ganze Trains, Rest aus mehreren Dörfern“: Reste werden zu Trains (Dennis 03.12.2026 12:39, 1a)", () => {
  const mk = form => {
    const inp = szenario({train_form: form});
    const set = (id, n) => inp.attackers.forEach(a => a.villages.forEach(v => { if (v.id === id) { v.nobles = n; v.units = Object.assign({}, v.units, {snob: n}); } }));
    set(1, 5); set(2, 3); set(21, 2); set(10, 2);   // 12 AGs, nur ein Dorf mit einem ganzen Train
    return inp;
  };
  const ganz = K.plan(mk("ganz")), inp = mk("gemischt"), r = K.plan(inp);
  assert.equal(ganz.stats.geadelt, 1);
  assert.equal(r.stats.geadelt, 3, "alle 12 AGs genutzt");
  assert.deepEqual(K.pruefePlan(r, inp), []);
  const ags = id => r.items.filter(i => i.kind === "ag" && i.t.id === id);
  const ziele = r.ziele.filter(z => z.geadelt);
  assert.ok(ziele.some(z => new Set(ags(z.id).map(i => i.v.id)).size === 1), "ein ganzer Train aus einem Dorf");
  assert.ok(ziele.some(z => new Set(ags(z.id).map(i => i.v.id)).size > 1), "Rest aus mehreren Dörfern");
  ziele.forEach(z => assert.equal(ags(z.id).length, 4));
});

test("Weniger Clean-Offs: Ziele mit voller Off im Train bekommen die knappen Clean-Offs zuletzt (Dennis 03.12.2026 12:20)", () => {
  const inp = szenario({split_full: true, clean_per_target: 2});
  inp.attackers.forEach(a => { a.villages = a.villages.filter(v => ![8, 22, 23].includes(v.id)); });   // Offs knapp
  const r = K.plan(inp);
  assert.deepEqual(K.pruefePlan(r, inp), []);
  const g = r.ziele.filter(z => z.geadelt);
  assert.ok(g.some(z => z.offImTrain), "ein Train trägt eine Off");
  g.forEach(z => assert.ok(z.offImTrain ? z.clean >= 1 : z.clean >= 2, "ohne Off im Train volle Clean-Offs"));
  assert.ok(g.some(z => z.offImTrain && z.clean === 1), "die Off im Train ersetzt die zweite Clean-Off");
  assert.equal(r.knapp.unterRichtwert, 0, "zählt als erfüllt");
  // „weniger Ziele“ unverändert: dort zählt die Off im Train nicht
  const b = K.plan(Object.assign({}, inp, {cfg: Object.assign({}, inp.cfg, {clean_knapp: "weniger_ziele"})}));
  b.ziele.filter(z => z.geadelt).forEach(z => assert.ok(z.clean >= 2));
});

test("Mindestzahl Clean-Offs ist Pflicht: Off im Train zählt nicht, sonst weniger Ziele (Dennis 03.12.2026 21:34)", () => {
  const inp = szenario({split_full: true, clean_per_target: 2});
  inp.attackers.forEach(a => { a.villages = a.villages.filter(v => ![8, 22, 23].includes(v.id)); });
  const r = K.plan(inp);
  assert.equal(r.knapp.unterRichtwert, 0, "ohne Pflicht: Ziel mit Off im Train und einer Clean-Off gilt als erfüllt");
  const pf = Object.assign({}, inp, {cfg: Object.assign({}, inp.cfg, {clean_pflicht: true})}), p = K.plan(pf);
  assert.deepEqual(K.pruefePlan(p, pf), []);
  const g = p.ziele.filter(z => z.geadelt);
  assert.ok(g.length >= 1 && g.length < r.stats.geadelt, "weniger Ziele: " + g.length + " statt " + r.stats.geadelt);
  g.forEach(z => assert.ok(z.clean - z.zusatz >= 2, "Ziel " + z.x + "|" + z.y + ": " + z.clean + " Clean-Offs"));
  assert.ok(p.knapp.gestrichen >= 1);
  assert.ok(p.ziele.some(z => !z.geadelt && /Variante weniger Ziele/.test(z.grund)), "Grund beim gestrichenen Ziel");
  assert.equal(p.cfg.clean_pflicht, true, "steht im Plan, die Seite liest es");
  // Pflicht schlägt clean_knapp: gleiches Ergebnis wie „weniger Ziele“
  const b = K.plan(Object.assign({}, inp, {cfg: Object.assign({}, inp.cfg, {clean_knapp: "weniger_ziele"})}));
  assert.equal(b.items.length, p.items.length);
  assert.equal(b.stats.geadelt, p.stats.geadelt);
});

test("Zeitraum „ab jetzt“: Start ist der Zeitpunkt der Rechnung (Dennis 03.12.2026 12:00)", () => {
  const now = Date.UTC(2026, 11, 3, 11, 0, 30);   // 12:00:30 Serverzeit
  const z = {vonDatum: "", vonZeit: "", bisDatum: "", bisZeit: "18:00", abJetzt: true};
  const r = K.zeitraumAusFeldern(z, false, now);
  assert.equal(K.fmtZeit(r.from), "03.12.2026 12:00:30");
  assert.equal(K.fmtZeit(r.to), "03.12.2026 18:00:00");
  // Ende früher am Tag: über Mitternacht
  assert.equal(K.fmtZeit(K.zeitraumAusFeldern(Object.assign({}, z, {bisZeit: "02:00"}), false, now).to), "04.12.2026 02:00:00");
  const offen = K.zeitraumAusFeldern(Object.assign({}, z, {bisZeit: ""}), false, now);
  assert.deepEqual([offen.from, offen.to, offen.offen], [now, now + K.OFFEN_MS, true]);
  assert.equal(K.zeitraumAusFeldern(Object.assign({}, z, {abJetzt: false}), false, now).fehler, "Starttag fehlt");
});

test("Ohne Fakes planen: keine Fakes, Offs und AGs wie mit Fakes (Dennis 02.12.2026)", () => {
  const input = szenario({});
  const mit = K.plan(input);
  assert.ok(mit.items.some(i => i.kind === "fake"), "Szenario hat Fakes");
  const ohneIn = Object.assign({}, input, {cfg: Object.assign({}, input.cfg, {ohne_fakes: true})});
  const ohne = K.plan(ohneIn);
  assert.ok(!ohne.fehler, ohne.fehler);
  assert.equal(ohne.items.filter(i => i.kind === "fake").length, 0);
  assert.deepEqual(K.pruefePlan(ohne, ohneIn), []);
  assert.equal(ohne.stats.geadelt, mit.stats.geadelt);
  assert.ok(ohne.items.filter(i => i.kind !== "fake").length > 0);
  // reiner Fakeplan ohne Fakes: nichts zu planen, kein Absturz
  const rf = K.plan(Object.assign(reinerFakePlan({}), {cfg: {ohne_fakes: true}}));
  assert.ok(rf.fehler || rf.items.length === 0);
  assert.equal(K.CFG_DEFAULT.ohne_fakes, false);
});

test("Ankunft „jeden Tag“: nur die Uhrzeit zählt, je Tag ein Zeitraum, nur für Fakes (Dennis 22.11.2026 16:02)", () => {
  const tg = Object.assign(K.taeglichAusFeldern({vonZeit: "08:00", bisZeit: "12:00"}), {fake: true});
  const input = reinerFakePlan({});
  input.arrivals = [tg];
  const tage = K.ankunftsListe(input);   // heute 08 bis 12 Uhr ist schon vorbei, Abschicken bis 23:30 plus Laufzeit: 03.11.
  assert.deepEqual(tage.map(a => K.fmtZeit(a.from).slice(0, 10)), ["03.11.2026"]);
  // früher am Tag und längere Abschickzeiten: ein Zeitraum je Tag bis Abschickende plus längste Laufzeit
  const lang = Object.assign({}, input, {now: Date.UTC(2026, 10, 2, 5, 0), windows: K.parseFenster("02.11.2026 08:00 bis 04.11.2026 20:00").fenster});
  assert.deepEqual(K.ankunftsListe(lang).map(a => K.fmtZeit(a.from).slice(0, 10)), ["02.11.2026", "03.11.2026", "04.11.2026", "05.11.2026"]);
  assert.ok(tage.every(a => a.taeglich && !a.oa && a.fake && a.nr === 1));
  assert.ok(tage.every(a => K.fmtZeit(a.from).slice(11, 16) === "08:00" && K.fmtZeit(a.to).slice(11, 16) === "12:00"));
  const r = K.plan(input);
  assert.ok(!r.fehler, r.fehler);
  assert.ok(r.items.length > 0 && r.items.every(i => i.kind === "fake"));
  assert.deepEqual(K.pruefePlan(r, input), []);
  r.items.forEach(i => { const h = K.fmtZeit(i.arrivalMs).slice(11, 19); assert.ok(h >= "08:00:00" && h <= "12:00:00", "Ankunft " + h); });
  // über Mitternacht und Nachtbonus: ein Hinweis, nicht einer je Tag
  const nacht = Object.assign({}, input, {arrivals: [Object.assign(K.taeglichAusFeldern({vonZeit: "20:00", bisZeit: "02:00"}), {fake: true})]});
  const t2 = K.taeglichAm(nacht.arrivals[0], input.now, 0);
  assert.equal(t2.to - t2.from, 6 * 3600000);
  const rn = K.plan(nacht);
  assert.ok(!rn.fehler, rn.fehler);
  assert.equal(rn.warnings.filter(w => w.art === "nacht").length, 1);
  assert.match(rn.warnings.find(w => w.art === "nacht").text, /jeden Tag 20:00:00 bis 22:59:59/);
  // mit AG-Zielen reicht „jeden Tag“ nicht: Offs und AGs brauchen einen Zeitraum mit Tag
  const mitAG = szenario({}, {arrivals: [tg]});
  assert.match(K.plan(mitAG).fehler, /Offs und AGs angekreuzt/);
});

test("v0.6: Fakes je Herkunftsdorf: höchstens N je Dorf, nie zweimal dasselbe Ziel, Ziele gleichmäßig", () => {
  const input = reinerFakePlan({});
  const r = K.plan(input);
  const jeDorf = new Map(), jeZiel = new Map(), paare = new Set();
  r.items.forEach(i => {
    jeDorf.set(i.v.id, (jeDorf.get(i.v.id) || 0) + 1);
    jeZiel.set(i.t.id, (jeZiel.get(i.t.id) || 0) + 1);
    assert.ok(!paare.has(i.v.id + ">" + i.t.id), "Dorf " + i.v.id + " zweimal auf Ziel " + i.t.id); paare.add(i.v.id + ">" + i.t.id);
  });
  assert.ok([...jeDorf.values()].every(n => n <= 2));
  assert.ok([...jeDorf.values()].filter(n => n === 2).length >= jeDorf.size / 2, "die meisten Dörfer schicken 2");
  const z = [...jeZiel.values()];
  assert.ok(Math.max(...z) - Math.min(...z) <= 2, "Ziele gleichmäßig: " + z.join(","));
  // Einstellung je Spieler „höchstens 1 je eigenem Dorf“ gibt dessen Zahl vor
  const i2 = reinerFakePlan({}); i2.attackers[0].fakeModus = "dorf"; i2.attackers[0].fakeN = 1;
  const r2 = K.plan(i2);
  r2.items.filter(i => i.att === 101).forEach(i => assert.ok(r2.items.filter(x => x.v.id === i.v.id).length <= 1));
  assert.deepEqual(K.pruefePlan(r2, i2), []);
});

test("v0.6: gemischter Plan mit zwei Zeiträumen: Offs und AGs im ersten, Fakes in beiden erlaubt", () => {
  const input = szenario({}, {arrivals: zweiZeitraeume()});
  const r = K.plan(input);
  assert.ok(!r.fehler, r.fehler);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const A = input.arrivals[0];
  r.items.filter(i => i.kind !== "fake").forEach(i => assert.ok(i.arrivalMs >= A.from && i.arrivalMs <= A.to + 10000));
  assert.ok(r.ziele.some(z => z.geadelt));
  // Zeitraum über 1,5 Stunden ist erlaubt (Dennis 10.11.2026), Fakes dürfen dort ankommen
  const lang = szenario({}, {arrivals: [zweiZeitraeume()[0], K.parseAnkunft("03.11.2026 11:00:00:000 bis 13:00:00:000")]});
  const rl = K.plan(lang);
  assert.ok(!rl.fehler, rl.fehler);
  assert.deepEqual(K.pruefePlan(rl, lang), []);
});

// Häkchen je Ankunftszeitraum (Dennis 19.11.2026 00:06, Antworten 1c und 2b): „Offs und AGs“ und „Fakes“ je Zeitraum,
// bei mehreren Zeiträumen für Offs und AGs wählt der Rechner je Ziel
const zr = (text, oa, fake) => Object.assign(K.parseAnkunft(text), {oa, fake});
test("Häkchen je Zeitraum: Offs und AGs nur in Zeiträumen mit „Offs und AGs“, Fakes nur in denen mit „Fakes“", () => {
  const W1 = zr("03.11.2026 08:00:00:000 bis 09:00:00:000", false, true), W2 = zr("03.11.2026 08:30:00:000 bis 09:30:00:000", true, false);
  const input = szenario({}, {arrivals: [W1, W2]});
  const r = K.plan(input);
  assert.ok(!r.fehler, r.fehler);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const kern = r.items.filter(i => i.kind !== "fake"), fakes = r.items.filter(i => i.kind === "fake");
  assert.ok(kern.length && fakes.length);
  kern.forEach(i => assert.ok(i.arrivalMs >= W2.from - 16 * 60000 && i.arrivalMs <= W2.to + 10000, "Off oder AG in Zeitraum 2"));
  assert.ok(kern.some(i => i.arrivalMs > W1.to), "Offs und AGs nicht auf Zeitraum 1 beschränkt");
  fakes.forEach(i => assert.ok(i.arrivalMs >= W1.from && i.arrivalMs <= W1.to, "Fake in Zeitraum 1"));
  Object.values(r.ankZiel).forEach(a => assert.equal(a.nr, 2));
  // ohne Häkchen „Offs und AGs“ bei AG-Zielen: klare Meldung
  const ohne = K.plan(szenario({}, {arrivals: [Object.assign({}, W1, {oa: false})]}));
  assert.match(ohne.fehler, /Offs und AGs angekreuzt/);
  // ohne Angabe wie bisher: der erste für Offs und AGs, Fakes überall
  assert.deepEqual(K.ankunftsListe({arrivals: [W1, W2].map(a => ({from: a.from, to: a.to}))}).map(a => [a.nr, a.oa, a.fake]), [[1, true, true], [2, false, true]]);
});

test("Zeitraum je Ziel: Rechner wählt, nie schlechter als alle Ziele in einem Zeitraum; Vorgabe je Ziel gilt", () => {
  const W1 = zr("03.11.2026 08:00:00:000 bis 09:00:00:000", true, true), W2 = zr("03.11.2026 13:00:00:000 bis 14:00:00:000", true, true);
  const input = szenario({}, {arrivals: [W1, W2]});
  const r = K.plan(input);
  assert.ok(!r.fehler, r.fehler);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.ok(r.zeitraumWahl && r.zeitraumWahl.laeufe >= 3, "Suche gelaufen");
  const ids = input.agTargets.map(t => t.id);
  ids.forEach(id => assert.ok([1, 2].includes(r.ankZiel[id].nr)));
  // je Ziel alle Offs und AGs im selben Zeitraum
  ids.forEach(id => {
    const a = r.ankZiel[id];
    r.items.filter(i => i.kind !== "fake" && i.t.id === id).forEach(i => assert.ok(i.arrivalMs >= a.from - 16 * 60000 && i.arrivalMs <= a.to + 10000));
  });
  const wert = z => K.plan(Object.assign({}, input, {zielAnk: Object.fromEntries(ids.map(id => [id, z]))})).bewertung;
  [0, 1].forEach(z => assert.ok(!K.besser(wert(z), r.bewertung, "standard"), "alle in Zeitraum " + (z + 1) + " nicht besser"));
  // Vorgabe je Ziel (zielAnk) wird eingehalten
  const fest = Object.assign({}, input, {zielAnk: {901: 1, 902: 0, 903: 1, 904: 0}});
  const rf = K.plan(fest);
  assert.deepEqual(K.pruefePlan(rf, fest), []);
  assert.deepEqual(ids.map(id => rf.ankZiel[id].nr), [2, 1, 2, 1]);
  assert.ok(!rf.zeitraumWahl);
});

test("Häkchen je Abschickzeitraum: Fakes in ihren eigenen Zeiträumen, Offs und AGs in ihren (Dennis 19.11.2026 00:32)", () => {
  // Fake-Zeitraum vor dem für Offs und AGs: seit 08.12.2026 gehen Fakes nur vor dem ersten AG los (Dennis 14:52)
  const OA = K.parseFenster("02.11.2026 18:30 bis 23:30").fenster, FK = K.parseFenster("02.11.2026 14:00 bis 18:00").fenster;
  const inn = (w, ms) => w.some(([a, b]) => ms >= a && ms <= b);
  const input = szenario({}, {windows: OA, windowsFake: FK});
  const r = K.plan(input);
  assert.ok(!r.fehler, r.fehler);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const fakes = r.items.filter(i => i.kind === "fake"), kern = r.items.filter(i => i.kind !== "fake");
  assert.ok(fakes.length > 0 && kern.length > 0);
  fakes.forEach(i => assert.ok(inn(FK, i.sendMs) && !i.ausserhalb, "Fake im Fake-Zeitraum"));
  kern.forEach(i => assert.ok(inn(OA, i.sendMs) || i.ausserhalb, "Off oder AG im eigenen Zeitraum oder markiert"));
  // ohne windowsFake wie bisher: alle Zeiträume für alles
  const alt = szenario({}, {windows: OA.concat(FK)});
  assert.deepEqual(K.plan(alt).items.map(i => i.sendMs), K.plan(Object.assign({}, alt, {windowsFake: OA.concat(FK)})).items.map(i => i.sendMs));
  // Zeilen je Art
  const z = [{vonDatum: "02.11.2026", vonZeit: "18:30", bisDatum: "", bisZeit: "23:30", fake: false}, {vonDatum: "02.11.2026", vonZeit: "14:00", bisDatum: "", bisZeit: "18:00", oa: false}];
  assert.deepEqual(K.fensterAusZeilen(z, "oa").fenster, OA);
  assert.deepEqual(K.fensterAusZeilen(z, "fake").fenster, FK);
  assert.equal(K.fensterAusZeilen(z).fenster.length, 2);
});

test("Vorschlag andere Ankunft rechnet mit dem Vorschlag, auch wenn die Eingabe Zeiträume als Liste hat (19.11.2026)", () => {
  const A = K.parseAnkunft("03.11.2026 13:00:00:000 bis 14:00:00:000");
  const mitListe = szenario({}, {arrivals: [K.parseAnkunft("03.11.2026 08:00:00:000 bis 09:00:00:000")]});
  const ohneListe = szenario({});
  assert.deepEqual(K.bewerteAnkunft(mitListe, A), K.bewerteAnkunft(ohneListe, A));
  assert.notDeepEqual(K.bewerteAnkunft(mitListe, A), K.bewerteAnkunft(mitListe, mitListe.arrivals[0]));
});

test("Stammesmitglieder: eigene Zahl je Zieldorf, nachrangig, von Hand gewählte auch unter der Moral-Schwelle (Dennis 10.11.2026)", () => {
  const extra = manuell => [{id: 950, x: 470, y: 506, owner: 950, ownerPoints: 1000, ownerDays: 100, manuell},
                            {id: 951, x: 468, y: 506, owner: 951, ownerPoints: 400000, ownerDays: 100}];
  const plan = (manuell, n) => {
    const input = szenario({extra_fakes: true, moral_threshold: 0.95, fakes_per_village: 2, extra_fakes_per_village: n}, {extraFakeTargets: extra(manuell)});
    return [K.plan(input), input];
  };
  const auf = (r, id) => r.items.filter(i => i.kind === "fake" && i.t.id === id).length;
  const [r1, i1] = plan(false, 1);
  assert.equal(auf(r1, 950), 0, "unter der Moral-Schwelle ohne Auswahl kein Fake");
  assert.ok(auf(r1, 951) <= 1, "Stammesmitglied höchstens 1 Fake");
  assert.deepEqual(K.pruefePlan(r1, i1), []);
  const [r2, i2] = plan(true, 1);
  assert.ok(auf(r2, 950) === 1, "von Hand gewählt: 1 Fake trotz Moral");
  const fern = szenario({extra_fakes: true, moral_threshold: 0.95}, {extraFakeTargets: [{id: 970, x: 300, y: 300, owner: 970, ownerPoints: 1000, ownerDays: 100, manuell: true}]});
  assert.ok(K.plan(fern).warnings.some(w => /von Hand gewähltes Stammesmitglied ohne Fake/.test(w.text)), "Hinweis bei Mitglied ohne Fake");
  const [r3] = plan(true, 3);
  assert.ok(auf(r3, 951) > 1, "Zahl je Zieldorf für Stammesmitglieder einstellbar");
  // Pflicht- und weitere Fakeziele haben Vorrang: sie bekommen mit und ohne Stammesmitglieder gleich viele Fakes
  const ohne = K.plan(szenario({fakes_per_village: 2}));
  i2.fakeTargets.forEach(t => assert.ok(auf(r2, t.id) >= Math.min(2, auf(ohne, t.id)), "Ziel " + t.id));
});

test("Nie im Nachtbonus ankommen: „bis 23:00:00“ heißt höchstens 22:59:59, sonst kürzen oder ablehnen (Dennis 10.11.2026)", () => {
  const mit = ank => szenario({}, {arrival: K.parseAnkunft(ank)});
  const a = mit("03.11.2026 22:00:00:000 bis 23:00:00:000"), r = K.plan(a);
  assert.ok(!r.fehler && r.items.length > 0);
  r.items.forEach(i => assert.ok(!K.istNacht(W, i.arrivalMs) && i.arrivalMs < a.arrival.to, "Ankunft vor 23 Uhr"));
  assert.ok(!r.warnings.some(w => /ragt in den Nachtbonus/.test(w.text)), "Ende 23:00:00 gilt nicht als Kürzung");
  assert.deepEqual(K.pruefePlan(r, a), []);
  const b = K.plan(mit("03.11.2026 22:30:00:000 bis 23:30:00:000"));
  assert.ok(b.warnings.some(w => /ragt in den Nachtbonus/.test(w.text)) && b.items.every(i => !K.istNacht(W, i.arrivalMs)));
  const c = K.plan(mit("04.11.2026 07:30:00:000 bis 08:30:00:000"));
  assert.ok(c.items.length > 0 && c.items.every(i => !K.istNacht(W, i.arrivalMs)), "morgens erst ab 08:00");
  assert.ok(/Nachtbonus/.test(K.plan(mit("03.11.2026 23:30:00:000 bis 00:30:00:000")).fehler || ""), "ganz in der Nacht abgelehnt");
  assert.ok(/Nachtbonus/.test(K.plan(mit("03.11.2026 23:00:00:000")).fehler || ""), "Zeitpunkt 23:00:00 abgelehnt");
  const e = K.parseAnkunft("03.11.2026 22:00:00:000 bis 23:00:00:000"), z = K.tagesTeile(W, e);
  assert.equal(z.length, 1);
  assert.equal(K.fmtZeit(z[0].to, true).slice(11), "22:59:59:999");
  assert.equal(K.nachtGekuerzt(e, z), false);
  // langer Zeitraum über die Nacht: zwei Tagesteile, reiner Fake-Plan landet nur darin
  const ueber = K.parseAnkunft("03.11.2026 20:00:00:000 bis 04.11.2026 10:00:00:000"), t2 = K.tagesTeile(W, ueber);
  assert.deepEqual(t2.map(x => [K.fmtZeit(x.from).slice(11, 19), K.fmtZeit(x.to).slice(11, 19)]), [["20:00:00", "22:59:59"], ["08:00:00", "10:00:00"]]);
  const fp = reinerFakePlan({}); fp.arrivals = [ueber]; fp.windows = K.parseFenster("03.11.2026 08:00 bis 23:30").fenster;
  const rf = K.plan(fp);
  assert.ok(!rf.fehler && rf.items.length > 0 && rf.items.every(i => !K.istNacht(W, i.arrivalMs)));
  assert.deepEqual(K.pruefePlan(rf, fp), []);
});

test("Fakes: höchstens 4 je Dorf, Ziele je Angreifer über die Zielspieler gestreut (Dennis 10.11.2026)", () => {
  const dorf = (id, x, y) => ({id, name: "D" + id, x, y, pts: 9000, units: truppen({catapult: 200, spy: 200, axe: 100}), nobles: 0});
  const A = {id: 101, name: "A", points: 300000, villages: [], rollen: {off: false, ag: false, fake: true}};
  const B = {id: 102, name: "B", points: 300000, villages: [], rollen: {off: false, ag: false, fake: true}};
  for (let k = 0; k < 8; k++) { A.villages.push(dorf(1 + k, 490 + (k % 3), 498 + k)); B.villages.push(dorf(21 + k, 490 + (k % 3), 516 + k)); }
  // A liegt näher an Spieler 900, B näher an Spieler 950; ohne Streuung fakt A nur 900 und B nur 950
  const ziele = [];
  for (let k = 0; k < 10; k++) { ziele.push({id: 901 + k, x: 468 + (k % 4), y: 497 + k, owner: 900}); ziele.push({id: 951 + k, x: 468 + (k % 4), y: 515 + k, owner: 950}); }
  const input = {world: W, cfg: {seed: 3, fakes_per_village: 2}, attackers: [A, B], agTargets: [], fakeTargets: ziele, extraFakeTargets: [],
    arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 14:00:00:000"), windows: K.parseFenster("02.11.2026 08:00 bis 23:30").fenster, now: Date.UTC(2026, 10, 2, 6, 0)};
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.items.length, 40, "jedes Ziel 2 Fakes");
  const jeDorf = new Map(); r.items.forEach(i => jeDorf.set(i.v.id, (jeDorf.get(i.v.id) || 0) + 1));
  assert.ok(Math.max(...jeDorf.values()) <= 4, "höchstens 4 Fakes je Dorf");
  r.items.forEach(i => assert.ok(i.units.spy >= 1 && i.units.ram === 0, "Späher dabei, keine Ramme bei freien Katapulten"));
  [101, 102].forEach(a => {
    const m = {}; r.items.filter(i => i.att === a).forEach(i => { m[i.t.owner] = (m[i.t.owner] || 0) + 1; });
    const n = Object.values(m), s = n.reduce((x, y) => x + y, 0);
    assert.equal(n.length, 2, "Angreifer " + a + " fakt beide Zielspieler: " + JSON.stringify(m));
    assert.ok(Math.max(...n) / s <= 0.75, "Angreifer " + a + " höchstens 75 % auf einem Zielspieler: " + JSON.stringify(m));
  });
  input.cfg.fakes_max_je_dorf = 2;
  const r2 = K.plan(input), je2 = new Map(); r2.items.forEach(i => je2.set(i.v.id, (je2.get(i.v.id) || 0) + 1));
  assert.ok(Math.max(...je2.values()) <= 2, "Obergrenze aus der Konfig");
});

test("Laufzeit-Richtwerte für Offs und AGs: überschritten nur, wenn nötig, dann markiert (Dennis 11.11.2026, 2.1a und 2.2a)", () => {
  const ohne = K.plan(szenario({}));
  const lauf = (r, k) => Math.max(...r.items.filter(i => i.kind === k).map(i => i.travelMs));
  // Grenze über allen Laufzeiten: nichts markiert, gleicher Plan
  const weit = K.plan(szenario({max_lauf_off_h: 20, max_lauf_ag_h: 20, lauf_ag_art: "richtwert"}));
  assert.equal(weit.items.filter(i => i.zuLang).length, 0);
  assert.deepEqual(weit.items.map(i => i.sendMs), ohne.items.map(i => i.sendMs));
  // Grenze unter allen Laufzeiten: genauso viele Ziele geadelt, alle Clean-Offs und AGs markiert, Hinweis
  const input = szenario({max_lauf_off_h: 1, max_lauf_ag_h: 1, lauf_ag_art: "richtwert"});
  const eng = K.plan(input);
  assert.deepEqual(K.pruefePlan(eng, input), []);
  assert.equal(eng.stats.geadelt, ohne.stats.geadelt);
  assert.equal(eng.items.filter(i => i.kind === "clean").length, ohne.items.filter(i => i.kind === "clean").length, "Clean-Offs bleiben beim Richtwert");
  eng.items.filter(i => i.kind !== "fake").forEach(i => assert.ok(i.zuLang, "markiert"));
  eng.items.filter(i => i.kind === "fake").forEach(i => assert.ok(!i.zuLang, "Fakes nie"));
  assert.ok(eng.warnings.some(w => w.art === "laufzeit" && /Offs 1 h, AGs 1 h/.test(w.text)));
  // nur die AG-Grenze: Offs bleiben unmarkiert (Off im Train zählt wie der AG)
  const ag = K.plan(szenario({max_lauf_ag_h: 1, lauf_ag_art: "richtwert"}));
  ag.items.forEach(i => assert.equal(!!i.zuLang, i.kind === "ag"));
  assert.ok(lauf(ag, "ag") > 3600000);
  // übrige Offs auf Nicht-AG-Dörfer: nie über dem Richtwert
  const rest0 = K.plan(szenario({rest_offs: "nicht_ag"})), rest1 = K.plan(szenario({rest_offs: "nicht_ag", max_lauf_off_h: 1}));
  assert.ok(rest0.items.some(i => i.kind === "rest"));
  assert.equal(rest1.items.filter(i => i.kind === "rest").length, 0);
});

test("Fake-Vorlauf: erste Fakes etwa so viele Stunden vor der ersten Off, der Rest in den Sitzungen (Dennis 11.11.2026, 1.1a und 1.2a)", () => {
  // Zeiträume ab 10 Uhr, damit 2 h vor der ersten Off noch im Zeitraum liegen (seit 13.11.2026 nur dort)
  const weit = {windows: K.parseFenster("02.11.2026 10:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster};
  // Rangfolge „laufzeit“ (bis 03.12.2026 Standard): stark bündeln zieht die erste Off hier vor, die frühesten Fakes können
  // nicht früher (geprüft unten über den Hinweis)
  const input = szenario({fakes_per_village: 3, fake_vorlauf_h: 2, zeit_rangfolge: "laufzeit"}, weit);
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const t0 = Math.min(...r.items.filter(i => i.kind !== "fake").map(i => i.sendMs));
  const f = r.items.filter(i => i.kind === "fake"), frueh = f.filter(i => i.sendMs < t0 - 3600000);
  assert.ok(frueh.length > 0, "frühe Fakes vorhanden");
  // „rund ein Viertel früh“ gilt seit 08.12.2026 nicht mehr: Fakes nie in der Sitzung des ersten AG, die übrigen gehen früh
  const erste = Math.min(...f.map(i => i.sendMs));
  // Toleranz 1,25 h: gestaffelte Offs (seit 13.11.2026) ziehen die erste Off bis zu 15 Minuten vor
  assert.ok(t0 - erste >= 1.25 * 3600000 && t0 - erste <= 3 * 3600000, "erste Fakes rund 2 h vorher: " + (t0 - erste) / 3600000);
  assert.ok(r.warnings.some(w => w.art === "vorlauf" && /Fake-Vorlauf 2 h/.test(w.text)));
  // Standard (stark bündeln): der Hinweis nennt den tatsächlichen Vorlauf
  const rb = K.plan(szenario({fakes_per_village: 3, fake_vorlauf_h: 2}, weit));
  const t0b = Math.min(...rb.items.filter(i => i.kind !== "fake").map(i => i.sendMs)), ersteB = Math.min(...rb.items.filter(i => i.kind === "fake").map(i => i.sendMs));
  const vorB = ((t0b - ersteB) / 3600000).toFixed(1).replace(".", ",").replace(",0", "");
  assert.ok(rb.warnings.some(w => w.art === "vorlauf" && w.text.includes("(" + vorB + " h vorher)")), rb.warnings.filter(w => w.art === "vorlauf").map(w => w.text).join(" | ") + " / " + vorB);
  // ohne Vorlauf: seit 08.12.2026 (Dennis 18:17, 2a) dürfen Fakes trotzdem in eigenen frühen Sitzungen losgehen
  const r0 = K.plan(szenario({fakes_per_village: 3}, weit));
  r0.items.filter(i => i.kind === "fake").forEach(i => assert.ok(i.sendMs <= fakeGrenze(r0)));
  // Spanne 1 bis 3 h (Dennis 12.11.2026): erste Fakes irgendwo dazwischen
  const rs = K.plan(szenario({fakes_per_village: 3, fake_vorlauf_h: 1, fake_vorlauf_bis_h: 3}, weit));
  const fs = rs.items.filter(i => i.kind === "fake"), t0s = Math.min(...rs.items.filter(i => i.kind !== "fake").map(i => i.sendMs));
  const vor = (t0s - Math.min(...fs.map(i => i.sendMs))) / 3600000;
  assert.ok(vor >= 0.9 && vor <= 3.6, "erste Fakes in der Spanne: " + vor);
  assert.ok(rs.warnings.some(w => w.art === "vorlauf" && /Fake-Vorlauf 1 bis 3 h/.test(w.text)));
  // so früh nicht erreichbar (Zeitraum da, aber Abschick vor jetzt): Hinweis statt Fehler
  const ganz = {windows: K.parseFenster("02.11.2026 00:00 bis 23:30").fenster};
  const r10 = K.plan(szenario({fakes_per_village: 3, fake_vorlauf_h: 10}, ganz)), r10o = K.plan(szenario({fakes_per_village: 3}, ganz));
  assert.ok(r10.warnings.some(w => w.art === "vorlauf" && /so früh keine Fakes möglich/.test(w.text)), r10.warnings.map(w => w.text).join(" | "));
  assert.equal(r10.items.filter(i => i.kind === "fake").length, r10o.items.filter(i => i.kind === "fake").length);
});

test("Zusätzliche Fake-Sitzungen, wenn die Off- und AG-Sitzungen nicht reichen (Dennis 13.11.2026 10:50, 1a)", () => {
  // Beta bekommt 40 Deff-Dörfer mit Katapulten, deren Fakes kaum in seine wenigen Sitzungen passen (wie bei einem echten Plan)
  const input = szenario({fakes_per_village: 3, fakes_max_je_dorf: 3}, {windows: K.parseFenster("02.11.2026 12:00 bis 23:30").fenster});
  const beta = input.attackers[1]; let id = 60000;
  for (let k = 0; k < 40; k++) beta.villages.push({id: id++, name: "BF" + k, x: 500 + (k % 8) * 2, y: 485 + Math.floor(k / 8) * 2, pts: 9000,
    units: {spear: 3000, sword: 3000, axe: 0, archer: 0, spy: 120, light: 0, marcher: 0, heavy: 500, ram: 0, catapult: 300, knight: 0, snob: 0}, nobles: 0});
  let f = 70000; input.fakeTargets = [];
  for (let k = 0; k < 40; k++) input.fakeTargets.push({id: f++, x: 468 + (k % 8) * 2, y: 494 + Math.floor(k / 8) * 3, owner: 900, pts: 8000});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  // seit 08.12.2026 (Dennis 18:17, 2a) bekommen Fakes eigene frühe Sitzungen ohne den Umweg über zusätzliche Fake-Sitzungen;
  // geprüft wird, dass sie gebündelt vor der Sitzung des ersten AG liegen
  const kern = K.sitzungenAus(r.items.filter(i => i.att === 102 && i.kind !== "fake").map(i => i.sendMs).sort((a, b) => a - b));
  const aussen = r.items.filter(i => i.att === 102 && i.kind === "fake" && !kern.some(([x, y]) => i.sendMs >= x - 600000 && i.sendMs <= y + 600000)).map(i => i.sendMs).sort((a, b) => a - b);
  assert.ok(aussen.length >= 10);
  let fenster = 0, start = -Infinity;
  aussen.forEach(t => { if (t > start + 3600000) { fenster++; start = t; } });
  assert.ok(fenster <= 3, "höchstens drei Fake-Sitzungen außerhalb: " + fenster);
  r.items.filter(i => i.kind === "fake").forEach(i => assert.ok(i.sendMs <= fakeGrenze(r)));
});

test("Fakes je Spieler aufstocken (Dennis 13.11.2026 09:27)", () => {
  // mit früher Fake-Sitzung: seit 08.12.2026 keine Fakes in der Sitzung des ersten AG (Dennis 16:27)
  const r0 = K.plan(szenario({fakes_per_village: 2, fake_vorlauf_h: 2}, {windows: K.parseFenster("02.11.2026 10:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster}));
  const n0 = r0.items.filter(i => i.kind === "fake" && i.att === 102).length;
  const input = szenario({fakes_per_village: 2, fake_vorlauf_h: 2}, {windows: K.parseFenster("02.11.2026 10:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster});
  input.attackers[1].fakeSoll = n0 + 6;
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const beta = r.items.filter(i => i.kind === "fake" && i.att === 102);
  // seit 08.12.2026 nur vor dem ersten AG, dadurch etwas weniger Platz (Dennis 14:52)
  assert.ok(beta.length > n0, "aufgestockt: " + n0 + " → " + beta.length);
  // Alpha unverändert, Betas Fakes in seinen Sitzungen (mit 10 Minuten Rand), nie zweimal dasselbe Ziel aus einem Dorf
  assert.equal(r.items.filter(i => i.kind === "fake" && i.att === 101).length, r0.items.filter(i => i.kind === "fake" && i.att === 101).length);
  const kern = K.sitzungenAus(r.items.filter(i => i.att === 102 && i.kind !== "fake").map(i => i.sendMs).sort((a, b) => a - b));
  const t0b = Math.min(...r.items.filter(i => i.kind !== "fake").map(i => i.sendMs));
  beta.forEach(i => assert.ok(i.sendMs <= fakeGrenze(r), "Fake vor der AG-Sitzung"));
  const paare = beta.map(i => i.v.id + ">" + i.t.id);
  assert.equal(new Set(paare).size, paare.length);
  assert.ok(r.fakeAufstocken.some(x => x.att === 102 && x.soll === n0 + 6 && x.ist > x.vorher), JSON.stringify(r.fakeAufstocken));
  // unerreichbar viel: Hinweis mit Zahl
  const i2 = szenario({fakes_per_village: 2}); i2.attackers[1].fakeSoll = 5000;
  const r2 = K.plan(i2);
  assert.deepEqual(K.pruefePlan(r2, i2), []);
  assert.ok(r2.warnings.some(w => w.art === "fakesoll" && /^Beta: \d+ von 5000 gewünschten Fakes.*; Grenze: \d+ Dörfer/.test(w.text)), r2.warnings.map(w => w.text).join(" | "));
  const g = r2.fakeAufstocken.find(x => x.att === 102).grund;
  assert.ok(g && g.truppen + g.sitzungen + g.ziele > 0);
});

test("Fake-Vorlauf nur in den Abschickzeiträumen des Spielers (Dennis 13.11.2026 01:12)", () => {
  // Alpha darf ab 10 Uhr, Beta erst ab 18 Uhr: 2 h vor der ersten Off des Plans hat nur Alpha einen Zeitraum
  const input = szenario({fakes_per_village: 3, fake_vorlauf_h: 2}, {windows: K.parseFenster("02.11.2026 10:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster});
  input.attackers[1].windows = K.parseFenster("02.11.2026 18:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster;
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const t0 = Math.min(...r.items.filter(i => i.kind !== "fake").map(i => i.sendMs));
  const von = id => r.items.filter(i => i.att === id), b = input.attackers[1].id;
  const betaKern = Math.min(...von(b).filter(i => i.kind !== "fake").map(i => i.sendMs)), betaFakes = von(b).filter(i => i.kind === "fake");
  // Beta: keine frühe Sitzung; seit 08.12.2026 keine Fakes in der Sitzung des ersten AG, also nur vor ihr (Dennis 16:27)
  assert.ok(betaFakes.every(i => i.sendMs >= betaKern - 31 * 60000), "Beta nicht früh");
  assert.ok(von(input.attackers[0].id).some(i => i.kind === "fake" && i.sendMs < t0 - 3600000), "Alpha schickt früh");
  assert.ok(r.warnings.some(w => w.art === "vorlauf" && /keine frühen Fakes bei Beta[^;]*kein Abschickzeitraum in dieser Spanne/.test(w.text)), r.warnings.map(w => w.text).join(" | "));
});

test("Übrige Offs zusätzlich auf AG-Ziele, wenigste Offs zuerst, nur in Zeiträumen und Sitzungen (Dennis 12.11.2026)", () => {
  const ohne = K.plan(szenario({clean_per_target: 1}));
  assert.equal(ohne.freieOffs.length, 5);
  assert.ok(ohne.warnings.some(w => w.art === "frei" && /^5 freie Offs/.test(w.text)));
  const input = szenario({clean_per_target: 1, uebrige_auf_ag: "alle"});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, ohne.stats.geadelt);
  const zusatz = r.items.filter(i => i.zusatz);
  assert.ok(zusatz.length > 0 && r.freieOffs.length < ohne.freieOffs.length);
  assert.ok(r.warnings.some(w => w.art === "zusatz" && new RegExp(zusatz.length + " freie Offs? zusätzlich").test(w.text)));
  zusatz.forEach(i => assert.equal(i.kind, "clean"));
  // Offs je Ziel: Clean-Offs plus Off im Train
  const offsJe = rr => rr.ziele.filter(z => z.geadelt).map(z => rr.items.filter(i => i.t.id === z.id && (i.kind === "clean" || (i.kind === "ag" && i.units.ram > 0))).length);
  // wenigste Offs zuerst über alle Ziele (Dennis 12.11.2026 20:55, vor eigenen Zielen): Offs je Ziel höchstens 1 auseinander
  const o2 = offsJe(r);
  assert.ok(Math.max(...o2) - Math.min(...o2) <= 1, "gleichmäßig: " + o2.join("/"));
  r.ziele.filter(z => z.geadelt).forEach(z => assert.equal(z.zusatz, r.items.filter(i => i.t.id === z.id && i.zusatz).length));
  const r1 = K.plan(szenario({clean_per_target: 1, uebrige_auf_ag: "alle", train_form: "ganz"}, {attackers: [input.attackers[0]]}));
  const o1 = offsJe(r1);
  assert.ok(Math.max(...o1) - Math.min(...o1) <= 1, "ein Spieler: gleichmäßig " + o1.join("/"));
  // nur innerhalb der Abschickzeiträume
  zusatz.forEach(i => assert.ok(K.ivHas(input.windows, i.sendMs), "zusätzliche Off im Abschickzeitraum"));
  // „nur in bestehende Sitzungen“: keine zusätzliche Sitzung, höchstens so viele zusätzliche Offs wie bei „alle“
  const is = szenario({clean_per_target: 1, uebrige_auf_ag: "sitzung"}), rs = K.plan(is);
  assert.deepEqual(K.pruefePlan(rs, is), []);
  assert.ok(rs.items.filter(i => i.zusatz).length <= zusatz.length);
  [101, 102].forEach(a => assert.ok((rs.sitzungen[a] || []).length <= (ohne.sitzungen[a] || []).length, "keine neue Sitzung für " + a));
  // Standard ist „alle“
  assert.equal(K.CFG_DEFAULT.uebrige_auf_ag, "alle");
  // eigener Zeitraum eines Spielers gilt auch für zusätzliche Offs
  const eigen = K.parseFenster("02.11.2026 19:00 bis 20:00").fenster;
  const i2 = szenario({uebrige_auf_ag: "alle"}, {windows: K.parseFenster("02.11.2026 16:00 bis 20:00").fenster});
  i2.attackers[1].windows = eigen;
  const r2 = K.plan(i2);
  r2.items.filter(i => i.att === 102 && i.zusatz).forEach(i => assert.ok(K.ivHas(eigen, i.sendMs), "Beta nur im eigenen Zeitraum"));
  // Laufzeit-Richtwert: zusätzliche Offs nie darüber
  const r3 = K.plan(szenario({clean_per_target: 1, uebrige_auf_ag: "alle", max_lauf_off_h: 1}));
  assert.equal(r3.items.filter(i => i.zusatz).length, 0);
  // Grund je freier Off (Dennis 12.11.2026 22:00): hier hält sie nur der Laufzeit-Richtwert
  assert.ok(r3.freieOffs.length > 0 && r3.freieOffs.every(o => o.grund === "laufzeit"), r3.freieOffs.map(o => o.grund).join(","));
  assert.ok(r3.warnings.some(w => w.art === "frei" && new RegExp(r3.freieOffs.length + " passen nur über dem Laufzeit-Richtwert").test(w.text)));
  // „Freie Offs trotzdem verteilen“ (erzwingen): auch über dem Richtwert, gleichmäßig, Regeln eingehalten
  const i4 = szenario({clean_per_target: 1, uebrige_auf_ag: "erzwingen", max_lauf_off_h: 1}), r4 = K.plan(i4);
  assert.deepEqual(K.pruefePlan(r4, i4), []);
  assert.equal(r4.stats.geadelt, r3.stats.geadelt);
  assert.ok(r4.freieOffs.length < r3.freieOffs.length && r4.items.some(i => i.zusatz && i.zuLang));
  const o4 = offsJe(r4);
  assert.ok(Math.max(...o4) - Math.min(...o4) <= 1, "erzwungen gleichmäßig: " + o4.join("/"));
  assert.ok(r4.warnings.some(w => w.art === "laufzeit" && /zusätzliche Offs/.test(w.text)));
});

// Kunstfall „Off vor AG“ (Dennis 12.11.2026 22:00): AG aus 10 Feldern (5:50 h), Off aus 11 Feldern (5:30 h, geht nach dem AG
// los, im Zeitraum) und Off aus 16 Feldern (8 h, geht vorher los, aber nachts außerhalb des Zeitraums 06 bis 08 Uhr)
// Variante „stark“: Alpha hat für 470|500 eine eigene Off, die vor dem AG, aber außerhalb losgeht (D4); Beta eine, die vor
// dem AG im Zeitraum losgeht (D24, 13 Felder, 6:30 h)
function offVorAG(cfg, stark, variante) {
  const v = (id, x, y, units) => ({id, name: "D" + id, x, y, pts: 10000, units, nobles: units.snob});
  const alpha = {id: 101, name: "Alpha", points: 3e5, eigeneStark: !!stark, villages: [v(1, 480, 500, DEFF(4)), v(2, 481, 500, OFF()), v(3, 486, 540, OFF())]};
  const beta = {id: 102, name: "Beta", points: 3e5, villages: [v(21, 480, 540, DEFF(4)), v(22, 486, 500, OFF()), v(23, 481, 540, OFF())]};
  if (variante === "stark") { alpha.villages.push(v(4, 486, 501, OFF())); beta.villages[1] = v(24, 483, 500, OFF()); }
  return {world: W, cfg: Object.assign({seed: 3, clean_per_target: 1, uebrige_auf_ag: "aus", clean_eigene: "vorrang"}, cfg), attackers: [alpha, beta],
    agTargets: [{id: 901, x: 470, y: 500, owner: 900}, {id: 902, x: 470, y: 540, owner: 900}], fakeTargets: [],
    arrival: K.parseAnkunft("03.11.2026 12:00:00:000 bis 13:00:00:000"), windows: K.parseFenster("03.11.2026 06:00 bis 08:00").fenster,
    now: Date.UTC(2026, 10, 2, 23, 0)};
}
const cleanAuf = (r, ziel) => r.items.filter(i => i.kind === "clean" && i.t.id === ziel);

test("Off vor AG geht vor Abschickzeitraum, zusätzliche Offs dürfen nach dem AG los (Dennis 12.11.2026 22:00; seit 03.12.2026 nur „laufzeit“)", () => {
  const input = offVorAG({zeit_rangfolge: "laufzeit"}), r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, 2);
  // je Ziel die Off, die vor dem AG losgeht, obwohl außerhalb des Zeitraums; kein Hinweis „AG vor der Clean-Off“
  [[901, 22], [902, 3]].forEach(([z, dorf]) => {
    const c = cleanAuf(r, z);
    assert.equal(c.length, 1); assert.equal(c[0].v.id, dorf); assert.ok(c[0].ausserhalb);
    const ag = Math.min(...r.items.filter(i => i.kind === "ag" && i.t.id === z).map(i => i.sendMs));
    assert.ok(c[0].sendMs + 120000 <= ag, "Clean-Off vor dem AG");
  });
  assert.ok(!r.warnings.some(w => w.art === "reihenfolge"));
  // Rangfolge „sitzungen“ behält die alte Ordnung: Zeitraum vor Off vor AG, mit Hinweis samt Grund
  const rs = K.plan(offVorAG({zeit_rangfolge: "sitzungen"}));
  assert.equal(cleanAuf(rs, 901)[0].v.id, 2);
  assert.ok(rs.warnings.some(w => w.art === "reihenfolge" && /^Ziel 470\|500: erster AG geht 20 Min\. vor der Clean-Off los; die Offs, die vorher/.test(w.text)), rs.warnings.map(w => w.text).join(" | "));
  // freie Offs gehen als zusätzliche auch nach dem AG los; die nötige Clean-Off bleibt vorn
  const ia = offVorAG({uebrige_auf_ag: "alle", zeit_rangfolge: "laufzeit"}), ra = K.plan(ia);
  assert.deepEqual(K.pruefePlan(ra, ia), []);
  const z = ra.items.filter(i => i.zusatz);
  assert.equal(z.length, 2);
  z.forEach(i => { const ag = Math.min(...ra.items.filter(x => x.kind === "ag" && x.t.id === i.t.id).map(x => x.sendMs)); assert.ok(i.sendMs > ag); assert.ok(!i.ausserhalb); });
  assert.ok(!ra.warnings.some(w => w.art === "reihenfolge"));
  assert.ok(ra.warnings.some(w => w.art === "zusatz" && /^2 zusätzliche Offs gehen erst nach dem ersten AG/.test(w.text)));
  assert.equal(ra.freieOffs.length, 0);
});

test("Off vor AG hinter den Abschickzeiträumen, eine Clean-Off vor dem AG genügt (Dennis 03.12.2026 17:14, 17:16)", () => {
  // Standard: die Off im Zeitraum nach dem AG statt der Off außerhalb davor; Hinweis nennt den Grund
  const input = offVorAG({}), r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, 2);
  [[901, 2], [902, 23]].forEach(([z, dorf]) => { const c = cleanAuf(r, z); assert.equal(c.length, 1); assert.equal(c[0].v.id, dorf); assert.ok(!c[0].ausserhalb); });
  assert.ok(r.warnings.some(w => w.art === "reihenfolge" && /^Ziel 470\|500: erster AG geht 20 Min\. vor der Clean-Off los; die Offs, die vorher losgehen könnten, müssten außerhalb/.test(w.text)), r.warnings.map(w => w.text).join(" | "));
  // zwei Clean-Offs je Ziel, Zeitraum weit: eine davon vor dem AG genügt, die zweite darf danach (kein Hinweis)
  const i2 = offVorAG({clean_per_target: 2}), w2 = K.parseFenster("03.11.2026 00:00 bis 08:00").fenster;
  i2.windows = w2;
  const r2 = K.plan(i2);
  assert.deepEqual(K.pruefePlan(r2, i2), []);
  r2.ziele.filter(z => z.geadelt).forEach(z => {
    const ag = Math.min(...r2.items.filter(i => i.kind === "ag" && i.t.id === z.id).map(i => i.sendMs));
    assert.ok(r2.items.some(i => i.kind === "clean" && i.t.id === z.id && i.sendMs + 120000 <= ag), "mindestens eine vor dem AG");
    assert.ok(z.offZuerst);
  });
  assert.ok(!r2.warnings.some(w => w.art === "reihenfolge"));
  assert.equal(K.RANGFOLGE.standard.offZuerst < K.RANGFOLGE.standard.ausFlow, true);
});

test("Je Spieler: eigene AG-Ziele stark (Dennis 12.11.2026 22:05, Rangfolge 13.11.2026 00:16)", () => {
  // ohne: Betas Off im Zeitraum auf Alphas Ziel
  const r0 = K.plan(offVorAG({}, false, "stark"));
  assert.equal(cleanAuf(r0, 901)[0].v.id, 24);
  assert.ok(!cleanAuf(r0, 901)[0].ausserhalb);
  // mit: Alphas eigene Off, auch außerhalb des Zeitraums (stark geht vor Zeitraum); Rangfolge „laufzeit“ (Off vor AG über
  // dem Zeitraum wie bis 03.12.2026); Standard am Ende
  const input = offVorAG({zeit_rangfolge: "laufzeit"}, true, "stark"), r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, 2);
  assert.equal(cleanAuf(r, 901)[0].v.id, 4);
  assert.ok(cleanAuf(r, 901)[0].ausserhalb);
  // „Off vor AG“ geht vor stark (Dennis 1b): auf Betas Ziel geht Alphas Off, die vor dem AG losgeht, nicht Betas eigene danach
  assert.equal(cleanAuf(r, 902)[0].v.id, 3);
  assert.ok(!r.warnings.some(w => w.art === "reihenfolge"));
  // Konfig „sehr hoch“ für alle (Dennis 13.11.2026 00:52): dieselbe Wahl ohne Häkchen
  const ig = offVorAG({clean_eigene: "stark", zeit_rangfolge: "laufzeit"}, false, "stark"), rg = K.plan(ig);
  assert.deepEqual(K.pruefePlan(rg, ig), []);
  assert.equal(cleanAuf(rg, 901)[0].v.id, 4);
  assert.equal(cleanAuf(rg, 902)[0].v.id, 3);
  // freie Offs eines solchen Spielers gehen zuerst auf seine eigenen Ziele
  const ia = offVorAG({uebrige_auf_ag: "alle"}, true, "stark"), ra = K.plan(ia);
  assert.deepEqual(K.pruefePlan(ra, ia), []);
  ra.items.filter(i => i.zusatz && i.att === 101).forEach(i => assert.equal(i.t.id, 901));
  // Standard (03.12.2026): stark und Zeitraum gehen vor „Off vor AG“: auf Betas Ziel Betas eigene Off im Zeitraum
  const is = offVorAG({}, true, "stark"), rs = K.plan(is);
  assert.deepEqual(K.pruefePlan(rs, is), []);
  assert.equal(cleanAuf(rs, 902)[0].v.id, 23);
  assert.ok(!cleanAuf(rs, 902)[0].ausserhalb && !cleanAuf(rs, 901)[0].ausserhalb);
});

test("AG-Laufzeit: feste Grenze, Standard 7 h (Dennis 12.11.2026)", () => {
  assert.equal(K.CFG_DEFAULT.max_lauf_ag_h, 7);
  assert.equal(K.CFG_DEFAULT.lauf_ag_art, "fest");
  const ohne = K.plan(szenario({}));
  const lang = Math.max(...ohne.items.filter(i => i.kind === "ag").map(i => i.travelMs)) / 3600000;
  assert.ok(lang > 7, "Kunstszenario hat lange Trains: " + lang);
  // Standard: Trains über 7 h gibt es nicht, betroffene Ziele mit Grund
  const r = K.plan(szenario({max_lauf_ag_h: 7, lauf_ag_art: "fest"}));
  r.items.filter(i => i.kind === "ag").forEach(i => assert.ok(i.travelMs <= 7 * 3600000));
  assert.ok(r.stats.geadelt < ohne.stats.geadelt);
  assert.ok(r.ziele.some(z => !z.geadelt && /AG-Laufzeit höchstens 7 h/.test(z.grund || "")), JSON.stringify(r.ziele.map(z => z.grund)));
  // Grenze über allen Laufzeiten: gleicher Plan wie ohne Grenze
  const weit = K.plan(szenario({max_lauf_ag_h: 20, lauf_ag_art: "fest"}));
  assert.deepEqual(weit.items.map(i => i.sendMs), ohne.items.map(i => i.sendMs));
});

test("Hinweise zu den Abschickzeiträumen zählen einen Train als einen Abschickvorgang (12.11.2026)", () => {
  const input = szenario({}, {windows: K.parseFenster("02.11.2026 16:00 bis 17:00").fenster});
  const r = K.plan(input);
  const aussen = new Set(r.items.filter(i => i.ausserhalb && i.kind !== "fake").map(i => i.att + ":" + i.aktion));
  assert.ok(aussen.size > 0, "Szenario hat Befehle außerhalb");
  const summe = r.hinweise.reduce((n, h) => n + h.n, 0);
  assert.equal(summe, aussen.size);
});

test("Clean-Offs vom Spieler des Trains vor kurzen Sitzungen (Dennis 12.11.2026)", () => {
  assert.equal(K.CFG_DEFAULT.clean_eigene, "vorrang");
  const anteil = c => { const r = K.plan(szenario(c)); let e = 0, n = 0;
    r.ziele.filter(z => z.geadelt).forEach(z => { const tr = new Set(r.items.filter(i => i.t.id === z.id && i.kind === "ag").map(i => i.att));
      r.items.filter(i => i.t.id === z.id && i.kind === "clean").forEach(i => { n++; if (tr.has(i.att)) e++; }); });
    return {e, n, r}; };
  // kurze Laufzeit zuerst wie bis 05.12.2026: hier gibt es für jedes Ziel passende eigene Offs
  const vor = anteil({clean_eigene: "vorrang", clean_lauf: "kurz"}), nach = anteil({clean_eigene: "nachrang", clean_lauf: "kurz"});
  assert.ok(vor.e / vor.n > nach.e / nach.n, "Vorrang: mehr eigene Clean-Offs " + vor.e + "/" + vor.n + " gegen " + nach.e + "/" + nach.n);
  assert.equal(vor.e, vor.n);
  assert.deepEqual(K.pruefePlan(vor.r, szenario({clean_eigene: "vorrang", clean_lauf: "kurz"})), []);
  // lange Laufzeit zuerst (Standard seit 05.12.2026): die Lücke 20 bis 22 Uhr im Abschickzeitraum lässt hinter der weitesten
  // Off nicht jede eigene zu; Vorrang bleibt mindestens so eigen wie Nachrang, der Plan bleibt gültig
  const vorL = anteil({clean_eigene: "vorrang"}), nachL = anteil({clean_eigene: "nachrang"});
  assert.ok(vorL.e / vorL.n >= nachL.e / nachL.n, "lang: " + vorL.e + "/" + vorL.n + " gegen " + nachL.e + "/" + nachL.n);
  assert.deepEqual(K.pruefePlan(vorL.r, szenario({clean_eigene: "vorrang"})), []);
});

test("Zustimmungs-Paladin steht im Dorf: alle ganzen Trains von dort mit 3 AGs, Paladin läuft nicht mit (Dennis 12.11.2026)", () => {
  // 5 AGs je Ziel: ohne Pala reichen nur die 5 AGs aus D1; D2 hat 4 AGs und mit Pala einen 3er-Train, ohne Paladin in der Übersicht
  const ohne = K.plan(szenario({ags_per_target: 5}));
  const input = szenario({ags_per_target: 5});
  input.attackers[0].villages.find(v => v.id === 2).pala = true;
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, ohne.stats.geadelt + 1);
  const palaZiel = r.ziele.find(z => z.geadelt && r.items.some(i => i.t.id === z.id && i.kind === "ag" && i.v.id === 2));
  const ags = r.items.filter(i => i.t.id === palaZiel.id && i.kind === "ag");
  assert.equal(ags.length, 3);
  assert.ok(r.items.every(i => !(i.units.knight > 0)), "Paladin läuft nie mit");
  // mehrere 3er-Trains aus einem Pala-Dorf: 6 AGs ergeben zwei Trains
  const i6 = szenario({ags_per_target: 5}); const d6 = i6.attackers[0].villages.find(v => v.id === 2);
  d6.units = Object.assign({}, d6.units, {snob: 6}); d6.nobles = 6; d6.pala = true;
  const r6 = K.plan(i6);
  assert.deepEqual(K.pruefePlan(r6, i6), []);
  assert.equal(r6.items.filter(i => i.kind === "ag" && i.v.id === 2).length % 3, 0);
  // 2er-Trains: keine Wirkung, Hinweis
  const i3 = szenario({ags_per_target: 5, train_form: "zwei"}); i3.attackers[0].villages.find(v => v.id === 2).pala = true;
  assert.ok(K.plan(i3).warnings.some(w => w.art === "pala" && /nur bei ganzen Trains/.test(w.text)));
  // Prüfung: 3 AGs aus einem Dorf ohne Pala sind zu wenig
  const ohnePala = JSON.parse(JSON.stringify(input)); ohnePala.attackers[0].villages.find(v => v.id === 2).pala = false;
  assert.ok(K.pruefePlan(r, ohnePala).some(x => /Zu wenige AGs/.test(x)));
});

test("Abschickzeitraum vor eigenen Clean-Offs: Off, die nur außerhalb zu den AGs passt, tauscht mit einem anderen Spieler (Dennis 12.11.2026)", () => {
  // Kunstszenario mit Zeitraum 18 bis 20 Uhr und Vorrang eigener Clean-Offs: vorher 2 Clean-Offs außerhalb, jetzt 1
  const input = szenario({clean_eigene: "vorrang", seed: 3}, {windows: K.parseFenster("02.11.2026 18:00 bis 20:00").fenster});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, 3);
  assert.ok(new Set(r.items.filter(i => i.ausserhalb && i.kind === "clean").map(i => i.aktion)).size <= 1);
});

test("Clean-Offs je Ziel höchstens, mit zusätzlichen (Dennis 03.12.2026 17:03)", () => {
  assert.equal(K.CFG_DEFAULT.clean_max, 0);
  const cleanJe = r => r.ziele.filter(z => z.geadelt).map(z => r.items.filter(i => i.t.id === z.id && i.kind === "clean").length);
  const frei = K.plan(szenario({clean_per_target: 1, uebrige_auf_ag: "alle"}));
  assert.ok(Math.max(...cleanJe(frei)) >= 3, "ohne Grenze mehr als 2 auf einem Ziel: " + cleanJe(frei).join("/"));
  const input = szenario({clean_per_target: 1, uebrige_auf_ag: "alle", clean_max: 2}), r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(r.stats.geadelt, frei.stats.geadelt);
  assert.ok(cleanJe(r).every(n => n <= 2), "höchstens 2: " + cleanJe(r).join("/"));
  assert.ok(r.items.some(i => i.zusatz), "zusätzliche Offs gibt es weiter, bis zur Grenze");
  assert.ok(r.warnings.some(w => w.art === "frei" && /passen nur auf Ziele, die schon die Höchstzahl an Clean-Offs haben/.test(w.text)), r.warnings.filter(w => w.art === "frei").map(w => w.text).join(" | "));
  // nie unter dem Richtwert: Grenze 1 bei 2 Clean-Offs je Ziel lässt die 2
  const r2 = K.plan(szenario({clean_per_target: 2, uebrige_auf_ag: "alle", clean_max: 1}));
  const pflicht = K.plan(szenario({clean_per_target: 2, uebrige_auf_ag: "aus"}));
  assert.equal(r2.stats.geadelt, pflicht.stats.geadelt);
  assert.ok(cleanJe(r2).every(n => n <= 2) && Math.min(...cleanJe(r2)) >= Math.min(...cleanJe(pflicht)));
});

test("Ankunft je Zielspieler gebündelt, Spanne einstellbar (Dennis 03.12.2026 17:06, 17:14 2c: Standard 2 h)", () => {
  assert.equal(K.CFG_DEFAULT.ankunft_spanne_h, 2);
  // ein Angreifer mit sechs AG-Dörfern und 14 Offs, sechs Ziele von zwei Besitzern, Ankunft 08 bis 22 Uhr, Abschicken offen
  const v = (id, x, y, units) => ({id, name: "G" + id, x, y, pts: 10000, units, nobles: units.snob});
  const dorf = () => {
    const vs = [[500, 500], [505, 500], [510, 500], [500, 510], [505, 510], [510, 510]].map(([x, y], i) => v(10 + i, x, y, DEFF(4)));
    for (let i = 0; i < 14; i++) vs.push(v(30 + i, 498 + (i % 7) * 3, 496 + Math.floor(i / 7) * 18, OFF()));
    return vs;
  };
  const ziele = [[480, 500, 900], [482, 505, 900], [478, 495, 900], [481, 515, 901], [479, 520, 901], [483, 490, 901]].map(([x, y, o], i) => ({id: 950 + i, x, y, owner: o}));
  const eingabe = (seed, sp) => ({world: W, cfg: {seed, ankunft_spanne_h: sp, uebrige_auf_ag: "aus", clean_per_target: 1, max_lauf_ag_h: 0},
    attackers: [{id: 201, name: "Gamma", points: 5e5, villages: dorf()}], agTargets: ziele, fakeTargets: [],
    arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 22:00:00:000"), windows: K.parseFenster("02.11.2026 12:00 bis 03.11.2026 22:00").fenster, now: Date.UTC(2026, 10, 2, 11, 0)});
  const spannen = r => [900, 901].map(o => { const a = r.ziele.filter(z => z.geadelt && ziele.find(t => t.id === z.id).owner === o)
    .map(z => Math.min(...r.items.filter(i => i.t.id === z.id && i.kind !== "fake").map(i => i.arrivalMs))); return (Math.max(...a) - Math.min(...a)) / 3600000; });
  [1, 2].forEach(seed => {
    const i2 = eingabe(seed, 2), r2 = K.plan(i2), r0 = K.plan(eingabe(seed, 0));
    assert.deepEqual(K.pruefePlan(r2, i2), []);
    assert.equal(r2.stats.geadelt, 6); assert.equal(r0.stats.geadelt, 6);
    assert.ok(spannen(r2).every(h => h <= 2.5), "mit 2 h: " + spannen(r2).map(h => h.toFixed(2)).join("/"));
    assert.ok(spannen(r0).some(h => h > 3), "ohne: " + spannen(r0).map(h => h.toFixed(2)).join("/"));
    assert.ok(r2.bewertung.streuungStd <= 0.5 && r2.bewertung.buendel >= r2.bewertung.sitzungen);
  });
});

test("Zeiten nachjustieren: Zuteilung bleibt, Zeiten rücken für neue Abstände (Dennis 03.12.2026 18:18, 1c)", () => {
  const ex = {windows: K.parseFenster("02.11.2026 12:00 bis 23:30").fenster, arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 14:00:00:000")};
  [1, 2].forEach(seed => {
    const i1 = szenario({seed, uebrige_auf_ag: "alle", min_send_gap_s: 5, send_gap_target_s: 10}, ex), r1 = K.plan(i1);
    const fest = K.festAusPlan(r1);
    assert.ok(Object.keys(fest.ag).length === r1.stats.geadelt && Object.keys(fest.T).length >= r1.stats.geadelt);
    const i2 = Object.assign(szenario({seed, uebrige_auf_ag: "alle", min_send_gap_s: 15, send_gap_target_s: 45}, ex), {fest}), r2 = K.plan(i2);
    assert.deepEqual(K.pruefePlan(r2, i2), []);
    const zuord = r => r.items.filter(i => i.kind !== "fake").map(i => i.kind + ":" + i.v.id + ">" + i.t.id + (i.zusatz ? "z" : "")).sort().join(",");
    assert.equal(zuord(r2), zuord(r1), "gleiche Dörfer, Ziele und zusätzliche Offs");
    // Mindestabstand je Spieler hart, Verschiebung je Ziel höchstens 30 min
    const je = new Map(); r2.items.filter(i => i.kind !== "fake").forEach(i => { const k = i.att + ":" + i.aktion; if (!je.has(k)) je.set(k, i); });
    [101, 102].forEach(a => { const s = [...je.values()].filter(i => i.att === a).map(i => i.sendMs).sort((x, y) => x - y); for (let i = 1; i < s.length; i++) assert.ok(s[i] - s[i - 1] >= 15000, "Mindestabstand " + (s[i] - s[i - 1])); });
    const ank = r => { const m = {}; r.items.filter(i => i.kind === "ag").forEach(i => { m[i.t.id] = Math.min(m[i.t.id] || Infinity, i.arrivalMs); }); return m; };
    const a1 = ank(r1), a2 = ank(r2);
    Object.keys(a1).forEach(id => assert.ok(Math.abs(a2[id] - a1[id]) <= 30 * 60000, "verschoben " + (a2[id] - a1[id]) / 60000 + " min"));
    // ohne Änderung bleibt der Plan, wie er war
    const r3 = K.plan(Object.assign(szenario({seed, uebrige_auf_ag: "alle", min_send_gap_s: 5, send_gap_target_s: 10}, ex), {fest}));
    assert.deepEqual(r3.items.filter(i => i.kind !== "fake").map(i => [i.v.id, i.t.id, i.sendMs]).sort(), r1.items.filter(i => i.kind !== "fake").map(i => [i.v.id, i.t.id, i.sendMs]).sort());
  });
});

test("Stark bündeln ist Standard: weniger Sitzungen als „laufzeit“, nicht mehr außerhalb, gleich viele Ziele (Dennis 03.12.2026 15:29)", () => {
  assert.equal(K.CFG_DEFAULT.zeit_rangfolge, "standard");
  assert.ok(K.RANGFOLGE.standard.block > 0 && K.RANGFOLGE.laufzeit.block === 0);
  const ex = {windows: K.parseFenster("02.11.2026 12:00 bis 23:30").fenster, arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 14:00:00:000")};
  let summeS = 0, summeL = 0, dauerS = 0, dauerL = 0;
  [1, 2, 3, 4].forEach(seed => {
    const iS = szenario({seed, uebrige_auf_ag: "alle"}, ex), iL = szenario({seed, uebrige_auf_ag: "alle", zeit_rangfolge: "laufzeit"}, ex);
    const s = K.plan(iS), l = K.plan(iL);
    assert.deepEqual(K.pruefePlan(s, iS), []);
    assert.equal(s.stats.geadelt, l.stats.geadelt);
    assert.ok(s.bewertung.aussen <= l.bewertung.aussen, "außerhalb " + s.bewertung.aussen + " gegen " + l.bewertung.aussen);
    assert.ok(s.bewertung.sitzungen <= l.bewertung.sitzungen, "Sitzungen " + s.bewertung.sitzungen + " gegen " + l.bewertung.sitzungen + " (seed " + seed + ")");
    summeS += s.bewertung.sitzungen; summeL += l.bewertung.sitzungen; dauerS += s.bewertung.dauerMin; dauerL += l.bewertung.dauerMin;
  });
  // seit 04.12.2026 bündelt die Staffel auch bei „laufzeit“ (gleiche Sitzungszahl möglich), dann zählt die Dauer der Sitzungen
  assert.ok(summeS < summeL || (summeS === summeL && dauerS < dauerL), "zusammen weniger Sitzungen oder kürzer: " + summeS + " gegen " + summeL + ", " + Math.round(dauerS) + " gegen " + Math.round(dauerL) + " min");
  // gleiche Eingabe, gleicher Plan (Tauschsuche begrenzt nach Zahl der Bewertungen, nicht nach Zeit)
  const a = K.plan(szenario({seed: 2}, ex)), b = K.plan(szenario({seed: 2}, ex));
  assert.deepEqual(a.items.map(i => [i.v.id, i.t.id, i.sendMs]), b.items.map(i => [i.v.id, i.t.id, i.sendMs]));
  // weitere Durchgänge mit enger Ankunft: angezeigt wird weiter der ganze Ankunftszeitraum
  const n = K.plan(szenario({seed: 5, uebrige_auf_ag: "alle"}, ex));
  Object.values(n.ankZiel).forEach(z => assert.deepEqual([z.from, z.to], [ex.arrival.from, ex.arrival.to]));
});

test("Stark bündeln: Tausch von Clean-Offs macht den Plan nie schlechter (außerhalb, nachts, Sitzungen)", () => {
  // Zeitraum 18 bis 20 Uhr: Tausche, die eine Off außerhalb schieben würden, bleiben weg
  const ex = {windows: K.parseFenster("02.11.2026 18:00 bis 20:00").fenster};
  [3, 4].forEach(seed => {
    const ohne = K.plan(Object.assign(szenario({clean_eigene: "vorrang", seed}, ex), {_tauschMax: 0}));
    const mit = K.plan(szenario({clean_eigene: "vorrang", seed}, ex));
    assert.ok(mit.bewertung.aussen <= ohne.bewertung.aussen, "außerhalb " + mit.bewertung.aussen + " gegen " + ohne.bewertung.aussen);
  });
});

test("Clean-Offs mit mehr Rammen kommen zuerst an (Dennis 12.11.2026)", () => {
  // ohne Staffeln (seit 13.11.2026 gilt die Regel unter den gestaffelten Offs, die letzte hat die kürzeste Laufzeit)
  const input = szenario({clean_per_target: 3, off_staffel_min: 0, off_staffel_max: 0});
  // Rammen unterschiedlich: 3, 4, 5 = 300, 260, 220 … (alle über dem Richtwert)
  input.attackers[0].villages.forEach((v, i) => { if (v.units.axe >= 6000) v.units = Object.assign({}, v.units, {ram: 200 + 20 * i}); });
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  r.ziele.filter(z => z.geadelt).forEach(z => {
    const offs = r.items.filter(i => i.t.id === z.id && i.kind === "clean").sort((a, b) => a.arrivalMs - b.arrivalMs);
    for (let i = 1; i < offs.length; i++) assert.ok(offs[i - 1].units.ram >= offs[i].units.ram, "Rammen absteigend: " + offs.map(o => o.units.ram).join("/"));
  });
});

/* ---------- Reiter „Fakes aufstocken“: eingelesener Plan (Dennis 13.11.2026 12:26) ---------- */
// Kunstplan: ein Spieler mit einer Off und zwei Fakes, drei Zieldörfer, fünf eigene Dörfer
function importSzenario() {
  const ziele = [{id: 901, x: 520, y: 520, owner: 7}, {id: 902, x: 522, y: 518, owner: 7}, {id: 903, x: 525, y: 523, owner: 8}];
  const eigene = [1, 2, 3, 4, 5].map(i => ({id: 100 + i, x: 500 + i, y: 500 + (i % 2), name: "Dorf " + i, pts: 9000,
    units: Object.assign(Object.fromEntries(K.UNITS.map(u => [u, 0])), i === 1 ? {axe: 6000, light: 3000, ram: 300, spy: 50, catapult: 60} : {spear: 4000, catapult: 40, spy: 20})}));
  const ank = Date.UTC(2026, 10, 14, 8, 30), w = K.makeWorld();
  const tr = (v, t) => K.travelS(w, "ram", K.dist(v, t)) * 1000;
  const dsu = {title: null, uvMode: 0, world: "de259", twWorld: "de259", items: [
    {source: 101, destination: 901, slowest_unit: 8, arrival_time: ank / 1000, type: 8, support_boost: 0, tribe_skill: 0, ms: 0, axe: "6000", light: "3000", ram: "300", spy: "10", catapult: "0"},
    {source: 102, destination: 902, slowest_unit: 8, arrival_time: ank / 1000 + 60, type: 14, ms: 0, catapult: "11", spy: "1"},
    {source: 102, destination: 902, slowest_unit: 8, arrival_time: ank / 1000 + 60, type: 14, ms: 0, catapult: "11", spy: "1"},    // doppelt
    {source: 103, destination: 903, slowest_unit: 8, arrival_time: ank / 1000 + 120, type: 14, ms: 0, catapult: "11", spy: "1"},
  ]};
  const plan = K.parsePlan(JSON.stringify(dsu));
  const dorf = id => eigene.find(v => v.id === id) || ziele.find(t => t.id === id);
  plan.items.forEach(it => { it.v = dorf(it.source); it.t = dorf(it.destination); it.spieler = "A"; });
  const sendOff = ank - tr(eigene[0], ziele[0]);
  return {w, ank, plan, eigene, ziele, sendOff, dsu};
}

test("Plan einlesen: DS-Ultimate-JSON und DS-Workbench-Zeilen, Art, Prüfung auf Doppelte und Grenze je Dorf", () => {
  const {plan, dsu} = importSzenario();
  assert.equal(plan.items.length, 4);
  assert.deepEqual(plan.items.map(K.importArt), ["off", "fake", "fake", "fake"]);
  assert.equal(plan.items[0].slow, "ram");
  assert.equal(plan.items[0].units.axe, 6000);
  // Export: Befehle aus dem JSON unverändert
  assert.deepEqual(K.importDSU(plan.items.slice(0, 1), plan.meta).items[0], dsu.items[0]);
  // WB hin und zurück
  const wb = K.importWB(plan.items);
  const zurueck = K.parsePlan(wb).items;
  assert.equal(zurueck.length, 4);
  assert.deepEqual(zurueck.map(i => [i.source, i.destination, i.arrivalMs, i.type, i.units.catapult]), plan.items.map(i => [i.source, i.destination, i.arrivalMs, i.type, i.units.catapult]));
  const p = K.planPruefen(plan.items, 1);
  assert.equal(p.doppelt, 1);
  assert.equal(p.zielDoppelt, 1);
  assert.deepEqual(p.ueber, [{source: 102, n: 2}]);
  assert.ok(K.parsePlan("kein plan").fehler.length);
  assert.ok(K.parsePlan("{kaputt").fehler[0].startsWith("Kein gültiges JSON"));
});

test("Fakes aufstocken im eingelesenen Plan: Sitzung aus dem Plan, Truppen abzüglich Plan, nie zweimal dasselbe Ziel, Grenze je Dorf", () => {
  const {w, ank, plan, eigene, sendOff} = importSzenario();
  plan.items.splice(2, 1);                                           // ohne den doppelten Fake
  const r = K.fakesNachImport({world: w, cfg: {fakes_max_je_dorf: 2, min_send_gap_s: 3}, now: sendOff - 6 * 3600000, seed: 1,
    ankunft: {from: ank - 1800000, to: ank + 1800000}, items: plan.items,
    spieler: [{key: "A", name: "A", soll: 8, villages: eigene, fenster: []}]});
  const s = r.spieler[0];
  assert.equal(s.vorher, 2);
  assert.equal(s.ist, 2 + r.neu.length);
  assert.ok(r.neu.length >= 4, "neue Fakes: " + r.neu.length);
  const alle = plan.items.concat(r.neu);
  // nie zweimal dasselbe Ziel aus einem Dorf, höchstens capV = max(2, ceil(8 / 5)) Fakes je Dorf
  const paare = new Set(alle.map(i => i.source + ":" + i.destination));
  assert.equal(paare.size, alle.length);
  const je = new Map(); alle.filter(i => i.fake).forEach(i => je.set(i.source, (je.get(i.source) || 0) + 1));
  assert.ok(Math.max(...je.values()) <= 2);
  assert.ok(s.kern.some(([a, b]) => a <= sendOff && sendOff <= b));
  r.neu.forEach(f => {
    // in den Sitzungen aus dem Plan (Off und Fakes) mit 10 Minuten Rand, Ankunft im Zeitraum, Laufzeit mit Rammentempo
    assert.ok(s.kern.some(([a, b]) => f.sendMs >= a - 600000 && f.sendMs <= b + 600000), K.fmtZeit(f.sendMs));
    assert.ok(f.arrivalMs >= ank - 1800000 && f.arrivalMs <= ank + 1800000);
    assert.equal(f.arrivalMs - f.sendMs, K.travelS(w, "ram", K.dist(f.v, f.t)) * 1000);
    assert.ok(f.units.spy >= 1 && f.units.catapult + f.units.ram >= 1);
    assert.ok(f.units.catapult * 8 + f.units.spy * 2 + f.units.ram * 5 >= 90 + 5, "Fakelimit");
  });
  // Mindestabstand zwischen allen Abschickzeiten des Spielers
  const sends = alle.map(i => i.sendMs).sort((a, b) => a - b);
  for (let i = 1; i < sends.length; i++) assert.ok(sends[i] - sends[i - 1] >= 3000);
  // Dorf 1 schickt die Off: seine Rammen und Katapulte sind verplant (Off ohne Katapulte, 60 Katapulte bleiben)
  r.neu.filter(f => f.source === 101).forEach(f => assert.equal(f.units.ram, 0));
  // Export der Fakes: alte unverändert, neue mit Symbol Fake und Ramme als langsamster Einheit
  const ex = K.importDSU(plan.items.filter(i => i.fake).concat(r.neu));
  assert.equal(ex.items.length, 2 + r.neu.length);
  assert.ok(ex.items.slice(2).every(o => o.type === 14 && o.slowest_unit === 8 && o.ms === 0));
});

test("Fakes aufstocken: ohne Platz in den Sitzungen zusätzliche Fake-Sitzung im Abschickzeitraum nur mit mindestens 10 Fakes", () => {
  const {w, ank, plan, ziele, sendOff} = importSzenario();
  plan.items.splice(1, 3);                                           // nur die Off bleibt
  // viele Dörfer weit weg: ihre Fakes passen nicht in die Sitzung der Off
  const fern = Array.from({length: 14}, (_, i) => ({id: 200 + i, x: 470 + (i % 4), y: 470 + Math.floor(i / 4), name: "Fern " + i, pts: 9000,
    units: Object.assign(Object.fromEntries(K.UNITS.map(u => [u, 0])), {catapult: 60, spy: 20})}));
  const eigene = [{id: 101, x: 501, y: 501, name: "Dorf 1", pts: 9000, units: Object.assign(Object.fromEntries(K.UNITS.map(u => [u, 0])), {axe: 6000, light: 3000, ram: 300, spy: 50})}].concat(fern);
  const tr = K.travelS(w, "ram", K.dist(fern[0], ziele[0])) * 1000;
  const fenster = [[ank - tr - 3 * 3600000, ank - tr + 3 * 3600000]];
  const lauf = (soll, fen) => K.fakesNachImport({world: w, cfg: {fakes_max_je_dorf: 3}, now: sendOff - 30 * 3600000, seed: 1,
    ankunft: {from: ank - 1800000, to: ank + 1800000}, items: plan.items.map(i => Object.assign({}, i)), spieler: [{key: "A", name: "A", soll, villages: eigene, fenster: fen}]});
  const ohne = lauf(30, []);
  assert.equal(ohne.neu.length, 0, "ohne Zeiträume keine zusätzliche Sitzung");
  assert.ok(ohne.spieler[0].grund.sitzungen > 0);
  const mit = lauf(30, fenster);
  assert.ok(mit.neu.length >= 10, "Fakes in der zusätzlichen Sitzung: " + mit.neu.length);
  assert.ok(mit.spieler[0].extra.length >= 1 && mit.spieler[0].extra.every(e => e.n >= 10));
  mit.neu.forEach(f => assert.ok(f.sendMs >= fenster[0][0] && f.sendMs <= fenster[0][1]));
  // zu wenige mögliche Fakes für eine zusätzliche Sitzung: keine
  const wenig = lauf(5, fenster);
  assert.ok(wenig.neu.length === 0 || wenig.spieler[0].extra.length === 0 || wenig.spieler[0].extra.every(e => e.n >= 10));
});

test("Exporte für DS-Ultimate und DS Workbench immer nach Abschickzeit (Dennis 13.11.2026 15:00)", () => {
  const r = K.plan(szenario({}));
  const gemischt = r.items.slice().reverse();                      // z. B. Fakes vor Offs zusammengesetzt
  const sendOf = new Map(r.items.map(it => [it.v.id + ":" + it.t.id + ":" + it.arrivalMs, it.sendMs]));
  const d = K.toDSU(gemischt).items.map(x => sendOf.get(x.source + ":" + x.destination + ":" + (x.arrival_time * 1000 + x.ms)));
  for (let i = 1; i < d.length; i++) assert.ok(d[i] >= d[i - 1]);
  const wb = K.toWB(gemischt).trim().split("\n").map(z => { const t = z.split("&"); return sendOf.get(t[0] + ":" + t[1] + ":" + t[3]); });
  for (let i = 1; i < wb.length; i++) assert.ok(wb[i] >= wb[i - 1]);
  assert.deepEqual(gemischt.map(i => i.sendMs), r.items.slice().reverse().map(i => i.sendMs), "Eingabe bleibt unverändert");
  // eingelesener Plan: alte und neue Befehle gemischt, Export nach Abschickzeit; gleiche Abschickzeit nach Ankunft
  const a = {source: 1, destination: 2, arrivalMs: 5000, sendMs: 3000, units: {}, roh: {source: 1, n: "a"}};
  const b = {source: 1, destination: 3, arrivalMs: 4000, sendMs: 1000, units: {}, roh: {source: 1, n: "b"}, type: 14};
  const c = {source: 1, destination: 4, arrivalMs: 9000, sendMs: 1000, units: {}, roh: null, slow: "ram", type: 14};
  assert.deepEqual(K.importDSU([a, c, b]).items.map(x => x.n || x.destination), ["b", 4, "a"]);
  assert.deepEqual(K.importWB([a, c, b]).split("\n").map(z => z.split("&")[1]), ["3", "4", "2"]);
});

/* ---------- Befehlsübersicht, AGs angleichen, Offs staffeln (Dennis 13.11.2026 15:40) ---------- */
function staffelSzenario() {
  const w = K.makeWorld(), T0 = Date.UTC(2026, 10, 14, 8, 30);            // 09:30 Berlin, kein Nachtbonus
  const t = {id: 900, x: 520, y: 520, owner: 7};
  const dorf = (id, x, y) => ({id, x, y, name: "D" + id});
  const u = x => Object.assign(Object.fromEntries(K.UNITS.map(n => [n, 0])), x);
  const mk = (v, art, ank, units, spieler) => {
    const slow = art === "ag" ? "snob" : "ram";
    return {source: v.id, destination: t.id, v, t, art, fake: false, type: art === "ag" ? 11 : 8, slow, units, spieler: spieler || "A",
            arrivalMs: ank, sendMs: ank - K.travelS(w, slow, K.dist(v, t)) * 1000};
  };
  const offs = [dorf(1, 500, 500), dorf(2, 505, 498), dorf(3, 510, 503)].map((v, i) => mk(v, "off", T0 + i * 200, u({axe: 6000, light: 2500, ram: 250})));
  const g = dorf(4, 512, 512);
  const ags = [0, 1, 2, 3].map(i => mk(g, "ag", T0 + 600 + i * 200, u({axe: 100, snob: 1}), "B"));
  return {w, T0, t, offs, ags, items: offs.concat(ags)};
}

test("Befehlsübersicht lesen: heute, morgen, am, Serverzeit je Übersicht, Rückkehr zählt nicht", () => {
  const z = (lbl, ziel, von, wann, zahlen) => "   " + lbl + " Ziel (" + ziel + ") K55 \t[001] Dorf (" + von + ") K56\t" + wann + "\t" + zahlen.join("\t");
  const nullen = n => Array(n).fill(0);
  const text = [
    z("Angriff auf", "598|568", "621|594", "morgen um 08:04:09:663", [0, 0, 0, 0, 15, 0, 0, 0, 0, 10, 0, 0]),
    z("Rückkehr von", "605|512", "629|597", "heute um 18:02:40:000", nullen(12)),
    z("Angriff auf", "619|604", "640|632", "am 15.11. um 08:14:16:226", [0, 0, 5552, 0, 10, 2872, 0, 2, 300, 77, 0, 1]),
    "Serverzeit: 15:39:29 13/11/2026 | Truppenfilter",
    z("Angriff auf", "600|600", "601|601", "heute um 23:59:59", nullen(12)),
    "Serverzeit: 01:00:00 01/12/2026",
  ].join("\n");
  const r = K.parseBefehle(text, Date.UTC(2026, 0, 1));
  assert.equal(r.befehle.length, 3);
  assert.deepEqual(r.befehle[0].nach, {x: 598, y: 568});
  assert.deepEqual(r.befehle[0].von, {x: 621, y: 594});
  assert.equal(K.fmtZeit(r.befehle[0].arrivalMs, true), "14.11.2026 08:04:09:663");
  assert.equal(r.befehle[0].units.catapult, 10);
  assert.equal(K.fmtZeit(r.befehle[1].arrivalMs, true), "15.11.2026 08:14:16:226");
  assert.equal(r.befehle[1].units.axe, 5552);
  assert.equal(r.befehle[1].units.snob, 1);
  assert.equal(K.fmtZeit(r.befehle[2].arrivalMs), "01.12.2026 23:59:59", "eigene Serverzeit je Übersicht");
});

test("AGs an die zuletzt ankommende laufende Off angleichen: später immer, früher nur wenn noch Zeit, Train bleibt in sich gleich (Dennis 14.11.2026 03:25)", () => {
  const s = staffelSzenario(), jetzt = Math.min(...s.items.map(i => i.sendMs)) - 3600000;
  // Off 2 ist unterwegs und kommt 7 Minuten später an als geplant
  const bef = [{von: {x: 510, y: 503}, nach: {x: 520, y: 520}, arrivalMs: s.T0 + 400 + 7 * 60000, units: s.offs[2].units}];
  const ab = K.befehleAbgleichen(s.items, bef);
  assert.equal(ab.zugeordnet, 1);
  assert.equal(s.offs[2].gesendet, s.T0 + 400 + 7 * 60000);
  const abst = s.ags.map(a => a.arrivalMs - s.ags[0].arrivalMs), lauf = s.ags.map(a => a.arrivalMs - a.sendMs);
  const r = K.agsAngleichen(s.items, {now: jetzt});
  assert.equal(r.length, 1);
  assert.equal(r[0].art, "spaeter");
  assert.equal(s.ags[0].arrivalMs, s.T0 + 400 + 7 * 60000 + 200, "erstes AG 200 ms hinter der zuletzt ankommenden Off");
  assert.deepEqual(s.ags.map(a => a.arrivalMs - s.ags[0].arrivalMs), abst);
  assert.deepEqual(s.ags.map(a => a.arrivalMs - a.sendMs), lauf);
  assert.deepEqual([r[0].anker.imPlan, r[0].anker.unterwegs, r[0].nachTrain], [true, true, 0]);
  // eine andere als die laut Plan letzte Off läuft und kommt später als der Train: seit 04.12.2026 02:27 bleibt der Train,
  // bis die letzte Off läuft (Hinweis: eine laufende landet danach); läuft auch sie, rückt er hinter die zuletzt ankommende
  const s1 = staffelSzenario();
  K.befehleAbgleichen(s1.items, [{von: {x: 505, y: 498}, nach: {x: 520, y: 520}, arrivalMs: s1.T0 + 9 * 60000, units: s1.offs[1].units}]);
  const vor1 = s1.ags.map(a => a.arrivalMs);
  const r1 = K.agsAngleichen(s1.items, {now: jetzt});
  assert.deepEqual([r1[0].art, r1[0].nachTrain, r1[0].letzte.von], ["wartet", 1, s1.offs[2].v]);
  assert.deepEqual(s1.ags.map(a => a.arrivalMs), vor1, "Train bleibt");
  K.befehleAbgleichen(s1.items, [{von: {x: 505, y: 498}, nach: {x: 520, y: 520}, arrivalMs: s1.T0 + 9 * 60000, units: s1.offs[1].units},
    {von: {x: 510, y: 503}, nach: {x: 520, y: 520}, arrivalMs: s1.T0 + 400, units: s1.offs[2].units}]);
  const r1b = K.agsAngleichen(s1.items, {now: jetzt});
  assert.deepEqual([r1b[0].art, s1.ags[0].arrivalMs], ["spaeter", s1.T0 + 9 * 60000 + 200]);
  // die laufende Off kommt früher als geplant; die anderen Offs des Spielers fehlen in seiner Übersicht, gelten also als nicht
  // abgeschickt: AGs rücken nach vorn, die geplanten Offs stehen im Hinweis
  const s2 = staffelSzenario();
  K.befehleAbgleichen(s2.items, [{von: {x: 510, y: 503}, nach: {x: 520, y: 520}, arrivalMs: s2.T0 - 120000, units: s2.offs[2].units}]);
  const r2 = K.agsAngleichen(s2.items, {now: jetzt, mitUebersicht: ["A"]});
  // seit 07.12.2026: sie rücken mit (noch abschickbar) und zählen mit ihrer neuen Ankunft, landen also nicht mehr nach dem Train
  assert.deepEqual([r2[0].art, r2[0].nachTrain, r2[0].nachGeplant, r2[0].ohneAbschick, r2[0].offsMit], ["frueher", 0, 0, 2, 2]);
  s2.offs.filter(o => o.gesendet == null).forEach(o => assert.ok(o.arrivalMs < s2.ags[0].arrivalMs));
  assert.equal(s2.ags[0].arrivalMs, s2.T0 - 120000 + 200);
  // Stand der Übersicht vor der Abschickzeit der anderen Offs (Dennis 04.12.2026 02:13/02:14): sie kommen noch. Seit 07.12.2026
  // 12:02 (Dennis): der Train geht hinter die zuletzt ankommende laufende Off, die noch kommenden Offs werden vor die laufenden
  // gelegt, wenn sie das noch schaffen; keine landet mit oder nach dem Train
  const s2c = staffelSzenario();
  K.befehleAbgleichen(s2c.items, [{von: {x: 510, y: 503}, nach: {x: 520, y: 520}, arrivalMs: s2c.T0 - 120000, units: s2c.offs[2].units}]);
  const r2c = K.agsAngleichen(s2c.items, {now: jetzt, mitUebersicht: ["A"], standJe: new Map([["A", jetzt]])});
  assert.equal(r2c[0].art, "frueher");
  assert.equal(s2c.ags[0].arrivalMs, s2c.T0 - 120000 + 200, "Train hinter der laufenden Off");
  s2c.offs.filter(o => o.gesendet == null).forEach(o => {
    assert.ok(o.arrivalMs < s2c.T0 - 120000, "noch kommende Off vor der laufenden");
    assert.ok(o.sendMs >= jetzt + 60000, "und noch abschickbar");
  });
  // Stand nach ihrer Abschickzeit: sie fehlen wirklich, der Train rückt nach vorn wie bisher
  const s2d = staffelSzenario();
  K.befehleAbgleichen(s2d.items, [{von: {x: 510, y: 503}, nach: {x: 520, y: 520}, arrivalMs: s2d.T0 - 120000, units: s2d.offs[2].units}]);
  const r2d = K.agsAngleichen(s2d.items, {now: jetzt, mitUebersicht: ["A"], standJe: {A: Math.max(...s2d.offs.map(o => o.sendMs)) + 120000}});
  assert.deepEqual([r2d[0].art, r2d[0].nachGeplant, r2d[0].offsMit], ["frueher", 0, 2]);
  // ohne Übersicht dieses Spielers zählen seine anderen Offs mit der geplanten Zeit: Train bleibt
  const s2b = staffelSzenario();
  K.befehleAbgleichen(s2b.items, [{von: {x: 510, y: 503}, nach: {x: 520, y: 520}, arrivalMs: s2b.T0 - 120000, units: s2b.offs[2].units}]);
  assert.deepEqual(K.agsAngleichen(s2b.items, {now: jetzt}), []);
  // zu spät, um früher abzuschicken: AGs bleiben
  const s3 = staffelSzenario();
  K.befehleAbgleichen(s3.items, [{von: {x: 510, y: 503}, nach: {x: 520, y: 520}, arrivalMs: s3.T0 - 600000, units: s3.offs[2].units}]);
  const vorher = s3.ags.map(a => a.arrivalMs);
  const r3 = K.agsAngleichen(s3.items, {now: s3.ags[0].sendMs - 30000, mitUebersicht: ["A"]});
  assert.equal(r3[0].art, "frueherNichtMoeglich");
  assert.deepEqual(s3.ags.map(a => a.arrivalMs), vorher);
  // nichts läuft: der Train bleibt (letzte Off läuft noch nicht), ohne Übersicht und mit Übersicht, deren Stand vor ihrer
  // Abschickzeit liegt; nur mit Übersicht ohne Stand (sie fehlt dann) zählt der Plan wie bisher
  const wartet = r => r.map(x => x.art);
  assert.deepEqual(wartet(K.agsAngleichen(staffelSzenario().items, {now: jetzt})), ["wartet"]);
  assert.deepEqual(wartet(K.agsAngleichen(staffelSzenario().items, {now: jetzt, mitUebersicht: ["A"], standJe: {A: jetzt}})), ["wartet"]);
  assert.deepEqual(K.agsAngleichen(staffelSzenario().items, {now: jetzt, mitUebersicht: ["A"]}), []);
  // Train 30 min nach den Offs geplant, nichts läuft: bleibt jetzt, bis die letzte Off läuft (bis 04.12.2026: rückte vor)
  const s5 = staffelSzenario();
  s5.ags.forEach(a => { a.arrivalMs += 1800000; a.sendMs += 1800000; });
  const vor5 = s5.ags.map(a => a.arrivalMs);
  const r5 = K.agsAngleichen(s5.items, {now: jetzt, mitUebersicht: ["A"], standJe: {A: jetzt}});
  assert.deepEqual([r5[0].art, s5.ags.map(a => a.arrivalMs)], ["wartet", vor5]);
  // Train liegt vor der geplanten letzten Off, die noch nicht läuft (alter Stand hatte ihn verschoben): wieder dahinter
  const s6 = staffelSzenario();
  K.befehleAbgleichen(s6.items, [{von: {x: 500, y: 500}, nach: {x: 520, y: 520}, arrivalMs: s6.T0 - 600000, units: s6.offs[0].units}]);
  s6.ags.forEach(a => { a.arrivalMs -= 600000; a.sendMs -= 600000; });
  const r6 = K.agsAngleichen(s6.items, {now: jetzt, mitUebersicht: ["A"], standJe: {A: jetzt}, gapMs: 100});
  assert.deepEqual([r6[0].art, r6[0].hinterGeplante, s6.ags[0].arrivalMs], ["spaeter", true, s6.offs[2].arrivalMs + 100]);
});

test("AGs angleichen mit laufenden Offs ohne Plan-Befehl (Dennis 14.11.2026 02:38 und 03:25): zuletzt ankommende zählt; Fakes und AGs nicht", () => {
  const u = x => Object.assign(Object.fromEntries(K.UNITS.map(n => [n, 0])), x);
  const OFF = u({axe: 6000, light: 2500, ram: 250});
  const ziel = {x: 520, y: 520};
  const lauf = (von, ank, units) => ({von, nach: ziel, arrivalMs: ank, units});
  // kommt 10 min nach dem Plan an, nicht im Plan → Train dahinter, sobald die letzte Off des Plans läuft (04.12.2026 02:27;
  // vorher wartet er und meldet die laufende Off nach dem Train)
  const s = staffelSzenario(), jetzt = Math.min(...s.items.map(i => i.sendMs)) - 3600000;
  const abst = s.ags.map(a => a.arrivalMs - s.ags[0].arrivalMs);
  const sw = staffelSzenario();
  const rsw = K.agsAngleichen(sw.items, {now: jetzt, world: sw.w, laufend: [lauf({x: 515, y: 515}, sw.T0 + 600000, OFF)]});
  assert.deepEqual([rsw[0].art, rsw[0].nachTrain], ["wartet", 1]);
  const laeuftLetzte = x => K.befehleAbgleichen(x.items, [{von: x.offs[2].v, nach: ziel, arrivalMs: x.offs[2].arrivalMs, units: x.offs[2].units}]);
  laeuftLetzte(s);
  const r = K.agsAngleichen(s.items, {now: jetzt, world: s.w, laufend: [lauf({x: 515, y: 515}, s.T0 + 600000, OFF)]});
  assert.equal(r.length, 1);
  assert.equal(r[0].art, "spaeter");
  assert.equal(s.ags[0].arrivalMs, s.T0 + 600000 + 200);
  assert.deepEqual(s.ags.map(a => a.arrivalMs - s.ags[0].arrivalMs), abst, "Train bleibt in sich gleich");
  assert.deepEqual([r[0].anker.imPlan, r[0].anker.unterwegs, r[0].anker.von, r[0].fremd, r[0].laufende], [false, true, {x: 515, y: 515}, 1, 2]);
  // weit weg, also früher abgeschickt, kommt aber zuletzt an: Train dahinter
  const w = staffelSzenario();
  laeuftLetzte(w);
  const rw = K.agsAngleichen(w.items, {now: jetzt, world: w.w, laufend: [lauf({x: 400, y: 400}, w.T0 + 300000, OFF)]});
  assert.deepEqual([rw[0].art, w.ags[0].arrivalMs, rw[0].anker.imPlan], ["spaeter", w.T0 + 300000 + 200, false]);
  // dieselbe Zeit als Fake (1 Katapult) oder als AG: zählt nicht
  for (const units of [u({catapult: 1, spy: 1}), u({snob: 1, axe: 50})]) {
    const f = staffelSzenario();
    laeuftLetzte(f);
    assert.deepEqual(K.agsAngleichen(f.items, {now: jetzt, world: f.w, laufend: [lauf({x: 515, y: 515}, f.T0 + 600000, units)]}), []);
  }
  // ohne Truppenzahlen: zählt vorsichtshalber als Off
  const o = staffelSzenario();
  laeuftLetzte(o);
  assert.equal(K.agsAngleichen(o.items, {now: jetzt, world: o.w, laufend: [lauf({x: 515, y: 515}, o.T0 + 600000, u({}))]})[0].art, "spaeter");
  // auf ein anderes Ziel: keine Wirkung
  const a = staffelSzenario();
  laeuftLetzte(a);
  assert.deepEqual(K.agsAngleichen(a.items, {now: jetzt, world: a.w, laufend: [{von: {x: 515, y: 515}, nach: {x: 1, y: 1}, arrivalMs: a.T0 + 600000, units: OFF}]}), []);
  // Dennis' Fall: die Offs des Plans fehlen in der Übersicht des Spielers (aus anderen Dörfern geschickt), die laufende Off
  // kommt 20 min vor dem Train: Train rückt an sie, die Plan-Offs stehen im Hinweis
  const d = staffelSzenario();
  const rd = K.agsAngleichen(d.items, {now: jetzt, world: d.w, mitUebersicht: ["A"], laufend: [lauf({x: 400, y: 400}, d.T0 - 1200000, OFF)]});
  assert.deepEqual([rd[0].art, d.ags[0].arrivalMs, rd[0].nachTrain, rd[0].nachGeplant, rd[0].ohneAbschick, rd[0].offsMit], ["frueher", d.T0 - 1200000 + 200, 0, 0, 3, 3]);
  // ohne Übersicht des Spielers läuft seine letzte Off laut Plan nicht: Train bleibt, kein Hinweis auf Offs danach
  const e = staffelSzenario(), vorE = e.ags.map(x => x.arrivalMs);
  const re = K.agsAngleichen(e.items, {now: jetzt, world: e.w, laufend: [lauf({x: 400, y: 400}, e.T0 - 1200000, OFF)]});
  assert.deepEqual([re[0].art, re[0].nachTrain, e.ags.map(x => x.arrivalMs)], ["wartet", 0, vorE]);
  // AG-Ziel ganz ohne Offs im Plan: nur die laufende zählt
  const n = staffelSzenario();
  const nur = n.items.filter(i => i.art === "ag");
  const rn = K.agsAngleichen(nur, {now: jetzt, world: n.w, laufend: [lauf({x: 515, y: 515}, n.T0 + 600000, OFF)]});
  assert.deepEqual([rn.length, rn[0].art, n.ags[0].arrivalMs], [1, "spaeter", n.T0 + 600000 + 200]);
  assert.deepEqual(K.agsAngleichen(staffelSzenario().items.filter(i => i.art === "ag"), {now: jetzt}), [], "ohne Offs und ohne laufende: nichts");
  assert.deepEqual([K.laufArt(OFF), K.laufArt(u({axe: 3})), K.laufArt(u({})), K.laufArt(u({snob: 1}))], ["off", "fake", "unbekannt", "ag"]);
});

test("Offs staffeln: zuletzt abgeschickte Off in der Sekunde des Trains, andere 5 bis 15 Minuten vorher; zurück auf die Sekunde", () => {
  const s = staffelSzenario(), jetzt = Math.min(...s.items.map(i => i.sendMs)) - 3600000;
  const letzte = s.offs.slice().sort((a, b) => b.sendMs - a.sendMs)[0];
  const T = s.ags[0].arrivalMs;
  const r = K.offsZeitenNeu(s.items, {art: "staffeln", minMin: 5, maxMin: 15, now: jetzt, world: s.w, rng: K.mulberry32(3)});
  assert.equal(r.ziele, 1);
  assert.equal(letzte.arrivalMs, T - 200);
  s.offs.filter(o => o !== letzte).forEach(o => {
    assert.ok(T - o.arrivalMs >= 5 * 60000 - 30000 && T - o.arrivalMs <= 15 * 60000 + 30000, (T - o.arrivalMs) / 60000 + " min");
    assert.ok(o.sendMs < letzte.sendMs, "die anderen gehen vorher los");
  });
  s.items.forEach(i => assert.equal(i.arrivalMs - i.sendMs, K.travelS(s.w, i.slow, K.dist(i.v, i.t)) * 1000));
  assert.deepEqual(s.ags.map(a => a.arrivalMs), [0, 1, 2, 3].map(i => s.T0 + 600 + i * 200), "AGs unverändert");
  // Mindestabstand der Abschickzeiten bleibt
  const sends = s.offs.map(o => o.sendMs).sort((a, b) => a - b);
  for (let i = 1; i < sends.length; i++) assert.ok(sends[i] - sends[i - 1] >= 3000);
  // zurück in eine Sekunde: in Abschickreihenfolge je 200 ms vor dem Train
  K.offsZeitenNeu(s.items, {art: "sekunde", now: jetzt, world: s.w});
  const nachSend = s.offs.slice().sort((a, b) => a.sendMs - b.sendMs).map(o => T - o.arrivalMs);
  assert.deepEqual(nachSend, [600, 400, 200]);
  // unterwegs oder zu knapp: bleibt
  const s2 = staffelSzenario();
  s2.offs[0].gesendet = s2.offs[0].arrivalMs;
  const fest = s2.offs[0].arrivalMs;
  K.offsZeitenNeu(s2.items, {art: "staffeln", now: Math.min(...s2.items.map(i => i.sendMs)) - 3600000, world: s2.w, rng: K.mulberry32(1)});
  assert.equal(s2.offs[0].arrivalMs, fest);
  // Nachtbonus: AG kurz nach Ende des Nachtbonus, Offs dürfen nicht hinein
  const s3 = staffelSzenario();
  const nachtEnde = Date.UTC(2026, 10, 14, 7, 0);   // 08:00 Berlin
  const d = nachtEnde + 4 * 60000 - s3.ags[0].arrivalMs;
  s3.items.forEach(i => { i.arrivalMs += d; i.sendMs += d; });
  K.offsZeitenNeu(s3.items, {art: "staffeln", minMin: 5, maxMin: 15, now: Math.min(...s3.items.map(i => i.sendMs)) - 3600000, world: s3.w, rng: K.mulberry32(2)});
  s3.offs.forEach(o => assert.ok(!K.istNacht(s3.w, o.arrivalMs), K.fmtZeit(o.arrivalMs, true)));
});

test("Export eines eingelesenen Befehls mit geänderter Ankunft: neue Ankunft im DS-Ultimate-JSON", () => {
  const roh = {source: 1, destination: 2, slowest_unit: 8, arrival_time: 1793600000, type: 8, support_boost: 0, tribe_skill: 0, ms: 250};
  const it = {source: 1, destination: 2, arrivalMs: 1793600000250, sendMs: 1793590000250, units: {}, roh};
  assert.deepEqual(K.importDSU([it]).items[0], roh, "unverändert durchgereicht");
  it.arrivalMs += 300000 + 500;
  const o = K.importDSU([it]).items[0];
  assert.equal(o.arrival_time, 1793600300);
  assert.equal(o.ms, 750);
});

test("Planer: Offs vor dem AG gestaffelt, nur die letzte in der Sekunde des Trains (Dennis 13.11.2026 15:40, 1b)", () => {
  const input = szenario({clean_per_target: 3});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  let gestaffelt = 0;
  r.ziele.filter(z => z.geadelt).forEach(z => {
    const its = r.items.filter(i => i.t.id === z.id);
    const offs = its.filter(i => i.kind === "clean").sort((a, b) => a.arrivalMs - b.arrivalMs), ag = Math.min(...its.filter(i => i.kind === "ag").map(i => i.arrivalMs));
    if (offs.length < 2) return;
    const letzte = offs[offs.length - 1];
    assert.ok(ag - letzte.arrivalMs > 0 && ag - letzte.arrivalMs < 1000, "letzte Off direkt vor dem Train");
    offs.slice(0, -1).forEach(o => {
      const vor = ag - o.arrivalMs;
      assert.ok(vor === 200 * (offs.length - offs.indexOf(o)) || (vor >= 60000 && vor <= 15 * 60000 + 2000), "Vorlauf " + vor);
      if (vor >= 60000) gestaffelt++;
      offs.slice(0, -1).forEach(p => { if (p !== o && ag - p.arrivalMs >= 60000 && vor >= 60000) assert.ok(Math.abs(p.arrivalMs - o.arrivalMs) >= 29000, "gestaffelte Offs mindestens 30 s auseinander"); });
    });
    // Ankunft im Zeitraum, die gestaffelten untereinander mehr Rammen zuerst (welche in der Train-Sekunde landet, entscheidet
    // seit 04.12.2026 das Bündeln der Abschickzeiten, eigener Test)
    offs.forEach(o => assert.ok(o.arrivalMs >= input.arrival.from && !K.istNacht(K.makeWorld(), o.arrivalMs)));
    for (let i = 1; i < offs.length - 1; i++) assert.ok(offs[i - 1].units.ram >= offs[i].units.ram);
  });
  assert.ok(gestaffelt > 0, "mindestens eine Off gestaffelt");
  // 0 bis 0: alle in einer Sekunde wie bisher
  const r0 = K.plan(szenario({clean_per_target: 3, off_staffel_min: 0, off_staffel_max: 0}));
  r0.ziele.filter(z => z.geadelt).forEach(z => {
    const its = r0.items.filter(i => i.t.id === z.id), ag = Math.min(...its.filter(i => i.kind === "ag").map(i => i.arrivalMs));
    its.filter(i => i.kind === "clean").forEach(o => assert.ok(ag - o.arrivalMs > 0 && ag - o.arrivalMs < 1000));
  });
  // gleicher Würfel, gleicher Plan
  assert.deepEqual(K.plan(szenario({clean_per_target: 3})).items.map(i => i.arrivalMs), r.items.map(i => i.arrivalMs));
});

test("Fakes aufstocken: laufende Angriffe ohne Plan zählen je Ziel mit und sperren das Paar (Dennis 13.11.2026 17:20)", () => {
  const {w, ank, plan, eigene, ziele, sendOff} = importSzenario();
  plan.items.splice(2, 1);
  const lauf = laufend => K.fakesNachImport({world: w, cfg: {fakes_max_je_dorf: 3}, now: sendOff - 6 * 3600000, seed: 1,
    ankunft: {from: ank - 1800000, to: ank + 1800000}, items: plan.items.map(i => Object.assign({}, i)), laufend,
    spieler: [{key: "A", name: "A", soll: 6, villages: eigene, fenster: []}]});
  const ohne = lauf([]), auf = ziel => r => r.neu.filter(f => f.destination === ziel).length;
  // auf das erste Ziel laufen schon viele Angriffe aus der Übersicht: bekommt weniger neue Fakes
  const viele = Array.from({length: 8}, (_, i) => ({source: 700 + i, destination: ziele[0].id}));
  const mit = lauf(viele.concat([{source: eigene[2].id, destination: ziele[1].id}]));
  assert.ok(auf(ziele[0].id)(mit) < auf(ziele[0].id)(ohne) || auf(ziele[0].id)(ohne) === 0, auf(ziele[0].id)(ohne) + " → " + auf(ziele[0].id)(mit));
  assert.ok(!mit.neu.some(f => f.source === eigene[2].id && f.destination === ziele[1].id), "Paar aus der Übersicht gesperrt");
  assert.equal(mit.ziele.find(z => z.t.id === ziele[0].id).fakes - auf(ziele[0].id)(mit), 8);
});

test("Fakes je Spieler reduzieren: höchstens N, zuerst von den Zielen mit den meisten Fakes (Dennis 13.11.2026 18:44)", () => {
  const input = szenario({fakes_per_village: 3});
  const r0 = K.plan(input);
  const a = input.attackers.find(x => r0.items.filter(i => i.kind === "fake" && i.att === x.id).length >= 4);
  assert.ok(a, "Angreifer mit Fakes");
  const vorher = r0.items.filter(i => i.kind === "fake" && i.att === a.id).length, ziel = Math.floor(vorher / 2);
  a.fakeMax = ziel;
  const r = K.plan(input);
  const nach = r.items.filter(i => i.kind === "fake" && i.att === a.id);
  assert.equal(nach.length, ziel);
  assert.deepEqual(r.fakeReduziert.find(x => x.att === a.id), {att: a.id, max: ziel, vorher, ist: ziel});
  // andere Angreifer und Offs/AGs unverändert in der Zahl
  input.attackers.filter(x => x !== a).forEach(x => assert.equal(r.items.filter(i => i.kind === "fake" && i.att === x.id).length, r0.items.filter(i => i.kind === "fake" && i.att === x.id).length));
  assert.equal(r.items.filter(i => i.kind !== "fake").length, r0.items.filter(i => i.kind !== "fake").length);
  assert.deepEqual(K.pruefePlan(r, input).filter(x => !/Mindestabstand/.test(x)), []);
  // Ziele: die mit den meisten Fakes verlieren zuerst, kein Ziel verliert seinen letzten Fake, solange andere zwei haben
  const proZiel = its => { const m = new Map(); its.filter(i => i.kind === "fake").forEach(i => m.set(i.t.id, (m.get(i.t.id) || 0) + 1)); return m; };
  const m0 = proZiel(r0.items), m1 = proZiel(r.items);
  const verloren = [...m0.keys()].filter(t => !m1.has(t)).length;
  assert.ok(verloren === 0 || [...m1.values()].every(n => n <= 1), "Ziele ganz ohne Fake nur, wenn sonst keins mehr zwei hat");
  // 0: keine Fakes für ihn
  a.fakeMax = 0;
  assert.equal(K.plan(input).items.filter(i => i.kind === "fake" && i.att === a.id).length, 0);
});

test("Bilanz: Fakes, die an der Zeit scheitern, mit nächstem Ziel und spätester Abschickzeit (Dennis 13.11.2026 18:53)", () => {
  // Abschickzeitraum so spät, dass kein Fakeziel mehr rechtzeitig ankommt
  const input = szenario({fakes_per_village: 3, zeitraeume: "streng"}, {windows: K.parseFenster("03.11.2026 06:00 bis 06:20").fenster});
  input.agTargets = [];
  const r = K.plan(input);
  assert.equal(r.items.filter(i => i.kind === "fake").length, 0);
  Object.values(r.fakeDoerfer).forEach(fd => {
    assert.equal(fd.zeit, fd.faehig);
    assert.ok(fd.naechst.felder > 0 && fd.naechst.spaetestens < Date.UTC(2026, 10, 3, 5, 0), K.fmtZeit(fd.naechst.spaetestens));
  });
  assert.ok(r.warnings.some(w => w.art === "fakezeit" && /kein Fakeziel passt zeitlich/.test(w.text)));
  // mit passendem Zeitraum: keine Meldung
  const r2 = K.plan(szenario({fakes_per_village: 3}));
  assert.ok(!r2.warnings.some(w => w.art === "fakezeit"));
});

test("Offs staffeln: eine einzelne Off direkt vor dem Train bleibt unverändert (Dennis 13.11.2026 19:20)", () => {
  const s = staffelSzenario(), jetzt = Math.min(...s.items.map(i => i.sendMs)) - 3600000;
  const items = [s.offs[0]].concat(s.ags);                          // nur eine Off, 600 ms vor dem ersten AG
  const vorher = s.offs[0].arrivalMs;
  const r = K.offsZeitenNeu(items, {art: "staffeln", now: jetzt, world: s.w, rng: K.mulberry32(1)});
  assert.equal(s.offs[0].arrivalMs, vorher);
  assert.equal(r.offs, 0);
  // landet sie nach dem Train, rückt sie davor
  s.offs[0].arrivalMs = s.ags[0].arrivalMs + 500; s.offs[0].sendMs += s.ags[0].arrivalMs + 500 - vorher;
  K.offsZeitenNeu(items, {art: "staffeln", now: jetzt, world: s.w, rng: K.mulberry32(1)});
  assert.equal(s.offs[0].arrivalMs, s.ags[0].arrivalMs - 200);
});

test("Off-Dörfer als Liste mit Standard-Off: nur Offs, Export alle Äxte, LKav, Rammen und 1 Späher (Dennis 14.11.2026 00:22)", () => {
  const input = szenario({fakes_per_village: 2});
  const vu = K.vorlageEinheiten(input.cfg, W);
  assert.ok(K.classify({units: vu, pts: 10000}, W, input.cfg, 0).isOff, "Vorlage zählt als Off");
  input.attackers[1].villages = input.attackers[1].villages.map(v => v.id === 22 || v.id === 23
    ? {id: v.id, name: v.name, x: v.x, y: v.y, pts: v.pts, units: Object.assign({}, vu), nobles: 0, vorlage: true} : v);
  const r = K.plan(input);
  const aus = r.items.filter(i => i.v.id === 22 || i.v.id === 23);
  assert.ok(aus.length >= 1, "Standard-Offs eingeplant");
  assert.ok(aus.every(i => i.kind === "clean" || i.kind === "rest"), "nur Offs, keine AGs, keine Fakes");
  // DS-Ultimate-JSON: nur Zahlen (der Import prüft jede Einheit als ganze Zahl, Befund 14.11.2026), „all“ nur im Workbench-Export
  const dsu = K.toDSU(aus).items[0];
  assert.equal(dsu.axe, "0"); assert.equal(dsu.light, "0"); assert.equal(dsu.ram, "0");
  assert.equal(dsu.spy, "1"); assert.equal(dsu.catapult, "0"); assert.equal(dsu.spear, "0");
  assert.equal(dsu.slowest_unit, K.UNITS.indexOf("ram"));
  // übrige Befehle mit Zahlen
  const normal = K.toDSU(r.items.filter(i => i.kind === "clean" && !i.v.vorlage)).items[0];
  assert.match(normal.axe, /^\d+$/);
  // DS-Workbench-Zeile mit demselben Text; eingelesen bleibt der Text erhalten
  const zurueck = K.parsePlan(K.toWB(aus)).items[0];
  assert.equal(zurueck.text.axe, K.VORLAGE_ALLE);
  assert.equal(zurueck.text.ram, K.VORLAGE_ALLE);
  assert.equal(zurueck.units.spy, 1);
  assert.equal(zurueck.slow, "ram");
  assert.equal(K.importArt(zurueck), "off");
});

test("Fakes aufstocken: Off mit „all“ im Plan nimmt alle Einheiten dieser Art, Text bleibt im Export (Dennis 14.11.2026)", () => {
  const {w, ank, eigene, ziele, sendOff, dsu} = importSzenario();
  dsu.items[0] = Object.assign({}, dsu.items[0], {axe: "all", light: "all", ram: "all", spy: "1", catapult: "0"});
  const plan = K.parsePlan(JSON.stringify(dsu));
  const dorf = id => eigene.find(v => v.id === id) || ziele.find(t => t.id === id);
  plan.items.forEach(it => { it.v = dorf(it.source); it.t = dorf(it.destination); it.spieler = "A"; });
  assert.deepEqual(plan.items[0].text, {axe: "all", light: "all", ram: "all"});
  assert.equal(K.importDSU(plan.items.slice(0, 1), plan.meta).items[0].ram, "0", "JSON nur Zahlen");
  assert.equal(K.parsePlan(K.importWB(plan.items.slice(0, 1))).items[0].text.light, "all");
  const r = K.fakesNachImport({world: w, cfg: {fakes_max_je_dorf: 3}, now: sendOff - 6 * 3600000, seed: 1,
    ankunft: {from: ank - 1800000, to: ank + 1800000}, items: plan.items, laufend: [],
    spieler: [{key: "A", name: "A", soll: 20, rammenMax: 5, villages: eigene, fenster: []}]});
  const ausOff = r.neu.filter(f => f.source === eigene[0].id);
  assert.ok(ausOff.every(f => !f.units.ram), "keine Rammen mehr im Off-Dorf: " + JSON.stringify(ausOff.map(f => f.units)));
});

test("Off-Ziele: Zahl je Ziel, Zuordnung, gestaffelt, erst Clean-Offs, selbst ohne Fakes (Dennis 14.11.2026, 1b 2a 3a 4b)", () => {
  const v = (id, x, y, units) => ({id, name: "D" + id, x, y, pts: 10000, units, nobles: units.snob || 0});
  const alpha = {id: 101, name: "Alpha", points: 300000, villages: [v(3, 499, 500, OFF()), v(4, 499, 502, OFF()), v(5, 499, 498, OFF()), v(6, 500, 501, OFF())]};
  const beta = {id: 102, name: "Beta", points: 250000, villages: [v(22, 499, 504, OFF()), v(23, 499, 496, OFF())]};
  const z = (id, x, y, n, assignee) => ({id, x, y, owner: 900, n, assignee});
  const basis = extra => Object.assign({world: W, cfg: {seed: 3}, attackers: [alpha, beta], agTargets: [], fakeTargets: [],
    arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 09:00:00:000"),
    windows: K.parseFenster("02.11.2026 16:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster, now: Date.UTC(2026, 10, 2, 12, 0)}, extra);
  const input = basis({offTargets: [z(901, 470, 500, 3), z(902, 471, 502, 1), z(903, 469, 498, 2, 102)], fakeTargets: [{id: 902, x: 471, y: 502, owner: 900}, {id: 905, x: 468, y: 503, owner: 900}]});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const auf = id => r.items.filter(i => i.kind === "offziel" && i.t.id === id).sort((a, b) => a.arrivalMs - b.arrivalMs);
  assert.deepEqual([901, 902, 903].map(id => auf(id).length), [3, 1, 2]);
  assert.ok(auf(903).every(i => i.att === 102), "zugeordnet: nur Offs von Beta");
  assert.deepEqual(r.offZiele.map(o => [o.id, o.soll, o.ist]), [[901, 3, 3], [902, 1, 1], [903, 2, 2]]);
  // gestaffelt: die anderen mindestens 30 s und höchstens 15 min vor der letzten; welche zuletzt landet, entscheidet das
  // Bündeln der Abschickzeiten (04.12.2026), nicht mehr allein die kürzeste Laufzeit
  const drei = auf(901), letzte = drei[2];
  assert.ok(drei[1].arrivalMs - drei[0].arrivalMs >= 30000 && letzte.arrivalMs - drei[1].arrivalMs >= 60000, "auseinander");
  assert.ok(letzte.arrivalMs - drei[0].arrivalMs <= 15 * 60000 + 1000, "in der Staffelspanne");
  assert.ok(r.items.filter(i => i.kind === "offziel").every(i => i.arrivalMs >= input.arrival.from && i.arrivalMs <= input.arrival.to), "im Ankunftszeitraum");
  // keine Fakes aufs Off-Ziel, auch wenn es als Fakeziel mitkommt (4b); das andere Fakeziel bekommt Fakes
  assert.ok(!r.items.some(i => i.kind === "fake" && i.t.id === 902), "Off-Ziel ohne Fakes");
  assert.ok(r.items.some(i => i.kind === "fake" && i.t.id === 905), "Fakeziel mit Fakes");
  assert.equal(K.toDSU(auf(902)).items[0].type, 8, "Symbol Off");
  // 2a: mit AG-Ziel bekommt erst das AG-Ziel seine Clean-Off; Off-Ziel mit Hinweis, wenn die Offs nicht reichen
  const knapp = basis({
    attackers: [{id: 101, name: "Alpha", points: 300000, villages: [v(1, 492, 500, DEFF(4)), v(3, 499, 500, OFF()), v(4, 499, 502, OFF())]}],
    agTargets: [{id: 911, x: 480, y: 500, owner: 900}], offTargets: [z(901, 470, 500, 3)], cfg: {seed: 3, clean_per_target: 1, uebrige_auf_ag: "aus"}});
  const rk = K.plan(knapp);
  assert.equal(rk.items.filter(i => i.kind === "clean" && i.t.id === 911).length, 1, "Clean-Off fürs AG-Ziel");
  assert.equal(rk.items.filter(i => i.kind === "offziel").length, 1);
  assert.ok(rk.warnings.some(w => w.art === "offziel" && /1 statt 3 Offs/.test(w.text)));
  // ein Dorf, das AG-Ziel ist, wird kein Off-Ziel
  assert.equal(K.plan(basis({agTargets: [{id: 901, x: 470, y: 500, owner: 900}], offTargets: [z(901, 470, 500, 2)]})).offZiele.length, 0);
});

test("AG-Trains als ein Befehl mit allen AGs, Befehlsübersicht ordnet die einzelnen AG-Befehle zu (Dennis 14.11.2026 02:42)", () => {
  const r = K.plan(szenario({}));
  const ags = r.items.filter(i => i.kind === "ag");
  const zuege = K.zuegeBuendeln(r.items).filter(i => i.kind === "ag");
  assert.ok(zuege.length < ags.length);
  zuege.forEach(z => {
    const teile = ags.filter(i => i.aktion === z.aktion);
    assert.equal(z.train, teile.length);
    assert.equal(z.units.snob, teile.reduce((n, i) => n + i.units.snob, 0));
    assert.equal(z.units.sword, teile.reduce((n, i) => n + i.units.sword, 0), "Begleitschutz summiert");
    assert.equal(z.arrivalMs, Math.min(...teile.map(i => i.arrivalMs)), "Ankunft des ersten AGs");
    assert.equal(z.notiz, z.train > 1 ? K.AG_TRAIN_NOTIZ : undefined);
  });
  // eingegebene Befehle bleiben unverändert
  assert.ok(ags.every(i => i.train == null));
  // WB-Zeilen: ebenso ein Befehl je Train
  assert.equal(K.toWB(ags).trim().split("\n").length, zuege.length);
  // Befehlsübersicht: die im Spiel einzeln geschickten AGs gehören zum einen Befehl des Trains
  const z = zuege.find(x => x.train === 4);
  const plan = K.parsePlan(JSON.stringify(K.toDSU(z.trainItems))).items;
  assert.equal(plan.length, 1); assert.equal(plan[0].units.snob, 4);
  plan.forEach(it => { it.v = z.v; it.t = z.t; });
  const bef = z.trainItems.map((i, n) => ({von: z.v, nach: z.t, arrivalMs: z.arrivalMs + 5000 + n * 50, units: Object.assign({}, i.units)}));
  const ab = K.befehleAbgleichen(plan, bef);
  assert.equal(ab.zugeordnet, 4);
  assert.equal(ab.ohnePlan.length, 0);
  assert.equal(plan[0].gesendet, z.arrivalMs + 5000);
});

test("Fakes je Fakeziel: eigene Zahl je Dorf statt „Fakes je Zieldorf“, 0 heißt keine Fakes (Dennis 18.11.2026 23:47)", () => {
  const input = szenario({fakes_per_village: 1});
  input.fakeTargets = input.fakeTargets.map((t, i) => i === 0 ? Object.assign({}, t, {n: 3}) : i === 1 ? Object.assign({}, t, {n: 0}) : t);
  const r = K.plan(input);
  const auf = id => r.items.filter(i => i.kind === "fake" && i.t.id === id).length;
  assert.equal(auf(input.fakeTargets[0].id), 3, "eigene Zahl 3");
  assert.equal(auf(input.fakeTargets[1].id), 0, "0 heißt keine Fakes");
  assert.ok(auf(input.fakeTargets[2].id) <= 1, "übrige nach Fakes je Zieldorf");
  assert.deepEqual(K.pruefePlan(r, input), []);
});

test("Fakes kommen an wie die Offs und AGs ihres Zielspielers (Dennis 04.12.2026 01:07)", () => {
  // langer Ankunftszeitraum, Abschickzeiträume an beiden Tagen, ein Dorf nah an den Zielen, das faken kann
  const mk = an => {
    const inp = szenario({fakes_per_village: 2, fake_ank_wie_echt: an, ankunft_spanne_h: 2},
      {arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 22:00:00:000"),
       windows: K.parseFenster("02.11.2026 16:00 bis 20:00\n03.11.2026 06:00 bis 12:00").fenster});
    inp.attackers[0].villages.push({id: 11, name: "D11", x: 480, y: 500, pts: 9000, units: truppen({spear: 200, ram: 60, catapult: 30, spy: 20}), nobles: 0});
    return inp;
  };
  const lage = r => {
    const ag = r.items.filter(i => i.kind === "ag").map(i => i.arrivalMs), fake = r.items.filter(i => i.kind === "fake").map(i => i.arrivalMs);
    const lo = Math.min(...ag), hi = Math.max(...ag), mehr = Math.max(0, 2 * 3600000 - (hi - lo)) / 2 + 30 * 60000 + 60000;
    return {fake, raus: fake.filter(x => x < lo - mehr || x > hi + mehr).length, text: K.fmtZeit(lo).slice(11, 16) + "-" + K.fmtZeit(hi).slice(11, 16) + " " + fake.map(x => K.fmtZeit(x).slice(11, 16)).join(" ")};
  };
  const ia = mk(true), an = K.plan(ia), aus = K.plan(mk(false)), la = lage(an), lo = lage(aus);
  assert.deepEqual(K.pruefePlan(an, ia), []);
  assert.ok(la.fake.length > 0, "Fakes geplant");
  assert.equal(la.raus, 0, "alle Fakes in der Spanne der AGs: " + la.text);
  assert.ok(lo.raus > 0, "ohne die Einstellung streuen sie über den Zeitraum: " + lo.text);
});

test("Staffel bündelt die Abschickzeiten: Train-Sekunde und Vorlauf je Ziel (Dennis 04.12.2026 01:53, 02:06)", () => {
  // Dennis' Fall: zwei Offs mit langer Laufzeit, eine mit 10 min kürzerer; bisher landete die kürzere in der Train-Sekunde
  // und die anderen 5 bis 15 min davor, also 15 bis 25 min Abstand beim Abschicken. Seit 02:06: Beginn der Spanne nur
  // Orientierung (mindestens 1 min), „mehr Rammen zuerst“ nur bei Wallbrechern (50 Rammen mehr)
  const w = K.makeWorld(), t = {id: 950, x: 600, y: 600, owner: 900};
  const v = (id, x, y, ram) => ({id, name: "D" + id, x, y, pts: 10000, units: truppen({axe: 6000, light: 3000, ram, catapult: 50, spy: 100}), nobles: 0});
  const ag = {id: 960, name: "AG", x: 620, y: 600, pts: 10000, units: Object.assign(DEFF(4), {snob: 4}), nobles: 4};
  const lauf = (r1, r2, r3) => {
    const inp = {world: w, cfg: {seed: 2, clean_per_target: 3, uebrige_auf_ag: "aus", max_lauf_ag_h: 0, ohne_fakes: true, fakes_per_village: 0, off_staffel_min: 5, off_staffel_max: 15},
      attackers: [{id: 101, name: "A", points: 300000, villages: [v(1, 638, 600, r1), v(2, 638, 601, r2), v(3, 637, 607, r3), ag]}],
      agTargets: [t], fakeTargets: [], arrival: K.parseAnkunft("04.11.2026 20:00:00:000 bis 23:00:00:000"),
      windows: K.parseFenster("03.11.2026 22:00 bis 04.11.2026 23:00").fenster, now: Date.UTC(2026, 10, 3, 12, 0)};
    const r = K.plan(inp);
    assert.deepEqual(K.pruefePlan(r, inp), []);
    const offs = r.items.filter(i => i.kind === "clean").sort((a, b) => a.arrivalMs - b.arrivalMs), agAnk = Math.min(...r.items.filter(i => i.kind === "ag").map(i => i.arrivalMs));
    assert.equal(offs.length, 3);
    assert.ok(agAnk - offs[2].arrivalMs > 0 && agAnk - offs[2].arrivalMs < 1000, "letzte Off direkt vor dem Train");
    offs.slice(0, 2).forEach(o => assert.ok(agAnk - o.arrivalMs >= 60000 && agAnk - o.arrivalMs <= 15 * 60000 + 2000, "gestaffelt: 1 bis 15 min vorher"));
    assert.ok(offs[1].arrivalMs - offs[0].arrivalMs >= 30000, "30 s auseinander");
    const sends = offs.map(o => o.sendMs);
    return {spanne: Math.max(...sends) - Math.min(...sends), erste: offs[0].v.id};
  };
  // gleich gebaute Offs: alle drei gehen fast gleichzeitig los, egal wie die Rammen ein paar Stück abweichen
  const a = lauf(290, 285, 300), b = lauf(290, 285, 270);
  assert.ok(a.spanne <= 3 * 60000, "fast gleichzeitig: " + Math.round(a.spanne / 1000) + " s");
  assert.ok(b.spanne <= 3 * 60000, "fast gleichzeitig: " + Math.round(b.spanne / 1000) + " s");
  // Wallbrecher (Dorf 2 mit 60 Rammen mehr) landet vor den anderen
  const c = lauf(290, 350, 290);
  assert.equal(c.erste, 2, "Wallbrecher zuerst");
});

test("Staffel wie bisher bleibt wählbar (staffel_buendeln false), die Seite rechnet beide (Dennis 04.12.2026 02:13, 1b)", () => {
  const ex = {windows: K.parseFenster("02.11.2026 12:00 bis 23:30").fenster, arrival: K.parseAnkunft("03.11.2026 08:00:00:000 bis 14:00:00:000")};
  const an = K.plan(szenario({seed: 2, clean_per_target: 3}, ex)), aus = K.plan(szenario({seed: 2, clean_per_target: 3, staffel_buendeln: false}, ex));
  assert.deepEqual(K.pruefePlan(aus, szenario({seed: 2, clean_per_target: 3, staffel_buendeln: false}, ex)), []);
  assert.equal(an.cfg.staffel_buendeln, true);
  assert.equal(aus.cfg.staffel_buendeln, false);
  // wie bisher: die Off mit der kürzesten Laufzeit landet in der Train-Sekunde
  aus.ziele.filter(z => z.geadelt).forEach(z => {
    const its = aus.items.filter(i => i.t.id === z.id), offs = its.filter(i => i.kind === "clean").sort((a, b) => a.arrivalMs - b.arrivalMs);
    if (offs.length < 2) return;
    assert.ok(offs.every(o => K.dist(o.v, z) >= K.dist(offs[offs.length - 1].v, z) - 1e-9));
  });
  const w = [an, aus].map(K.wahlWert);
  assert.ok(w.every(Boolean), "beide bewertbar, die Seite nimmt den besseren");
});

test("AGs angleichen nimmt noch nicht abgeschickte Offs mit; geht der Train vor der letzten Off los, kommen die Offs davor (Dennis 05.12.2026 02:07)", () => {
  const w = K.makeWorld(), T = Date.UTC(2026, 11, 6, 7, 10);           // 08:10 Berlin
  const t = {id: 950, x: 520, y: 520, owner: 7}, u = x => Object.assign(Object.fromEntries(K.UNITS.map(n => [n, 0])), x);
  const mk = (id, x, y, art, ank) => {
    const v = {id, x, y, name: "D" + id}, slow = art === "ag" ? "snob" : "ram";
    return {source: id, destination: t.id, v, t, art, fake: false, type: art === "ag" ? 11 : 8, slow, spieler: "A",
            units: art === "ag" ? u({axe: 100, snob: 1}) : u({axe: 6000, light: 2500, ram: 250}), arrivalMs: ank, sendMs: ank - K.travelS(w, slow, K.dist(v, t)) * 1000};
  };
  // gestaffelt: 10 und 5 min vorher, die letzte (weit weg, geht zuerst los) direkt vor dem Train
  const szen = nah => {
    const o1 = mk(1, 500, 500, "off", T - 600000), o2 = mk(2, 501, 500, "off", T - 300000);
    const o3 = nah ? mk(3, 518, 518, "off", T - 200) : mk(3, 499, 499, "off", T - 200);
    const ag = mk(4, 512, 512, "ag", T);
    return {o1, o2, o3, ag, items: [o1, o2, o3, ag]};
  };
  const jetzt = s => Math.min(...s.items.map(i => i.sendMs)) - 3600000;
  // 1) letzte Off 2 min zu früh abgeschickt: Train 2 min früher, die beiden anderen rücken mit
  const a = szen(false);
  assert.ok(a.o3.sendMs < a.ag.sendMs, "die letzte geht laut Plan vor dem AG los");
  K.befehleAbgleichen(a.items, [{von: a.o3.v, nach: t, arrivalMs: a.o3.arrivalMs - 120000, units: a.o3.units}]);
  const vorA = [a.o1.arrivalMs, a.o2.arrivalMs];
  const ra = K.agsAngleichen(a.items, {now: jetzt(a), mitUebersicht: ["A"], standJe: {A: jetzt(a)}, gapMs: 100});
  assert.deepEqual([ra[0].art, ra[0].offsMit, a.ag.arrivalMs], ["frueher", 2, T - 200 - 120000 + 100]);
  assert.deepEqual([a.o1.arrivalMs, a.o2.arrivalMs], vorA.map(x => x + (T - 200 - 120000 + 100 - T)), "Offs rücken mit");
  assert.ok(a.o2.arrivalMs < a.ag.arrivalMs && a.o1.sendMs < a.o2.sendMs + 600000);
  // 2) die letzte Off liegt nah und ginge erst nach dem AG los: nichts läuft → Train bleibt, sie kommt 1 min vor den Train
  const b = szen(true);
  assert.ok(b.o3.sendMs > b.ag.sendMs, "die letzte ginge erst nach dem AG los");
  const rb = K.agsAngleichen(b.items, {now: jetzt(b), mitUebersicht: ["A"], standJe: {A: jetzt(b)}, gapMs: 100});
  assert.deepEqual([rb[0].art, rb[0].agZuerst, rb[0].offsVor, b.ag.arrivalMs], ["offsVor", true, 1, T]);
  assert.equal(b.o3.arrivalMs, Math.floor((T - 60000) / 1000) * 1000);
  // 3) wie 2, aber die erste Off läuft schon (30 s später als geplant): Train an sie, die anderen davor
  const c = szen(true);
  K.befehleAbgleichen(c.items, [{von: c.o1.v, nach: t, arrivalMs: c.o1.arrivalMs + 30000, units: c.o1.units}]);
  const lauf1 = c.o1.arrivalMs + 30000;
  const rc = K.agsAngleichen(c.items, {now: jetzt(c), mitUebersicht: ["A"], standJe: {A: jetzt(c)}, gapMs: 100});
  assert.deepEqual([rc[0].art, rc[0].agZuerst, c.ag.arrivalMs], ["frueher", true, lauf1 + 100]);
  assert.ok(c.o2.arrivalMs < lauf1 && c.o3.arrivalMs < lauf1, "die noch nicht abgeschickten landen vor der laufenden Off und dem Train");
  assert.ok(c.o2.arrivalMs !== c.o3.arrivalMs);
  assert.equal(rc[0].offsZuSpaet, 0);
  // 4) AG läuft schon, eine noch nicht abgeschickte Off käme danach: sie kommt davor
  const d = szen(false);
  K.befehleAbgleichen(d.items, [{von: d.ag.v, nach: t, arrivalMs: T - 400000, units: d.ag.units}]);
  const rd = K.agsAngleichen(d.items, {now: jetzt(d), mitUebersicht: ["A"], standJe: {A: jetzt(d)}, gapMs: 100});
  assert.ok(rd.some(x => x.offsVor >= 1), JSON.stringify(rd.map(x => x.art)));
  [d.o2, d.o3].forEach(o => assert.ok(o.arrivalMs < T - 400000, "vor dem laufenden AG"));
});

test("Train-Sekunde: die zuletzt ankommende Clean-Off geht vor dem ersten AG los (Dennis 05.12.2026 02:07)", () => {
  // eine Off weit weg (geht nachts los), eine nah (ginge erst nach dem AG los); bisher landete die nahe in der Train-Sekunde
  const w = K.makeWorld(), t = {id: 950, x: 600, y: 600, owner: 900};
  const v = (id, x, y) => ({id, name: "D" + id, x, y, pts: 10000, units: truppen({axe: 6000, light: 3000, ram: 280, catapult: 50, spy: 100}), nobles: 0});
  const ag = {id: 960, name: "AG", x: 612, y: 600, pts: 10000, units: Object.assign(DEFF(4), {snob: 4}), nobles: 4};
  for (const sb of [true, false]) {
    const inp = {world: w, cfg: {seed: 3, clean_per_target: 2, uebrige_auf_ag: "aus", max_lauf_ag_h: 0, ohne_fakes: true, fakes_per_village: 0, staffel_buendeln: sb},
      attackers: [{id: 101, name: "A", points: 300000, villages: [v(1, 640, 600), v(2, 604, 600), ag]}],
      agTargets: [t], fakeTargets: [], arrival: K.parseAnkunft("05.11.2026 20:00:00:000 bis 23:00:00:000"),
      windows: K.parseFenster("04.11.2026 00:00 bis 05.11.2026 23:00").fenster, now: Date.UTC(2026, 10, 3, 12, 0)};
    const r = K.plan(inp);
    assert.deepEqual(K.pruefePlan(r, inp), []);
    const offs = r.items.filter(i => i.kind === "clean").sort((a, b) => a.arrivalMs - b.arrivalMs), ags = r.items.filter(i => i.kind === "ag");
    assert.equal(offs.length, 2);
    const letzte = offs[offs.length - 1], agSend = Math.min(...ags.map(a => a.sendMs));
    assert.ok(letzte.sendMs <= agSend - 60000, (sb ? "gebündelt" : "wie bisher") + ": letzte Off " + K.fmtZeit(letzte.sendMs) + " vor dem AG " + K.fmtZeit(agSend));
    assert.equal(letzte.v.id, 1, "die weit entfernte landet in der Train-Sekunde");
    assert.ok(offs[0].arrivalMs < letzte.arrivalMs - 30000, "die nahe landet vorher");
  }
});

// Dennis 05.12.2026 02:59: „wenn ich einfach direkt alle Langzeit-Offs losschicke, hab ich alles geclustert, und es ist eh besser,
// Kurzlaufzeit-Offs flexibel an der Front zu haben“; Offs aus Nachbardörfern gehen zusammen auf dasselbe Ziel
const langEingabe = (cfg, offs, ziele, agDoerfer) => {
  const v = (id, x, y, extra) => Object.assign({id, name: "D" + id, x, y, pts: 10000, units: truppen({axe: 6000, light: 3000, ram: 280, catapult: 50, spy: 100}), nobles: 0}, extra);
  const ag = (id, x, y) => ({id, name: "AG" + id, x, y, pts: 10000, units: Object.assign(DEFF(4), {snob: 4}), nobles: 4});
  return {world: K.makeWorld(), cfg: Object.assign({seed: 3, clean_per_target: 2, uebrige_auf_ag: "aus", max_lauf_ag_h: 0, ohne_fakes: true, fakes_per_village: 0}, cfg),
    attackers: [{id: 101, name: "A", points: 300000, villages: offs.map(([id, x, y, extra]) => v(id, x, y, extra)).concat(agDoerfer.map(([id, x, y]) => ag(id, x, y)))}],
    agTargets: ziele.map(([id, x, y]) => ({id, x, y, owner: 900})), fakeTargets: [], arrival: K.parseAnkunft("05.11.2026 20:00:00:000 bis 23:00:00:000"),
    windows: K.parseFenster("04.11.2026 00:00 bis 05.11.2026 23:00").fenster, now: Date.UTC(2026, 10, 3, 12, 0)};
};

test("Clean-Offs: lange Laufzeit zuerst, kurze bleiben frei; „kurz“ wie bis 05.12.2026 (Dennis 05.12.2026 02:59)", () => {
  assert.equal(K.CFG_DEFAULT.clean_lauf, "lang");
  const offs = [[1, 640, 600], [2, 640, 601], [3, 606, 600], [4, 606, 601]];
  for (const sb of [true, false]) {
    const inp = langEingabe({staffel_buendeln: sb}, offs, [[950, 600, 600]], [[960, 612, 600]]), r = K.plan(inp);
    assert.deepEqual(K.pruefePlan(r, inp), []);
    const clean = r.items.filter(i => i.kind === "clean").sort((a, b) => a.sendMs - b.sendMs);
    assert.deepEqual(clean.map(i => i.v.id).sort(), [1, 2], "die weiten Offs auf das Ziel");
    assert.deepEqual(r.freieOffs.map(o => o.id).sort(), [3, 4], "die nahen bleiben frei");
    // Nachbardörfer: zusammen abgeschickt, aber mit dem Mindestabstand
    const d = clean[1].sendMs - clean[0].sendMs;
    assert.ok(d >= inp.cfg.min_send_gap_s * 1000 || d >= K.CFG_DEFAULT.min_send_gap_s * 1000, "Mindestabstand " + d);
    assert.ok(d <= 15 * 60000, "zusammen abgeschickt: " + Math.round(d / 1000) + " s");
    const agSend = Math.min(...r.items.filter(i => i.kind === "ag").map(i => i.sendMs));
    assert.ok(clean.every(i => i.sendMs < agSend), "beide vor dem AG");
  }
  // „kurz“ wie bisher: eine weite Off vor dem AG (Off vor AG), dazu die nahe; eine weite bleibt frei
  const kurz = langEingabe({clean_lauf: "kurz"}, offs, [[950, 600, 600]], [[960, 612, 600]]), rk = K.plan(kurz);
  assert.deepEqual(K.pruefePlan(rk, kurz), []);
  const ck = rk.items.filter(i => i.kind === "clean").map(i => i.v.id);
  assert.ok(ck.some(id => id >= 3) && rk.freieOffs.some(o => o.id <= 2), "kurz: nahe Off verplant, weite frei: " + ck.join(","));
});

test("Clean-Offs aus Nachbardörfern gehen aufs selbe Ziel (Dennis 05.12.2026 02:59)", () => {
  // zwei Paare benachbarter Dörfer, 10 Felder auseinander; zwei Ziele mit je einem Train. Ohne Bündeln je Ziel bekäme jedes
  // Ziel die weiteste Off und dann eine aus dem anderen Paar (5 h Unterschied beim Abschicken)
  const offs = [[1, 640, 600], [2, 640, 601], [3, 650, 600], [4, 650, 601]];
  for (const sb of [true, false]) {
    const inp = langEingabe({staffel_buendeln: sb}, offs, [[950, 600, 600], [951, 600, 604]], [[960, 612, 600], [961, 612, 604]]), r = K.plan(inp);
    assert.deepEqual(K.pruefePlan(r, inp), []);
    const ziele = r.ziele.filter(z => z.geadelt);
    assert.equal(ziele.length, 2);
    ziele.forEach(z => {
      const c = r.items.filter(i => i.t.id === z.id && i.kind === "clean");
      assert.equal(c.length, 2);
      assert.equal(c[0].v.x, c[1].v.x, "Ziel " + z.id + ": beide aus demselben Paar, " + c.map(i => i.v.x + "|" + i.v.y).join(" und "));
      assert.ok(Math.abs(c[0].sendMs - c[1].sendMs) <= 15 * 60000, "zusammen abgeschickt");
    });
  }
});

test("Zeitplanung löst eine Sitzung auf, die nur mehrere Ziele zusammen räumen können (Dennis 06.12.2026 21:12)", () => {
  // P ist fest (Abschicken 12:00). A (8 h Laufzeit) und B (7:40 h) dürfen zwischen 20 und 23 Uhr ankommen, also ab 12:00 bzw.
  // 12:20 losgehen. Einzeln lohnt kein Zug: geht A zu P, steht B allein; B allein erreicht P nicht (12:20 ist mehr als 15 min
  // nach 12:00). Erst A um 12:05 bis 12:15 und B um 12:20 zusammen ergeben eine Sitzung statt zwei.
  const h = x => Date.UTC(2026, 11, 7, 0, 0) + x * 3600000, alles = [[h(-48), h(48)]];
  const att = new Map([[0, {wunsch: alles, fenster: alles, wunschF: alles, fensterF: alles}]]);
  const A = {from: h(20), to: h(23)}, P = {from: h(20), to: h(20)};
  const block = (key, id, laufH) => ({art: "ag", key, ziel: {id, x: 0, y: 0, owner: null},
    items: [{att: 0, aktion: id, offset: 0, travelMs: laufH * 3600000, kind: "ag", v: {ab: 0}}]});
  const lauf = aufloesen => {
    const bl = [block("P", 1, 8), block("A", 2, 8), block("B", 3, 23 / 3)];
    const ctx = {A, att, gapMs: 5000, zielMs: 10000, rng: K.mulberry32(1), world: K.makeWorld(), R: K.RANGFOLGE.standard, streng: false,
      anker: new Map([[0, h(13 + 2 / 60)]]), seed: 1, spanneMs: 0, halten: null, warnings: [], nurKern: true, schnell: false, aufloesen,
      AZ: z => (z.id === 1 ? P : A), vorgabe: new Map([["P", h(20)], ["A", h(21)], ["B", h(13 + 5 / 60 + 23 / 3)]])};
    const z = K.zeitenPlanen(bl, ctx);
    return {n: z.sitzungen.get(0).length, send: bl.map(b => (b.T - b.items[0].travelMs - h(0)) / 60000)};
  };
  const ohne = lauf(false), mit = lauf(undefined);
  assert.equal(ohne.n, 2, "ohne Auflösen bleiben zwei Sitzungen: " + JSON.stringify(ohne.send));
  assert.equal(mit.n, 1, "mit Auflösen eine: " + JSON.stringify(mit.send));
  assert.equal(mit.send[0], 12 * 60, "P bleibt");
  assert.ok(mit.send[2] >= 12 * 60 + 20 && mit.send[1] > 12 * 60 && mit.send[1] <= 12 * 60 + 15, "A schlägt die Brücke zu B");
});

test("Wallbrecher als einzige Off vor dem AG landet zuletzt (Dennis 05.12.2026 03:46, 1a)", () => {
  // die weite Off hat 60 Rammen mehr (Wallbrecher) und ist die einzige, die vor dem AG losgeht; bisher landete sie zuerst und
  // die nahe zuletzt, die erst nach dem AG losging
  const offs = [[1, 640, 600, {units: truppen({axe: 6000, light: 3000, ram: 320, catapult: 50, spy: 100})}],
                [2, 606, 600, {units: truppen({axe: 6000, light: 3000, ram: 260, catapult: 50, spy: 100})}]];
  for (const sb of [true, false]) {
    const inp = langEingabe({staffel_buendeln: sb}, offs, [[950, 600, 600]], [[960, 612, 600]]), r = K.plan(inp);
    assert.deepEqual(K.pruefePlan(r, inp), []);
    const clean = r.items.filter(i => i.kind === "clean").sort((a, b) => a.arrivalMs - b.arrivalMs);
    assert.equal(clean.length, 2);
    const agSend = Math.min(...r.items.filter(i => i.kind === "ag").map(i => i.sendMs));
    assert.equal(clean[1].v.id, 1, (sb ? "gebündelt" : "wie bisher") + ": der Wallbrecher landet zuletzt");
    assert.ok(clean[1].sendMs <= agSend - 60000, "und geht vor dem AG los");
    const vorher = clean[1].arrivalMs - clean[0].arrivalMs;
    assert.ok(vorher >= 60000 - 1000 && vorher <= 16 * 60000, "die andere landet 1 bis 15 min vorher: " + Math.round(vorher / 1000) + " s");
  }
  // gibt es eine andere Off vor dem AG, bleibt der Wallbrecher vorn
  const drei = offs.concat([[3, 641, 600, {units: truppen({axe: 6000, light: 3000, ram: 260, catapult: 50, spy: 100})}]]);
  const i3 = langEingabe({clean_per_target: 3}, drei, [[950, 600, 600]], [[960, 612, 600]]), r3 = K.plan(i3);
  assert.deepEqual(K.pruefePlan(r3, i3), []);
  const c3 = r3.items.filter(i => i.kind === "clean").sort((a, b) => a.arrivalMs - b.arrivalMs);
  assert.equal(c3.length, 3);
  assert.notEqual(c3[2].v.id, 1, "Wallbrecher nicht zuletzt, wenn eine andere Off vor dem AG losgeht");
  assert.ok(c3[2].sendMs <= Math.min(...r3.items.filter(i => i.kind === "ag").map(i => i.sendMs)) - 60000);
});

test("Wallbrecher-Prüfung mit Truppen unterwegs: zählt die Rammen, mit denen die Off losgeht (05.12.2026)", () => {
  // die nahe Off ist gerade unterwegs (zu Hause 0 Rammen), kommt aber vor ihrer Abschickzeit zurück; bisher galt die weite Off
  // deshalb als Wallbrecher (260 gegen 0 Rammen) und durfte nicht zuletzt ankommen, die letzte ging erst nach dem AG los
  const u = truppen({axe: 5047, light: 2600, ram: 260, catapult: 300, spy: 100});
  const heim = truppen({spy: 100});
  const offs = [[1, 640, 600, {units: u}], [2, 606, 600, {units: u, unitsHeim: heim, ab: Date.UTC(2026, 10, 4, 6, 0)}]];
  const inp = langEingabe({}, offs, [[950, 600, 600]], [[960, 612, 600]]), r = K.plan(inp);
  assert.deepEqual(K.pruefePlan(r, inp), []);
  const clean = r.items.filter(i => i.kind === "clean").sort((a, b) => a.arrivalMs - b.arrivalMs);
  assert.equal(clean.length, 2);
  const agSend = Math.min(...r.items.filter(i => i.kind === "ag").map(i => i.sendMs));
  assert.equal(clean[1].v.id, 1, "die weite Off landet zuletzt");
  assert.ok(clean[1].sendMs <= agSend - 60000, "und geht vor dem AG los");
});

test("AGs angleichen: letzte Off noch nicht abgeschickt, andere laufen schon; Train hinter die letzte laufende, stabil (Dennis 07.12.2026 12:02)", () => {
  const w = K.makeWorld(), T = Date.UTC(2026, 11, 7, 21, 18);
  const t = {id: 960, x: 530, y: 560}, u = x => Object.assign(Object.fromEntries(K.UNITS.map(n => [n, 0])), x);
  const mk = (id, x, y, art, ank) => {
    const v = {id, x, y, name: "D" + id}, slow = art === "ag" ? "snob" : "ram";
    return {source: id, destination: t.id, v, t, art, fake: false, type: art === "ag" ? 11 : 8, slow, spieler: "A",
            units: art === "ag" ? u({axe: 100, snob: 1}) : u({axe: 6000, light: 2500, ram: 250}), arrivalMs: ank, sendMs: ank - K.travelS(w, slow, K.dist(v, t)) * 1000};
  };
  // zwei Offs von weit weg laufen schon, die letzte (nah) geht erst später los, das AG landet 14 s nach ihr
  const o1 = mk(1, 528, 502, "off", T - 360000), o2 = mk(2, 525, 502, "off", T - 200), o3 = mk(3, 539, 544, "off", T - 14000), ag = mk(4, 536, 560, "ag", T);
  const items = [o1, o2, o3, ag];
  const jetzt = o2.sendMs + 3600000;
  assert.ok(o3.sendMs > jetzt + 120000 && o3.sendMs < ag.sendMs, "die letzte kommt noch und geht vor dem AG los");
  // die zweite läuft 2 min früher als geplant: sie ist jetzt die letzte laufende
  const ist2 = o2.arrivalMs - 132000;
  K.befehleAbgleichen(items, [{von: o1.v, nach: t, arrivalMs: o1.arrivalMs, units: o1.units}, {von: o2.v, nach: t, arrivalMs: ist2, units: o2.units}]);
  const opt = {now: jetzt, mitUebersicht: ["A"], standJe: {A: jetzt}, gapMs: 100};
  const r = K.agsAngleichen(items, opt);
  assert.equal(r[0].art, "frueher");
  assert.equal(ag.arrivalMs, ist2 + 100, "Train direkt hinter der letzten laufenden Off");
  assert.ok(o3.arrivalMs < ag.arrivalMs && o3.sendMs >= jetzt + 60000, "die noch nicht abgeschickte Off landet vor dem Train");
  // nochmal einlesen: nichts mehr zu tun, kein Weiterwandern um je 14 s
  const vor = [ag.arrivalMs, o3.arrivalMs];
  K.agsAngleichen(items, opt);
  assert.deepEqual([ag.arrivalMs, o3.arrivalMs], vor);
});

test("Fester Zeitpunkt kurz nach dem Nachtbonus: keine gestaffelte Off landet im Nachtbonus (Dennis 08.12.2026 14:39)", () => {
  // Zeitpunkt 08:10, Staffel 5 bis 15 min: die Spanne endet genau um 08:00; der Millisekunden-Zufall darf sie nicht überschreiten
  const offs = [[1, 640, 600], [2, 640, 601], [3, 641, 600], [4, 641, 601], [5, 639, 600], [6, 639, 601]];
  let n = 0;
  for (let seed = 1; seed <= 40; seed++) for (const sb of [true, false]) {
    const inp = langEingabe({seed, staffel_buendeln: sb, clean_per_target: 3, off_staffel_min: 5, off_staffel_max: 15}, offs, [[950, 600, 600], [951, 601, 603]], [[960, 612, 600], [961, 612, 603]]);
    inp.arrival = K.parseAnkunft("05.11.2026 08:10:00:000");
    const r = K.plan(inp);
    r.items.filter(i => i.kind === "clean").forEach(i => { n++; assert.ok(!K.istNacht(inp.world, i.arrivalMs), "seed " + seed + ": " + K.fmtZeit(i.arrivalMs) + "." + i.arrivalMs % 1000); });
    assert.deepEqual(K.pruefePlan(r, inp).filter(v => /Nachtbonus/.test(v)), []);
  }
  assert.ok(n > 100);
});

test("Hinweis, wenn ein fester Zeitpunkt Abschicken außerhalb der Zeiträume erzwingt (Dennis 08.12.2026 14:51, 1a)", () => {
  const offs = [[1, 640, 600], [2, 640, 601], [3, 606, 600]];
  const mk = ank => { const inp = langEingabe({}, offs, [[950, 600, 600]], [[960, 612, 600]]); inp.arrival = K.parseAnkunft(ank); inp.windows = K.parseFenster("05.11.2026 10:00 bis 12:00").fenster; return inp; };
  const p = K.plan(mk("05.11.2026 08:10:00:000"));
  assert.ok(p.items.some(i => i.ausserhalb), "Zeitpunkt: außerhalb");
  const w = p.warnings.find(x => x.art === "zeitpunkt");
  assert.ok(w && /fester Zeitpunkt/.test(w.text) && /Ende eintragen/.test(w.text));
  const z = K.plan(mk("05.11.2026 08:10:00:000 bis 22:59:00:000"));
  assert.ok(!z.warnings.some(x => x.art === "zeitpunkt"), "Zeitraum: kein Hinweis");
});

test("Gesamt bündeln: mehrere Ziele zugleich, nie schlechter, Plan gültig (Dennis 08.12.2026 14:54)", () => {
  const offs = [[1, 627, 639], [2, 644, 647], [3, 636, 643], [4, 623, 597], [5, 624, 645], [6, 647, 606], [7, 628, 641], [8, 646, 632]];
  const v = (id, x, y) => ({id, name: "D" + id, x, y, pts: 10000, units: truppen({axe: 6000, light: 3000, ram: 280, catapult: 50, spy: 100}), nobles: 0});
  const ag = (id, x, y) => ({id, name: "AG" + id, x, y, pts: 10000, units: Object.assign(DEFF(8), {snob: 8}), nobles: 8});
  const inp = {world: K.makeWorld(), cfg: {seed: 1, clean_per_target: 2, uebrige_auf_ag: "aus", max_lauf_ag_h: 0, ohne_fakes: true, fakes_per_village: 0, ankunft_spanne_h: 0},
    attackers: [{id: 101, name: "A", points: 300000, villages: offs.map(([i, x, y]) => v(i, x, y)).concat([ag(960, 614, 608), ag(961, 607, 643)])}],
    agTargets: [[950, 600, 600], [951, 595, 625], [952, 610, 640]].map(([id, x, y]) => ({id, x, y, owner: 900})), fakeTargets: [],
    arrival: K.parseAnkunft("05.11.2026 08:00:00:000 bis 22:59:00:000"),
    windows: K.parseFenster("04.11.2026 15:00 bis 05.11.2026 01:00\n05.11.2026 09:00 bis 22:00").fenster, now: Date.UTC(2026, 10, 3, 12, 0)};
  const r = K.plan(inp), g = K.gesamtBuendeln(inp, r);
  const wr = K.wahlWert(r), wg = K.wahlWert(g);
  assert.ok(g.gesamtGebuendelt && wg.sitzungen < wr.sitzungen, "weniger Sitzungen: " + wr.sitzungen + " → " + wg.sitzungen);
  assert.equal(wg.geadelt, wr.geadelt);
  assert.equal(wg.aussen, 0);
  assert.deepEqual(K.pruefePlan(g, inp), []);
  // nie schlechter, auch wenn es nichts zu verbessern gibt
  const g2 = K.gesamtBuendeln(inp, g);
  assert.ok(!K.besser(wg, K.wahlWert(g2), "standard"));
  // mit fester Zuteilung („Zeiten nachjustieren“) und „streng“ unverändert
  assert.equal(K.gesamtBuendeln(Object.assign({}, inp, {cfg: Object.assign({}, inp.cfg, {zeitraeume: "streng"})}), r), r);
});

test("Fakes gehen vor dem ersten AG los, nie wenn AGs schon laufen (Dennis 08.12.2026 14:52)", () => {
  let n = 0;
  for (const seed of [1, 2, 3, 4]) for (const wie of [true, false]) {
    const input = szenario({seed, fakes_per_village: 2, fake_ank_wie_echt: wie, fake_vorlauf_h: 2}, {windows: K.parseFenster("02.11.2026 10:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster});
    const r = K.plan(input);
    assert.deepEqual(K.pruefePlan(r, input), []);
    const agErst = Math.min(...r.items.filter(i => i.kind === "ag").map(i => i.sendMs));
    const fakes = r.items.filter(i => i.kind === "fake");
    n += fakes.length;
    // nie in der Sitzung des ersten AG (Dennis 16:27): vor ihrem Beginn mit einer Sitzungspause Abstand
    const agAtt = r.items.find(i => i.kind === "ag" && i.sendMs === agErst).att;
    const sitz = K.sitzungenAus(r.items.filter(i => i.att === agAtt && i.kind !== "fake").map(i => i.sendMs).sort((a, b) => a - b));
    const s0 = sitz.find(([x, y]) => agErst >= x && agErst <= y)[0];
    fakes.forEach(i => assert.ok(i.sendMs <= s0 - 15 * 60000, "seed " + seed + ": Fake " + K.fmtZeit(i.sendMs) + " zu nah an der AG-Sitzung ab " + K.fmtZeit(s0)));
  }
  assert.ok(n > 0, "es gibt Fakes");
});

test("Fakes in eigener früher Sitzung, wenn vor der AG-Sitzung keine passt (Dennis 08.12.2026 18:17, 1b und 2a)", () => {
  const W = K.parseFenster("02.11.2026 10:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster;
  const input = szenario({fakes_per_village: 2}, {windows: W});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const fakes = r.items.filter(i => i.kind === "fake");
  assert.ok(fakes.length > 0, "Fakes vorhanden");
  const g = fakeGrenze(r);
  fakes.forEach(i => assert.ok(i.sendMs <= g && W.some(([a, b]) => i.sendMs >= a && i.sendMs <= b), "vor der AG-Sitzung und im Zeitraum"));
  // gebündelt: Fakes außerhalb der Off- und AG-Sitzungen in höchstens zwei Stunden-Fenstern je Spieler
  [101, 102].forEach(a => {
    const kern = K.sitzungenAus(r.items.filter(i => i.att === a && i.kind !== "fake").map(i => i.sendMs).sort((x, y) => x - y));
    const aussen = r.items.filter(i => i.att === a && i.kind === "fake" && !kern.some(([x, y]) => i.sendMs >= x - 600000 && i.sendMs <= y + 600000)).map(i => i.sendMs).sort((x, y) => x - y);
    let n = 0, s = -Infinity;
    aussen.forEach(t => { if (t > s + 3600000) { n++; s = t; } });
    assert.ok(n <= 2, "höchstens zwei eigene Fake-Sitzungen bei " + a + ": " + n);
  });
});

test("Fakes am Anfang der Aktion: Dörfer mit langer Laufzeit faken, damit Fakes früh losgehen (Dennis 08.12.2026 18:43)", () => {
  const W = K.parseFenster("02.11.2026 10:00 bis 20:00\n02.11.2026 22:00 bis 23:30").fenster;
  const input = szenario({fakes_per_village: 2}, {windows: W});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const fakes = r.items.filter(i => i.kind === "fake").map(i => i.sendMs).sort((a, b) => a - b);
  const kern = r.items.filter(i => i.kind !== "fake").map(i => i.sendMs).sort((a, b) => a - b);
  assert.ok(fakes.length >= 4);
  // die Hälfte der Fakes geht spätestens 45 min nach der ersten Off los (vorher 77 min)
  const mitte = fakes[Math.floor((fakes.length - 1) / 2)];
  assert.ok(mitte <= kern[0] + 45 * 60000, "Median " + K.fmtZeit(mitte) + ", erste Off " + K.fmtZeit(kern[0]));
});

test("Clean-Offs je AG-Ziel einzeln (Dennis 11.12.2026 01:13)", () => {
  const input = szenario({clean_per_target: 2});
  input.agTargets[0].clean = 4; input.agTargets[1].clean = 1;
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const n = id => r.items.filter(i => i.kind === "clean" && i.t.id === id && !i.zusatz).length;
  const z = id => r.ziele.find(x => x.id === id);
  assert.equal(z(input.agTargets[0].id).soll, 4);
  assert.equal(z(input.agTargets[1].id).soll, 1);
  assert.equal(z(input.agTargets[2].id).soll, 2, "ohne Zahl: Richtwert aus der Konfig");
  assert.ok(n(input.agTargets[0].id) >= n(input.agTargets[2].id), "mehr Clean-Offs auf dem Ziel mit 4: " + [0, 1, 2].map(i => n(input.agTargets[i].id)).join("/"));
  assert.ok(n(input.agTargets[0].id) === 4 || r.warnings.some(w => w.art === "richtwert" && w.ziel === input.agTargets[0].id), "4 oder Hinweis");
  assert.ok(n(input.agTargets[1].id) <= 1 + 1, "Ziel mit 1");
});

test("AG-Laufzeiten möglichst kurz: Dorf, das als einziges ein Ziel schnell erreicht, bekommt dieses Ziel (Dennis 15.12.2026 23:31)", () => {
  // L liegt 1 Feld neben R und 2 Felder unter U; der Block B liegt 2 Felder neben R, aber 4,5 Felder von U
  const offs = [[1, 540, 520], [2, 541, 520], [3, 540, 521], [4, 541, 521], [5, 539, 520], [6, 539, 521]];
  const ziele = [[950, 500, 500], [951, 501, 502]];   // U oben, R rechts neben L
  const ags = [[960, 500, 502], [961, 503, 502]];     // L, B
  let lauf = 0, laufStd = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const inp = langEingabe({seed, ag_kurz: true, clean_per_target: 1, train_form: "ganz"}, offs, ziele, ags);
    inp.arrival = K.parseAnkunft("05.11.2026 08:00:00:000 bis 22:59:00:000");
    inp.windows = K.parseFenster("04.11.2026 08:00 bis 05.11.2026 23:00").fenster;
    const r = K.gesamtBuendeln(inp, K.plan(inp));
    assert.deepEqual(K.pruefePlan(r, inp), []);
    const ag = r.items.filter(i => i.kind === "ag");
    assert.ok(ag.filter(i => i.t.id === 950).every(i => i.v.id === 960), "seed " + seed + ": U bekommt L");
    assert.ok(ag.filter(i => i.t.id === 951).every(i => i.v.id === 961), "seed " + seed + ": R bekommt B");
    lauf += ag.reduce((s, i) => s + i.travelMs, 0);
    const inp0 = Object.assign({}, inp, {cfg: Object.assign({}, inp.cfg, {ag_kurz: false})});
    laufStd += K.gesamtBuendeln(inp0, K.plan(inp0)).items.filter(i => i.kind === "ag").reduce((s, i) => s + i.travelMs, 0);
  }
  assert.ok(lauf <= laufStd, "nie länger als ohne die Einstellung");
});

test("Spieler startet später: frühestens N h nach der ersten Off oder dem ersten AG der übrigen (Dennis 15.12.2026 23:49, 1b)", () => {
  const W = K.parseFenster("02.11.2026 08:00 bis 23:30").fenster;
  const input = szenario({}, {windows: W});
  const b = input.attackers.find(a => a.id === 102);
  b.startNachH = 1;
  const r = K.plan(input);
  assert.ok(r.startFenster && r.startFenster[102], "Grenze berechnet");
  const andere = Math.min(...r.items.filter(i => i.att !== 102 && ["ag", "clean", "offziel", "rest"].includes(i.kind)).map(i => i.sendMs));
  const kernB = r.items.filter(i => i.att === 102 && ["ag", "clean", "offziel", "rest"].includes(i.kind)).map(i => i.sendMs);
  assert.ok(Math.min(...kernB) >= andere + 3600000 - 60000, "Beta frühestens 1 h nach den anderen");
  const beta = r.items.filter(i => i.att === 102);
  assert.ok(beta.length > 0);
  beta.forEach(i => assert.ok(i.sendMs >= r.startFenster[102].ab - 1000 || i.ausserhalb, "Beta ab " + K.fmtZeit(r.startFenster[102].ab) + ": " + i.kind + " " + K.fmtZeit(i.sendMs)));
  assert.ok(beta.filter(i => i.ausserhalb).length <= beta.length / 4, "kaum außerhalb: " + beta.filter(i => i.ausserhalb).length + " von " + beta.length);
  assert.ok(r.warnings.some(w => w.art === "startNach" && w.att === 102));
  // gesamt bündeln hält die Grenze
  const g = K.gesamtBuendeln(input, r);
  g.items.filter(i => i.att === 102).forEach(i => assert.ok(i.sendMs >= r.startFenster[102].ab - 1000 || i.ausserhalb));
  assert.ok(g.startFenster);
  const kern = i => ["ag", "clean", "offziel", "rest"].includes(i.kind);
  const a0 = Math.min(...g.items.filter(i => kern(i) && i.att !== 102).map(i => i.sendMs)), b0 = Math.min(...g.items.filter(i => kern(i) && i.att === 102).map(i => i.sendMs));
  assert.ok(b0 >= a0 + 3600000 - 60000, "Abstand nach gesamt bündeln: " + K.fmtZeit(a0) + " / " + K.fmtZeit(b0));
});

/** Reiner Fakeplan mit vielen Dörfern: Spieler 301 im Westen, 302 im Osten, Ziele dazwischen; Ankunft an mehreren Tagen. */
function wellenSzenario(cfg, opt) {
  const o = Object.assign({je: 40, ziele: 24, tage: 3}, opt);
  let id = 50000;
  const spieler = (sid, name, x0) => ({id: sid, name, points: 1e6, villages: Array.from({length: o.je}, (_, k) =>
    ({id: id++, name: name + " " + k, x: x0 + (k % 10), y: 480 + Math.floor(k / 10), pts: 9000, units: DEFF(0)}))});
  const attackers = [spieler(301, "Epsilon", 430), spieler(302, "Zeta", 550)];
  const fakeTargets = Array.from({length: o.ziele}, (_, k) => ({id: id++, x: 480 + (k % 20), y: 480 + Math.floor(k / 20), owner: 910 + (k % 4)}));
  const tag = (d, von, bis) => K.parseFenster(pad2(d) + ".11.2026 " + von + " bis " + bis).fenster[0];
  const arrivals = Array.from({length: o.tage}, (_, i) => { const [from, to] = tag(5 + i, "12:00", "18:00"); return {from, to, oa: false, fake: true}; });
  return Object.assign({world: W, cfg: Object.assign({seed: 3, fakes_per_village: 2, fakes_max_je_dorf: 3}, cfg), attackers, agTargets: [], fakeTargets, extraFakeTargets: [],
    arrival: arrivals[0], arrivals, windows: K.parseFenster("04.11.2026 08:00 bis 23:00\n05.11.2026 08:00 bis 23:00\n06.11.2026 08:00 bis 23:00").fenster, now: tag(4, "07:00", "07:01")[0]}, o.extra);
}
const pad2 = n => String(n).padStart(2, "0");

test("Sehr viele Paare aus Dorf und Fakeziel: kein „Maximum call stack size exceeded“ (Dennis 29.12.2026 12:38)", () => {
  const r = K.plan(wellenSzenario({}, {je: 520, ziele: 300, tage: 1}));
  assert.equal(r.fehler, undefined);
  assert.ok(r.items.length > 100);
});

// Fakewellen (Dennis 29.12.2026 12:38): Fakezahlen je Ankunftstag, Verteilung über die Tage vor Bündeln
const tagVon = ms => K.fmtZeit(ms).slice(0, 10);
const jeZielTag = r => { const m = new Map(); r.items.forEach(i => { const k = i.t.id + "@" + tagVon(i.arrivalMs); m.set(k, (m.get(k) || 0) + 1); }); return m; };

test("Fakewellen: jedes Ziel bekommt an jedem Ankunftstag seine Zahl, Abschicken gebündelt und nur im Zeitraum", () => {
  const input = wellenSzenario({fakes_je_tag: true});
  const r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const m = jeZielTag(r);
  ["05.11.2026", "06.11.2026", "07.11.2026"].forEach(tag => input.fakeTargets.forEach(t => assert.equal(m.get(t.id + "@" + tag), 2, t.id + " am " + tag)));
  assert.equal(r.items.length, 24 * 3 * 2);
  assert.equal(r.wellen.length, 3);
  r.wellen.forEach(w => assert.deepEqual([w.soll, w.ist, w.voll, w.ohne], [48, 48, 24, 0]));
  // Obergrenze je eigenem Dorf gilt je Tag, kein Paar am selben Tag doppelt
  const je = new Map();
  r.items.forEach(i => { const k = i.v.id + "@" + tagVon(i.arrivalMs); je.set(k, (je.get(k) || 0) + 1); });
  assert.ok(Math.max(...je.values()) <= 3);
  r.items.forEach(i => { assert.ok(!i.ausserhalb); assert.ok(K.ivHas(K.ivNorm(input.windows), i.sendMs)); });
  // gebündelt: keine Sitzung mit nur einer Handvoll Fakes
  Object.values(r.sitzungen).forEach(l => { assert.ok(l.length <= 4, l.length + " Sitzungen"); l.forEach(s => assert.ok(s.n >= 5, "Sitzung mit " + s.n)); });
  // ohne die Einstellung zählen die Fakes über den ganzen Plan
  const ohne = K.plan(wellenSzenario({}));
  assert.equal(ohne.wellen, null);
  assert.ok(ohne.items.length <= 48);
});

test("Fakewellen: eigene Zahl je Ziel, Herkunftsdorf, Aufstocken und Reduzieren je Spieler", () => {
  const input = wellenSzenario({fakes_je_tag: true});
  input.fakeTargets[0].n = 3; input.fakeTargets[1].n = 0;
  const m = jeZielTag(K.plan(input));
  assert.equal(m.get(input.fakeTargets[0].id + "@06.11.2026"), 3);
  assert.equal(m.get(input.fakeTargets[1].id + "@06.11.2026"), undefined);
  // je Herkunftsdorf: jedes eigene Dorf höchstens 1 Fake je Tag, die meisten schicken ihn auch
  const h = wellenSzenario({fakes_je_tag: true, fake_modus: "herkunft", fakes_per_village: 1}), rh = K.plan(h);
  assert.deepEqual(K.pruefePlan(rh, h), []);
  const je = new Map();
  rh.items.forEach(i => { const k = i.v.id + "@" + tagVon(i.arrivalMs); je.set(k, (je.get(k) || 0) + 1); });
  assert.equal(Math.max(...je.values()), 1);
  assert.ok(rh.items.length >= 80 * 3 * 0.9, rh.items.length + " von 240");
  const auf = wellenSzenario({fakes_je_tag: true}); auf.attackers[0].fakeSoll = 150; auf.attackers[1].fakeMax = 20;
  const ra = K.plan(auf);
  assert.deepEqual(K.pruefePlan(ra, auf), []);
  assert.equal(ra.items.filter(i => i.att === 301).length, 150);
  assert.ok(ra.items.filter(i => i.att === 302).length <= 20);
});

test("Fakewellen: nicht erreichbarer Tag wird genannt, mit Vorschlag zum Abschicken", () => {
  const input = wellenSzenario({fakes_je_tag: true}, {extra: {windows: K.parseFenster("04.11.2026 08:00 bis 10:00").fenster}});
  const r = K.plan(input), letzter = r.wellen[2];
  assert.deepEqual(K.pruefePlan(r, input), []);
  assert.equal(letzter.ist, 0);
  assert.equal(letzter.fehlt.zeit, letzter.soll);
  assert.ok(letzter.besser.length && letzter.besser.every(b => b.um > input.windows[0][1]));
  assert.ok(r.warnings.some(w => w.art === "wellen"));
});

test("Fakewellen gelten nur in reinen Fakeplänen, mit AG-Zielen bleibt alles wie bisher", () => {
  const kurz = r => r.items.map(i => [i.v.id, i.t.id, i.kind, i.sendMs]);
  const an = K.plan(szenario({fakes_je_tag: true})), aus = K.plan(szenario({}));
  assert.deepEqual(kurz(an), kurz(aus));
  assert.equal(an.wellen, null);
  assert.ok(an.warnings.some(w => w.art === "wellen"));
});

test("Reine Fakepläne: in jeder Sitzung ist die Reihenfolge egal, nichts fällt in den Nachtbonus (Dennis 29.12.2026 13:25)", () => {
  // Ankunft bis direkt an den Nachtbonus: der Planer hält selbst Abstand (60 min)
  const nachts = {arrivals: [K.parseAnkunft("05.11.2026 18:30:00:000 bis 23:00:00:000"), K.parseAnkunft("06.11.2026 18:30:00:000 bis 21:00:00:000")].map(a => Object.assign(a, {oa: false, fake: true}))};
  [wellenSzenario({fakes_je_tag: true, min_send_gap_s: 15}), wellenSzenario({min_send_gap_s: 15}), wellenSzenario({fakes_je_tag: true, min_send_gap_s: 15}, {extra: nachts})].forEach((input, nr) => {
    const r = K.plan(input);
    assert.deepEqual(K.pruefePlan(r, input), []);
    assert.ok(r.fakeSitzungen.length > 0);
    assert.equal(r.fakeSitzungen.reduce((n, z) => n + z.n, 0), r.items.length);
    r.fakeSitzungen.forEach(z => {
      assert.ok(z.bis - z.von <= 3600000, "höchstens eine Stunde");
      const ihre = r.items.filter(i => i.att === z.att && i.sendMs >= z.von && i.sendMs <= z.bis);
      assert.equal(ihre.length, z.n);
      // jeder Fake zu Beginn, am Ende und irgendwann dazwischen abgeschickt: immer im Ankunftszeitraum
      ihre.forEach(i => [z.von, (z.von + z.bis) / 2, z.bis, z.sicherVon, z.sicherBis].forEach(s => {
        assert.ok(input.arrivals.some(a => s + i.travelMs >= a.from && s + i.travelMs <= a.to), "Ankunft im Zeitraum");
      }));
      ihre.forEach(i => [z.nachtVon, z.nachtBis].forEach(s => assert.ok(!K.istNacht(W, s + i.travelMs), "kein Nachtbonus")));
      if (nr === 2) ihre.forEach(i => assert.ok(z.bis + i.travelMs <= input.arrivals.find(a => K.fmtZeit(a.from).slice(0, 10) === tagVon(i.arrivalMs)).to - (tagVon(i.arrivalMs) === "05.11.2026" ? 3600000 : 0), "eine Stunde Abstand zum Nachtbonus"));
    });
    // echte Pause zwischen zwei Sitzungen eines Spielers
    [301, 302].forEach(a => { const l = r.fakeSitzungen.filter(z => z.att === a); for (let i = 1; i < l.length; i++) assert.ok(l[i].von - l[i - 1].bis >= 30 * 60000); });
  });
});

test("Reine Fakepläne: Zeit je Fake einstellbar, fast fester Ankunftszeitpunkt wie bisher mit Hinweis", () => {
  const input = wellenSzenario({fakes_je_tag: true, min_send_gap_s: 15, fake_takt_s: 5}), r = K.plan(input);
  assert.deepEqual(K.pruefePlan(r, input), []);
  const s = r.items.filter(i => i.att === 301).map(i => i.sendMs).sort((a, b) => a - b);
  assert.equal(Math.min(...s.slice(1).map((x, i) => x - s[i])), 5000);
  // Aufstocken legt neue Sitzungen nur mit Pause zu den vorhandenen
  const auf = wellenSzenario({fakes_je_tag: true, min_send_gap_s: 15, fakes_max_je_dorf: 10}); auf.attackers[0].fakeSoll = 400;
  const ra = K.plan(auf), l = ra.fakeSitzungen.filter(z => z.att === 301);
  assert.deepEqual(K.pruefePlan(ra, auf), []);
  assert.ok(ra.items.filter(i => i.att === 301).length >= 300);
  for (let i = 1; i < l.length; i++) assert.ok(l[i].von - l[i - 1].bis >= 30 * 60000);
  const eng = wellenSzenario({}, {tage: 1}); eng.arrivals[0].to = eng.arrivals[0].from + 5 * 60000;
  const e = K.plan(eng);
  assert.equal(e.fakeSitzungen, null);
  assert.ok(e.warnings.some(w => /kürzer als 20 Minuten/.test(w.text)));
});
