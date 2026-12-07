// Tests des DS Ultimate Boosteranpassers (Dennis 07.12.2026 21:33): Freundschaft oder Banner der Bedrängnis auf die
// Unterstützungen eines DS-Ultimate-Plans, Rechnung wie DS-Ultimate (Laufzeit ÷ (1 + Boost), Ankunft fest).
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../site/angriff-core.js");
const B = require("../site/booster-core.js");

const W = K.makeWorld();                     // Welt-259-Standard: Speer 18, Schwert 22, Ramme 30 Minuten je Feld
const H = 3600000, MIN = 60000;
const T0 = Date.UTC(2026, 11, 8, 18, 0, 0, 500);          // Ankunft 08.12.2026 19:00:00:500 Berlin
// Dörfer: 1 und 2 eigene Herkunft, 10 und 11 Ziele, 20 großes Belagerungsdorf
const DOERFER = {1: {x: 500, y: 500, b: 0}, 2: {x: 520, y: 500, b: 0}, 10: {x: 503, y: 504, b: 0}, 11: {x: 510, y: 500, b: 0},
                 20: {x: 600, y: 600, b: 12}};
const lage = id => DOERFER[id] || null;
const item = (source, destination, type, slowest_unit, arrivalMs, extra) => Object.assign({source, destination, slowest_unit,
  arrival_time: Math.floor(arrivalMs / 1000), ms: arrivalMs % 1000, type, support_boost: 0, tribe_skill: 0,
  spear: 100, sword: 100, axe: 0, archer: 0, spy: 0, light: 0, marcher: 0, heavy: 0, ram: 0, catapult: 0, knight: 0, snob: 0}, extra || {});
const planText = (items, kopf) => JSON.stringify(Object.assign({title: "Deff", uvMode: 0, world: "de259", twWorld: "de259"}, kopf || {}, {items}));
const SPEER = K.UNITS.indexOf("spear"), SCHWERT = K.UNITS.indexOf("sword"), RAMME = K.UNITS.indexOf("ram");

test("Effekt: aus, Freundschaft, Banner, nicht stapelbar, ungültige Stufe", () => {
  assert.equal(B.effekt({}), null);
  assert.equal(B.effekt({freundschaft: 0, banner: "0"}), null);
  assert.deepEqual(B.effekt({freundschaft: 15}), {art: "freundschaft", feld: "tribe_skill", prozent: 15, wert: 0.15});
  assert.deepEqual(B.effekt({banner: "30"}), {art: "banner", feld: "support_boost", prozent: 30, wert: 0.3});
  assert.match(B.effekt({freundschaft: 5, banner: 10}).fehler, /nicht stapelbar/);
  assert.match(B.effekt({banner: 25}).fehler, /25 %/);
  assert.match(B.effekt({freundschaft: 21}).fehler, /21 %/);
  assert.deepEqual(B.FREUNDSCHAFT, Array.from({length: 20}, (_, i) => i + 1));
  assert.deepEqual(B.BANNER, [10, 20, 30]);
});

test("Laufzeit wie DS-Ultimate: round(Minuten je Feld × 60 × Entfernung ÷ (1 + Boost))", () => {
  assert.equal(B.laufzeitS(W, "spear", 5, 0), 5400);
  assert.equal(B.laufzeitS(W, "spear", 5, 0.15), Math.round(5400 / 1.15));     // 4696
  assert.equal(B.laufzeitS(W, "spear", 5, 0.15), 4696);
  // Beobachtung im Spiel (Forum tribalwars.net): Ramme 2 Felder 60 min, mit 20 % 50 min, also geteilt, nicht 48 min
  assert.equal(B.laufzeitS(W, "ram", 2, 0.2), 3000);
  assert.equal(B.entfernung({x: 500, y: 500}, {x: 503, y: 504, b: 0}, "spear"), 5);
  // großes Belagerungsdorf: immer 15 Felder, Späher 3 (DS-Ultimate calcDistance)
  assert.equal(B.entfernung({x: 1, y: 1}, {x: 600, y: 600, b: 12}, "sword"), 15);
  assert.equal(B.entfernung({x: 1, y: 1}, {x: 600, y: 600, b: 21}, "spy"), 3);
});

