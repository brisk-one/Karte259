// AG-Planer (Dennis 18.12.2026 04:52): AGs einzeln, als 2er- oder 4er-Train, Begleitschutz, Export nach Abschickzeit. Nur Kunstdaten.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../site/angriff-core.js");
const So = require("../site/sortieren.js");
const A = require("../site/ag-core.js");

const W = K.makeWorld();
const T0 = Date.UTC(2026, 11, 20, 19, 0);                // 20:00 Berlin
const NOW = T0 - 2 * 86400000;
const SP = K.OVERVIEW_COLUMNS;
const zeile = (label, u) => label + "\t" + SP.filter(c => c !== "militia").map(c => u[c] || 0).join("\t");
const lage = ds => So.leseDorfTruppen(["Dorf (" + ds.length + ")"].concat(ds.flatMap(d => [
  d.name + " (" + d.x + "|" + d.y + ") K55\t" + zeile("eigene", d.eigene), zeile("im Dorf", d.eigene), zeile("auswärts", {}),
  zeile("unterwegs", {}), zeile("insgesamt", d.eigene)])).join("\n")).villages;
const OFF = n => ({axe: 6000, light: 2500, ram: 250, snob: n});
const V = lage([{name: "A", x: 500, y: 500, eigene: OFF(4)}, {name: "B", x: 501, y: 500, eigene: OFF(4)},
                {name: "C", x: 502, y: 500, eigene: OFF(2)}, {name: "D", x: 503, y: 500, eigene: OFF(2)}]);
const ZIELE = A.leseZiele("510|500\n511|500 20.12.2026 21:00:00:500", T0, NOW).ziele;

