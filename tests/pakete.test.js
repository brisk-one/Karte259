// Deffpakete (Dennis 20.12.2026 18:43): Unterstützungs-Übersicht lesen, Pakete je Zieldorf zählen. Nur Kunstdaten.
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../site/pakete-core.js");

const z = (name, xy, rest) => name + " (" + xy + ") K55" + rest;
const N = n => "\t" + n.join("\t");
const TEXT = [
  "Gesamtliste der unterstützten Dörfer",
  z("Ziel A", "510|500", " (Fremd [ABC])") + N([378, 600, 0, 510, 6, 0, 0, 0, 0, 0, 0, 0]),
  " alle auswählen",
  "Dorf (2)\tEntfernung\t\t\t\t\t\t\t\t\t\t\t\t\tAktion",
  z("[001] Eins", "500|500", " \tim Dorf") + N([0, 2, 3000, 0, 35, 0, 0, 0, 0, 0, 0, 0]) + "\tTruppen",
  " " + z("Ziel A", "510|500", " (Fremd [ABC])") + N([10, 252, 400, 0, 340, 4, 0, 0, 0, 0, 0, 0, 0]),
  " " + z("[002] Zwei", "501|500", "") + N([1, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0]),
  z("[002] Zwei", "501|500", " \tim Dorf") + N([5, 5, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]) + "\tTruppen",
  " " + z("Ziel A", "510|500", " (Fremd [ABC])") + N([11, 88, 139, 0, 117, 2, 0, 0, 0, 0, 0, 0, 0]),
  " " + z("Ziel B", "520|500", " (---)") + N([20, 126, 200, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0]),
  " alle auswählen\tLeere Einträge ausblenden"].join("\n");

test("Pakete je Ziel: volle, angeschlagene und unvollständige Pakete, reine Späher zählen nicht", () => {
  const r = P.lesen(TEXT);
  assert.equal(r.quellen.length, 2); assert.equal(r.fehler.length, 0);
  const a = r.ziele.find(x => x.t.x === 510), b = r.ziele.find(x => x.t.x === 520), eigen = r.ziele.find(x => x.t.x === 501);
  assert.equal(a.pakete, 3); assert.equal(a.besitzer, "Fremd [ABC]"); assert.equal(a.von.length, 2); assert.equal(a.truppen.spear, 340);
  assert.equal(b.pakete, 1); assert.ok(!b.eigen);
  assert.ok(eigen.eigen); assert.equal(eigen.pakete, 0);
  assert.equal(P.liste(r.ziele.filter(x => !x.eigen)), "510|500\t3\tZiel A\tFremd [ABC]\n520|500\t1\tZiel B\t---");
});
test("Gesamtliste oben zählt nicht doppelt, Paketgröße 126/200/170/2", () => {
  assert.deepEqual(P.PAKET, {spear: 126, sword: 200, archer: 170, spy: 2});
  assert.equal(P.lesen(TEXT).ziele.reduce((s, x) => s + x.von.length, 0), 4);
});
test("Bereichsfilter: nur Unterstützungen aus Herkunftsdörfern im Bereich, eigene Dörfer bleiben erkannt", () => {
  const r = P.lesen(TEXT, {xMin: "", xMax: "500", yMin: "", yMax: ""});
  assert.deepEqual(r.quellen.map(q => q.drin), [true, false]);
  const a = r.ziele.find(x => x.t.x === 510), eigen = r.ziele.find(x => x.t.x === 501);
  assert.equal(a.pakete, 2); assert.equal(a.von.length, 1); assert.ok(!r.ziele.some(x => x.t.x === 520));
  assert.ok(eigen.eigen);
  assert.equal(P.lesen(TEXT, {}).ziele.find(x => x.t.x === 510).pakete, 3);
});