test("Nur der JSON-Export wird gelesen, Kopf bleibt erhalten", () => {
  assert.deepEqual(B.planLesen("").items, []);
  const wb = B.planLesen("1&10&spear&1765213200500&0&false&false&spear=MTAw");
  assert.equal(wb.items.length, 0);
  assert.match(wb.fehler[0], /JSON-Export/);
  const p = B.planLesen(planText([item(1, 10, 0, SPEER, T0)], {uvMode: 1, title: "Mein Plan"}));
  assert.equal(p.items.length, 1);
  assert.deepEqual(p.kopf, {title: "Mein Plan", uvMode: 1, world: "de259", twWorld: "de259"});
  assert.match(B.planLesen("{kaputt").fehler[0], /JSON/);
});

test("Freundschaft 15 %: Unterstützungen laufen schneller, Ankunft bleibt, Abschick rückt nach hinten; Angriffe bleiben", () => {
  const p = B.planLesen(planText([item(1, 10, 0, SPEER, T0), item(2, 11, 46, SCHWERT, T0), item(1, 11, 8, RAMME, T0 + MIN)]));
  const r = B.anpassen({items: p.items, world: W, lage, wahl: {freundschaft: 15}, ab: T0 - 10 * H, now: T0 - 10 * H});
  const [deff, fake, angriff] = r.zeilen;
  assert.equal(deff.status, "schneller");
  assert.equal(deff.alt.lauf, 5400);
  assert.equal(deff.neu.lauf, 4696);
  assert.equal(deff.neu.send, T0 - 4696000);
  assert.equal(deff.neu.send - deff.alt.send, 704000);
  assert.deepEqual([deff.neu.tribe_skill, deff.neu.support_boost], [0.15, 0]);
  assert.equal(fake.status, "schneller");                              // Fake-Unterstützung zählt mit
  assert.equal(fake.neu.lauf, Math.round(22 * 60 * 10 / 1.15));        // 10 Felder Schwert
  assert.equal(angriff.status, "andere");
  assert.equal(angriff.unterst, false);
  assert.deepEqual(angriff.neu, angriff.alt);
  assert.equal(r.zahl.unterst, 2);
  assert.equal(r.zahl.schneller, 2);
  assert.equal(r.zahl.andere, 1);
  assert.equal(r.zahl.spaeterMaxMs, (13200 - Math.round(13200 / 1.15)) * 1000);
});

test("Wirkzeitraum: vor der Aktivierung, nach Ablauf und Konflikt bleiben ohne Boost", () => {
  const p = B.planLesen(planText([item(1, 10, 0, SPEER, T0)]));          // ohne Boost ab T0 − 5400 s, mit 20 % ab T0 − 4500 s
  const ohne = T0 - 5400000, mit = T0 - 4500000;
  const lauf = ab => B.anpassen({items: p.items, world: W, lage, wahl: {banner: 20}, ab, now: ab}).zeilen[0];
  assert.equal(lauf(mit).status, "schneller");                          // Grenze: genau bei der Aktivierung
  const vor = lauf(mit + 1);
  assert.equal(vor.status, "vorAktivierung");
  assert.equal(vor.neu.send, ohne);
  assert.deepEqual([vor.neu.tribe_skill, vor.neu.support_boost], [0, 0]);
  assert.equal(lauf(mit - B.DAUER_MS).status, "schneller");             // Grenze: genau bei Ablauf
  assert.equal(lauf(ohne - B.DAUER_MS - 1).status, "nachAblauf");       // beide Zeiten nach Ablauf
  const k = lauf(mit - B.DAUER_MS - 1);                                 // mit Boost nach Ablauf, ohne Boost noch drin
  assert.equal(k.status, "konflikt");
  assert.equal(k.neu.send, ohne);
});