test("Ziele: Koordinaten, eigene Ankunft je Zeile mit ms", () => {
  assert.deepEqual(ZIELE.map(z => [z.t.x, z.ankunft - T0]), [[510, 0], [511, 3600500]]);
});
test("4er-Train: je Ziel ein Dorf mit 4 AGs, nacheinander ankommend, Begleitschutz Äxte", () => {
  const p = A.planen({ziele: ZIELE, villages: V, world: W, now: NOW, cfg: {modus: "zug4"}});
  p.ziele.forEach(z => { assert.equal(z.zuege.length, 1); assert.equal(z.ags, 4); assert.ok(z.erreicht); });
  const z = p.ziele[0].zuege[0];
  assert.equal(new Set(z.map(b => b.von.name)).size, 1);
  assert.deepEqual(z.map(b => b.arrivalMs - T0), [0, 50, 100, 150]);
  assert.equal(z[0].units.snob, 1); assert.equal(z[0].units.axe, 100);
});
test("2er-Train: zwei Dörfer je Ziel; einzeln: AGs eines Dorfs auf verschiedene Ziele", () => {
  const p2 = A.planen({ziele: ZIELE, villages: V, world: W, now: NOW, cfg: {modus: "zug2"}});
  p2.ziele.forEach(z => assert.equal(new Set(z.zuege.map(zg => zg[0].von.name)).size, 2));
  const p1 = A.planen({ziele: ZIELE, villages: V, world: W, now: NOW, cfg: {modus: "einzeln"}});
  p1.ziele.forEach(z => assert.equal(new Set(z.zuege.map(zg => zg[0].von.name)).size, 4));
  const e = A.exportDSU(p1.befehle, (x, y) => x * 1000 + y);
  const its = JSON.parse(e.text).items;
  assert.equal(e.n, 8); assert.ok(its.every(i => i.type === 11 && i.snob === 1));
  assert.ok(p1.befehle.every((b, i) => !i || p1.befehle[i - 1].sendMs <= b.sendMs), "nach Abschick");
});
test("Dorfseiten: Befehle lesen, alle als Off, abgewählte zählen nicht, AG nach der letzten Off", () => {
  const seite = "Koordinaten:\t596|506Koordinate direkt in den Filter übertragen\nSpieler:\tdeslow\nEigene Befehle (3)\tAnkunft\tAnkunft in\n" +
    "  Sasha Grey: 261 * Sasha Grey AGmbH\theute um 10:49:18:478\t5:47:20\n  Dark Troja \theute um 11:35:48:581\t6:33:50\n" +
    "  Dark Troja \tmorgen um 01:00:00:000\t1:00:00\nServerzeit: 05:01:58 18/12/2026 | x";
  const s = A.leseDorfseiten(seite);
  assert.equal(s.length, 1); assert.deepEqual(s[0].t, {x: 596, y: 506}); assert.equal(s[0].befehle.length, 3);
  const b = s[0].befehle;
  assert.equal(b[0].arrivalMs, Date.UTC(2026, 11, 18, 9, 49, 18, 478)); assert.equal(b[2].arrivalMs, Date.UTC(2026, 11, 19, 0));
  let z = A.zieleMitOffs([], s, [], {});
  assert.equal(z[0].ankunft, b[2].arrivalMs + 100);
  z = A.zieleMitOffs([], s, [A.befehlKey(s[0].t, b[2])], {});
  assert.equal(z[0].ankunft, b[1].arrivalMs + 100);
});
test("Befehlsübersicht: Ziele aus laufenden Angriffen, doppelt mit Dorfseite zählt einmal", () => {
  const t = Date.UTC(2026, 11, 18, 10);
  const bef = [{von: {x: 592, y: 510, name: "Dark Troja"}, nach: {x: 596, y: 506}, arrivalMs: t},
               {von: {x: 592, y: 510}, nach: {x: 596, y: 506}, arrivalMs: t + 5000}, {von: {x: 1, y: 1}, nach: {x: 600, y: 600}, arrivalMs: t}];
  const s = A.seitenAusBefehle(bef);
  assert.deepEqual(s.map(x => [x.t.x, x.befehle.length]), [[596, 2], [600, 1]]);
  const z = A.seitenZusammen(s, [{t: {x: 596, y: 506}, befehle: [{von: "x", arrivalMs: t + 5000}, {von: "y", arrivalMs: t + 9000}]}]);
  assert.equal(z[0].befehle.length, 3);
  assert.equal(A.zieleMitOffs([], z, [], {})[0].ankunft, t + 9100);
});
test("Verteilung: Ziel mit mehr Offs zuerst, nur ganz belegen", () => {
  const z = [{t: {x: 510, y: 500}, ankunft: T0, ausOffs: 1}, {t: {x: 511, y: 500}, ankunft: T0, ausOffs: 5}];
  const v = lage([{name: "A", x: 500, y: 500, eigene: OFF(4)}, {name: "B", x: 501, y: 500, eigene: OFF(2)}]);
  const p = A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "zug2"}});
  assert.deepEqual(p.ziele.map(x => x.ags), [0, 4]);
  assert.ok(p.ziele[0].zuWenig, "Ziel mit 1 Off bekommt keinen halben Train");
});
test("Begleitschutz: nur Äxte oder LKav, nie Speer", () => {
  const v = lage([{name: "A", x: 500, y: 500, eigene: {spear: 5000, sword: 500, axe: 150, light: 30, heavy: 10, snob: 4}}]);
  const p = A.planen({ziele: [ZIELE[0]], villages: v, world: W, now: NOW, cfg: {modus: "zug4"}});
  const u = p.ziele[0].zuege[0].map(b => [b.units.axe, b.units.light, b.units.heavy, b.units.spear + b.units.sword, b.knapp]);
  assert.deepEqual(u, [[100, 0, 0, 0, false], [50, 25, 0, 0, false], [0, 5, 10, 0, true], [0, 0, 0, 0, true]]);
});
test("Off gleichmäßig auf die AGs, Deff-Dorf nur SKav", () => {
  const v = lage([{name: "O", x: 500, y: 500, eigene: {axe: 6001, light: 2500, ram: 250, spear: 50, snob: 4}},
                  {name: "D", x: 501, y: 500, eigene: {spear: 8000, sword: 8000, heavy: 400, snob: 4}}]);
  const z = [{t: {x: 510, y: 500}, ankunft: T0, ausOffs: 2}, {t: {x: 511, y: 500}, ankunft: T0, ausOffs: 1}];
  const p = A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "zug4", offSplit: true}});
  const von = n => p.befehle.filter(b => b.von.name === n);
  assert.deepEqual(von("O").map(b => [b.units.axe, b.units.light, b.units.ram, b.units.spear]).sort(), [[1500, 625, 62, 0], [1500, 625, 62, 0], [1500, 625, 63, 0], [1501, 625, 63, 0]].sort());
  assert.ok(von("D").every(b => b.units.heavy === 100 && b.units.spear === 0 && b.units.sword === 0 && !b.knapp));
});
test("AG-Spam: übrige AGs auf belegte Ziele, über 4 hinaus bis spamMax", () => {
  const v = lage([1, 2, 3, 4, 5, 6].map(i => ({name: "V" + i, x: 500 + i, y: 500, eigene: {axe: 1000, snob: 1}})));
  const p = A.planen({ziele: [ZIELE[0]], villages: v, world: W, now: NOW, cfg: {modus: "einzeln", spam: true, spamMax: 5}});
  assert.equal(p.ziele[0].ags, 5); assert.equal(p.ziele[0].spam, 1);
  assert.ok(p.ziele[0].zuege.flat().every((b, i, a) => !i || a[i - 1].arrivalMs < b.arrivalMs));
});
test("Laufende AGs zählen mit, neu nur der Rest hinter dem letzten Befehl", () => {
  const t = {x: 510, y: 500};
  const s = A.seitenAusBefehle([{von: {x: 1, y: 1}, nach: t, arrivalMs: T0, units: {axe: 6000}},
                                {von: {x: 2, y: 2}, nach: t, arrivalMs: T0 + 1000, units: {axe: 100, snob: 1}},
                                {von: {x: 2, y: 2}, nach: t, arrivalMs: T0 + 1050, units: {axe: 100, snob: 1}}]);
  const z = A.zieleMitOffs([], s, [], {});
  assert.equal(z[0].ankunft, T0 + 1150); assert.equal(z[0].laufendeAGs, 2); assert.equal(z[0].ausOffs, 1);
  const p = A.planen({ziele: z, villages: V, world: W, now: NOW, cfg: {modus: "einzeln"}});
  assert.equal(p.ziele[0].ags, 2); assert.ok(p.ziele[0].erreicht);
});
