// AG-Lieferungen (Dennis 18.12.2026 16:12): Produktionsübersicht lesen, Lieferungen in markierte Dörfer planen. Nur Kunstdaten.
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../site/liefer-core.js");

const zeile = (n, x, y, p, h, l, e, s, fr, ge) =>
  n + " (" + x + "|" + y + ") K55\t" + p + "\t" + [h, l, e].map(v => v.toLocaleString("de-DE")).join(" ") + "\t" +
  s.toLocaleString("de-DE") + "\t" + fr + "/" + ge + "\t20000/24000";
const TEXT = ["Dorf\tPunkte\tRohstoffe\tSpeicher\tHändler\tBauernhof",
  zeile("[001] Ziel", 500, 500, 10000, 10000, 10000, 10000, 400000, 200, 235),
  zeile("[002] Nah", 502, 500, 10000, 300000, 300000, 300000, 400000, 100, 235),
  zeile("[003] Mittel", 505, 500, 10000, 200000, 250000, 250000, 400000, 235, 235),
  zeile("[004] Weit weg", 600, 600, 10000, 400000, 400000, 400000, 400000, 235, 235)].join("\n");
const D = L.leseProduktion(TEXT).doerfer;
const NOW = Date.UTC(2026, 11, 18, 15, 0);

test("Produktionsübersicht: Name, Lager, Speicher, Händler", () => {
  assert.equal(D.length, 4);
  assert.deepEqual(D[1], {name: "[002] Nah", x: 502, y: 500, wood: 300000, stone: 300000, iron: 300000, storage: 400000, frei: 100, gesamt: 235});
});
test("Laufzeit mit Händlerbonus: 34,48 Felder = 1:26:12 (bestätigt 28.10.2026)", () => {
  assert.equal(Math.round(L.laufMin({x: 0, y: 0}, {x: 34.48, y: 0}) * 60), 86 * 60 + 12);
});
test("3 AGs: nächstes Dorf zuerst, Händlertragkraft 1.500, Rest bleibt im Lieferdorf, ferne Dörfer nicht", () => {
  const p = L.planen({doerfer: D, ziele: {"500|500": {modus: "ags", ags: 3}}, now: NOW, standMs: NOW});
  const ls = p.lieferungen;
  assert.equal(ls[0].von.name, "[002] Nah");
  assert.ok(ls.every(l => l.von.name !== "[004] Weit weg"), "über der Höchstlaufzeit");
  ls.forEach(l => assert.ok(l.haendler * 1500 >= l.summe));
  // Nah hat 100 Händler = 150.000 Tragkraft, Bedarf 110k/140k/140k: anteilig gekürzt
  assert.ok(ls[0].summe <= 150000 && ls[0].haendler <= 100);
  const z = p.ziele[0];
  assert.equal(z.agsDanach, 3);
  assert.deepEqual(z.fehlt, {wood: 0, stone: 0, iron: 0});
  // Lieferdorf behält 20 % des Speichers
  const q = p.quellen.find(q => q.d.name === "[003] Mittel");
  assert.ok(q.frei.wood >= 0 && q.d.wood - (q.start.frei.wood - q.frei.wood) >= 80000);
});
test("Nie über den Speicher: Bedarf größer als Speicher wird gedeckelt und als Runden gemeldet", () => {
  const p = L.planen({doerfer: D, ziele: {"500|500": {modus: "ags", ags: 10}}, cfg: {maxMin: 1000}, now: NOW, standMs: NOW});
  const z = p.ziele[0], grenze = 400000 * 0.95;
  L.RES.forEach(r => assert.ok(D[0][r] + z.geliefert[r] <= grenze + 40000, r));
  assert.ok(z.bed.runden >= 2);
  assert.ok(z.fehlt.stone > 0);
});
test("Speicher voll: füllt bis Speicher minus Puffer", () => {
  const D2 = L.leseProduktion(TEXT.replace("10.000 10.000 10.000", "300.000 300.000 300.000")).doerfer;
  const p = L.planen({doerfer: D2, ziele: {"500|500": {modus: "voll"}}, cfg: {maxMin: 1000, pufferPct: 10}, now: NOW, standMs: NOW});
  const z = p.ziele[0];
  // nur ganze Ladungen, die passen: Nah bringt 3 × 50.000, Mittel und Weit würden überlaufen
  L.RES.forEach(r => { assert.ok(D2[0][r] + z.geliefert[r] <= 360000 + 40000); assert.equal(z.geliefert[r], 50000); });
});
test("Abgehakte Lieferung zählt mit: im Ziel dazu, im Lieferdorf ab (wenn nach dem Stand abgeschickt)", () => {
  const p1 = L.planen({doerfer: D, ziele: {"500|500": {modus: "ags", ags: 1}}, now: NOW, standMs: NOW});
  const l = p1.lieferungen[0];
  const laufend = [{von: "502|500", nach: "500|500", wood: l.wood, stone: l.stone, iron: l.iron, haendler: l.haendler, sendMs: NOW + 1000, arrMs: NOW + 3600000}];
  const p2 = L.planen({doerfer: D, ziele: {"500|500": {modus: "ags", ags: 1}}, laufend, now: NOW + 2000, standMs: NOW});
  const gel = p2.ziele[0].geliefert;
  assert.equal(gel.wood + gel.stone + gel.iron, p1.lieferungen.slice(1).reduce((s, x) => s + x.summe, 0));
  const q = p2.quellen.find(q => q.d.name === "[002] Nah");
  assert.equal(q.start.frei.wood, 300000 - 80000 - l.wood);
  // angekommen vor dem Stand: steckt schon in der Übersicht, zählt nicht doppelt
  const p3 = L.planen({doerfer: D, ziele: {"500|500": {modus: "ags", ags: 1}}, laufend: [Object.assign({}, laufend[0], {arrMs: NOW - 1})], now: NOW, standMs: NOW});
  assert.deepEqual(p3.ziele[0].unterwegs, {wood: 0, stone: 0, iron: 0});
});
test("Mindestmenge: kleine Restlieferungen entfallen", () => {
  const T = TEXT.replace("10.000 10.000 10.000", "39.500 49.500 49.500");
  const p = L.planen({doerfer: L.leseProduktion(T).doerfer, ziele: {"500|500": {modus: "ags", ags: 1}}, now: NOW, standMs: NOW});
  assert.equal(p.lieferungen.length, 0);
});
test("Anfordern: jedes Lieferdorf nur einmal, volle Händlerladung im Verhältnis zum Lager", () => {
  const T = TEXT + "\n" + zeile("[005] Ziel 2", 500, 503, 10000, 10000, 10000, 10000, 400000, 200, 235);
  const p = L.planen({doerfer: L.leseProduktion(T).doerfer, ziele: {"500|500": {modus: "voll"}, "500|503": {modus: "voll"}}, now: NOW, standMs: NOW});
  const von = p.lieferungen.map(l => l.von.name);
  assert.equal(new Set(von).size, von.length);
  p.lieferungen.forEach(l => {
    const lager = l.von.wood + l.von.stone + l.von.iron, kap = l.von.frei * 1500;
    assert.ok(Math.abs(l.summe - Math.min(lager, kap)) <= 3);
    assert.ok(Math.abs(l.wood / l.summe - l.von.wood / lager) < 0.001);
  });
});
test("Nicht gebrauchte Rohstoffe abgewählt: Ladung nur aus den gebrauchten", () => {
  const T = TEXT.replace("10.000 10.000 10.000", "10.000 390.000 10.000");
  const p = L.planen({doerfer: L.leseProduktion(T).doerfer, ziele: {"500|500": {modus: "ags", ags: 2}}, now: NOW, standMs: NOW});
  assert.deepEqual(p.ziele[0].res, ["wood", "iron"]);
  assert.ok(p.lieferungen.length > 0);
  p.lieferungen.forEach(l => assert.equal(l.stone, 0));
});