test("Zieldörfer: nicht gewählte Ziele bekommen keinen Boost; ohne Effekt fällt ein alter Boost weg", () => {
  const p = B.planLesen(planText([item(1, 10, 0, SPEER, T0), item(1, 11, 0, SPEER, T0), item(2, 11, 1, SPEER, T0, {tribe_skill: 0.05})]));
  assert.deepEqual(B.zielDoerfer(p.items), [{id: 11, anzahl: 2}, {id: 10, anzahl: 1}]);
  const r = B.anpassen({items: p.items, world: W, lage, wahl: {freundschaft: 10}, ab: T0 - 10 * H, aus: new Set([11]), now: T0 - 10 * H});
  assert.deepEqual(r.zeilen.map(z => z.status), ["schneller", "nichtGewaehlt", "nichtGewaehlt"]);
  assert.equal(r.zeilen[2].alt.tribe_skill, 0.05);
  assert.equal(r.zeilen[2].neu.tribe_skill, 0);
  assert.equal(r.zeilen[2].geaendert, true);
  const o = B.anpassen({items: p.items, world: W, lage, wahl: {}, ab: T0 - 10 * H, now: T0 - 10 * H});
  assert.deepEqual(o.zeilen.map(z => z.status), ["ohneEffekt", "ohneEffekt", "ohneEffekt"]);
  assert.equal(o.zahl.geaendert, 1);
  const g = B.anpassen({items: p.items, world: W, lage, wahl: {freundschaft: 5}, ab: T0 - 10 * H, now: T0 - 10 * H});
  assert.equal(g.zeilen[2].status, "gleich");
  assert.equal(g.zeilen[2].geaendert, false);
});

test("Dorf nicht in den Weltdaten: Boost gesetzt, Zeiten nicht geprüft; großes Belagerungsdorf mit 15 Feldern", () => {
  const p = B.planLesen(planText([item(1, 99, 0, SPEER, T0), item(1, 20, 0, SPEER, T0)]));
  const r = B.anpassen({items: p.items, world: W, lage, wahl: {banner: 10}, ab: T0 - 10 * H, now: T0 - 10 * H});
  assert.equal(r.zeilen[0].status, "ohneLage");
  assert.equal(r.zeilen[0].neu.support_boost, 0.1);
  assert.equal(r.zeilen[0].neu.send, null);
  assert.equal(r.zeilen[1].neu.lauf, Math.round(18 * 60 * 15 / 1.1));
});

test("Export: Kopf und alle Felder bleiben, nur die Boost-Felder der Unterstützungen ändern sich, sortiert nach neuer Abschickzeit", () => {
  const items = [item(2, 10, 0, SCHWERT, T0, {send: 0, note: "x"}), item(1, 10, 0, SPEER, T0), item(1, 11, 8, RAMME, T0 + 2 * H)];
  const text = planText(items, {uvMode: 1, title: "Deff Nord"});
  const p = B.planLesen(text);
  const r = B.anpassen({items: p.items, world: W, lage, wahl: {freundschaft: 20}, ab: T0 - 20 * H, now: T0 - 20 * H});
  const ex = B.exportDSU(r, p.kopf), d = JSON.parse(ex.text);
  assert.equal(ex.n, 3);
  assert.deepEqual([d.title, d.uvMode, d.world, d.twWorld], ["Deff Nord", 1, "de259", "de259"]);
  // Abschick neu: Schwert rund 17,5 Felder T0 − 19210 s, Ramme 10 Felder T0 + 2 h − 18000 s, Speer 5 Felder T0 − 4500 s
  assert.deepEqual(d.items.map(i => [i.source, i.type]), [[2, 0], [1, 8], [1, 0]]);
  assert.deepEqual(d.items[0], Object.assign({}, items[0], {tribe_skill: 0.2, support_boost: 0}));
  assert.deepEqual(d.items[1], items[2]);                               // Angriff unverändert
  assert.equal(d.items[2].arrival_time, items[1].arrival_time);
  assert.equal(d.items[2].ms, 500);
  // wieder einlesbar, DS-Ultimate-Format bleibt (Zahlen, keine Texte)
  const zurueck = B.planLesen(ex.text);
  assert.equal(zurueck.items.length, 3);
  assert.equal(zurueck.fehler.length, 0);
  const nochmal = B.anpassen({items: zurueck.items, world: W, lage, wahl: {freundschaft: 20}, ab: T0 - 20 * H, now: T0 - 20 * H});
  assert.deepEqual(nochmal.zeilen.filter(z => z.unterst).map(z => z.status), ["gleich", "gleich"]);
  // Plan als reine Liste: Kopf mit Standardwerten
  const liste = B.exportDSU(B.anpassen({items: B.planLesen(JSON.stringify(items)).items, world: W, lage, wahl: {}, now: T0}), {});
  assert.deepEqual(Object.keys(JSON.parse(liste.text)), ["title", "uvMode", "world", "twWorld", "items"]);
});

test("Dauer h:mm:ss", () => {
  assert.equal(B.fmtDauer(704000), "0:11:44");
  assert.equal(B.fmtDauer(26 * H + 61000), "26:01:01");
});
