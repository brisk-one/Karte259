// AG-Planer (Dennis 18.12.2026 04:52): AGs einzeln, als 2er- oder 4er-Train, Begleitschutz, Export nach Abschickzeit. Nur Kunstdaten.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../site/angriff-core.js");
const So = require("../site/sortieren.js");
const A = require("../site/ag-core.js");
const B = require("../site/ag-kampf.js");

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
  assert.deepEqual(z.map(b => b.arrivalMs - T0), [0, 200, 400, 600], "im Train 200 ms, vom Spiel vorgegeben");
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
test("Begleitschutz: Äxte, LKav, SKav, sonst Schwert, Bogen, Katapult, nie Speer", () => {
  const v = lage([{name: "A", x: 500, y: 500, eigene: {spear: 5000, axe: 150, light: 30, heavy: 10, snob: 4}}]);
  const p = A.planen({ziele: [ZIELE[0]], villages: v, world: W, now: NOW, cfg: {modus: "zug4"}});
  const u = p.ziele[0].zuege[0].map(b => [b.units.axe, b.units.light, b.units.heavy, b.units.spear + b.units.sword, b.knapp]);
  // 150 Äxte, 30 LKav, 10 SKav (zusammen 230 Äxte wert) reichen nicht für 4 mal 100: alle bekommen gleich viel, keins ist knapp
  assert.ok(u.every(([a, l, h, deff, knapp]) => a + 2 * l + 2 * h >= 56 && a + 2 * l + 2 * h <= 58 && !deff && !knapp), JSON.stringify(u));
  const eng = A.planen({ziele: [ZIELE[0]], villages: lage([{name: "A", x: 500, y: 500, eigene: {spear: 5000, axe: 40, snob: 4}}]), world: W, now: NOW, cfg: {modus: "zug4"}}).befehle;
  assert.deepEqual(eng.map(b => [b.units.axe, b.units.spear, b.knapp]), [[10, 0, true], [10, 0, true], [10, 0, true], [10, 0, true]], "unter begleitMin: markiert");
  // Ersatz in Deff-Dörfern (Dennis 30.12.2026 17:56), mit und ohne „Off mit den AGs schicken“: 40 Äxte = 48 Schwert = 80 Bogen = 16 Katapulte
  const schutz = (eigene, cfg) => A.planen({ziele: [ZIELE[0]], villages: lage([{name: "A", x: 500, y: 500, eigene: Object.assign({snob: 4}, eigene)}]), world: W, now: NOW, cfg: Object.assign({modus: "zug4", begleitAxt: 40}, cfg)}).befehle
    .map(b => K.UNITS.filter(u => u !== "snob" && b.units[u]).map(u => b.units[u] + u).join(" ") + (b.knapp ? " knapp" : ""));
  for (const offSplit of [false, true]) {
    assert.deepEqual(schutz({spear: 8000, sword: 8000}, {offSplit}), Array(4).fill("48sword")); assert.deepEqual(schutz({spear: 8000, archer: 900}, {offSplit}), Array(4).fill("80archer"));
    assert.deepEqual(schutz({spear: 8000, catapult: 64}, {offSplit}), Array(4).fill("16catapult")); assert.deepEqual(schutz({spear: 8000}, {offSplit}), Array(4).fill(" knapp"));
    assert.deepEqual(schutz({axe: 160, sword: 8000}, {offSplit}), Array(4).fill("40axe"), "Äxte gehen vor");
  }
  ["sword", "archer", "catapult"].forEach((u, i) => assert.equal(B.kampf({[u]: [24, 40, 8][i], snob: 1}, {}, {wall: 0, moral: 0.3, glueck: -0.25}).off.snob, 1, u));
  // Minimum gegen die Kampfrechnung: leeres Dorf ohne Wall, 30 % Moral, 25 % Pech
  assert.equal(B.kampf({axe: A.STANDARD.begleitMin, snob: 1}, {}, {wall: 0, moral: 0.3, glueck: -0.25}).off.snob, 1);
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

/* ---------- 30.12.2026 13:46: mehrere Spieler, AG-Zahl von Hand, Clean-Prognose, Versatz ---------- */
// Referenz: Ergebnisse des NewSimulator aus DS Workbench [Off, Deff, Wall, Moral, Glück, Nacht, Rest Off, Rest Deff, Wall danach]
const REF = [
  [{spy: 100}, {spy: 50, spear: 500}, 10, 1.0, 0.0, false, {spy: 87}, {spear: 500, spy: 50}, 10],
  [{spy: 100, axe: 3000}, {spy: 300, spear: 500}, 5, 1.0, 0.0, false, {axe: 2928}, {}, 5],
  [{axe: 3688, light: 2483, marcher: 217, spy: 300, archer: 281}, {spear: 2578, sword: 1855, spy: 473, knight: 1}, 19, 0.47, 0.193, false, {axe: 56, archer: 9, spy: 89, marcher: 7}, {}, 19],
  [{axe: 1828, light: 2125, marcher: 219, spy: 117, heavy: 56}, {spear: 4878}, 4, 0.63, 0.086, true, {spy: 117}, {spear: 1818}, 4],
  [{axe: 5632, light: 1699, spy: 113, heavy: 330}, {spear: 4899, sword: 5055, archer: 5368, spy: 113, marcher: 482}, 3, 0.73, -0.062, false, {spy: 73}, {spear: 2945, sword: 3039, archer: 3227, spy: 68, marcher: 290}, 3],
  [{axe: 3820, light: 1194, spy: 258, spear: 496}, {spear: 2295, sword: 7879, archer: 2913, heavy: 5, knight: 1}, 20, 0.89, -0.083, true, {spy: 258}, {spear: 2166, sword: 7436, archer: 2749, heavy: 5, knight: 1}, 20],
  [{axe: 1636, light: 1102}, {sword: 761, heavy: 670, spy: 11, light: 933}, 8, 0.9, 0.194, true, {}, {sword: 310, spy: 4, light: 380, heavy: 273}, 8],
  [{axe: 2403, light: 73, marcher: 629, spy: 61, heavy: 587}, {spear: 850, archer: 84, spy: 40, light: 107}, 13, 0.53, -0.073, true, {axe: 1536, spy: 49, marcher: 395}, {}, 13]];
test("Kampfrechnung wie DS Workbench", () => {
  REF.forEach(([off, def, wall, moral, glueck, nacht, rOff, rDef, rWall]) => {
    const r = B.kampf(off, def, {wall, moral, glueck, nacht}), kurz = u => Object.fromEntries(Object.entries(u).filter(([, n]) => n > 0));
    assert.deepEqual([kurz(r.off), kurz(r.def), r.wall], [rOff, rDef, rWall]);
  });
});
const VOLL = A.VOLLE_OFF, DEFF = {spear: 8000, sword: 8000}, TAG = Date.UTC(2026, 11, 20, 12);
const off = (n, moral, def, wall) => B.folge(Array(n).fill({units: VOLL, moral}), def, {wall: wall == null ? 20 : wall});
test("Folge von Offs: volle Deff mit einer Off nicht clean, mit zweien schon; niedrige Moral braucht mehr; Wall sinkt", () => {
  const e = off(1, 1, DEFF), z = off(2, 1, DEFF);
  assert.ok(!e.clean && e.restBH > 0 && e.restBH < 8000); assert.ok(z.clean); assert.equal(z.nachOff, 2);
  assert.ok(!off(2, 0.5, DEFF).clean); assert.ok(off(4, 0.5, DEFF).clean);
  assert.ok(off(1, 1, VOLL).clean, "Off im Dorf");
  assert.ok(z.schritte[0].wall < 20 && z.schritte[0].nachBH === z.schritte[1].vorBH);
  const nacht = B.folge([{units: VOLL, moral: 1, nacht: true}], DEFF, {wall: 20});
  assert.ok(nacht.restBH > e.restBH, "Nachtbonus");
});
const T1 = {x: 510, y: 500}, T2 = {x: 512, y: 500}, T3 = {x: 514, y: 500};
const WER = {"500|500": {name: "Ich", points: 1000000, days: 0}, "510|500": {name: "Klein", points: 60000, days: 0}, "512|500": {name: "Gross", points: 900000, days: 0}, "514|500": null};
const wer = (x, y) => WER[x + "|" + y];
const ang = (t, n, units) => Array.from({length: n}, (_, i) => ({von: {x: 500, y: 500}, nach: t, arrivalMs: TAG + i * 1000, units: units || VOLL}));
test("Prognose: Moral je Angreifer, Status, Fakes zählen nicht als Off, unbekannte Truppen als volle Off", () => {
  const seite = b => A.seitenAusBefehle(b)[0];
  const k = A.prognose(T1, seite(ang(T1, 2)).befehle, {}, {wer, world: W}), g = A.prognose(T2, seite(ang(T2, 2)).befehle, {}, {wer, world: W});
  assert.equal(Math.round(k.offs[0].moral * 100), 43); assert.equal(k.deff.status, 0); assert.equal(k.off.status, 2);
  assert.equal(g.offs[0].moral, 1); assert.equal(g.deff.status, 2); assert.ok(g.stufe > k.stufe && g.eff > k.eff);
  assert.equal(A.prognose(T3, seite(ang(T3, 1)).befehle, {}, {wer, world: W}).offs[0].moral, 1, "Barbaren: volle Moral");
  const f = seite(ang(T1, 1, {spy: 5, catapult: 9})).befehle[0];
  assert.equal(A.istOff(T1, f, A.einstellungen({}), null), false);
  assert.equal(A.istOff(T1, f, A.einstellungen({}), {dochOff: new Set([A.befehlKey(T1, f)])}), true);
  assert.equal(A.istOff(T1, {arrivalMs: 1, von: "x"}, A.einstellungen({}), null), true);
  assert.equal(A.zieleMitOffs([], [seite(ang(T1, 1, {spy: 5, catapult: 9}))], [], {}).length, 0, "nur Fakes: kein Ziel");
  const mix = A.zieleMitOffs([], A.seitenAusBefehle(ang(T1, 1).concat([{von: {x: 1, y: 1}, nach: T1, arrivalMs: TAG + 90000, units: {spy: 5, ram: 5}}])), [], {});
  assert.equal(mix[0].ankunft, TAG + 100, "AG hinter der letzten Off, nicht hinter dem Fake");
});
const mitPrognose = befehle => { const s = A.seitenAusBefehle(befehle), z = A.zieleMitOffs([], s, [], {}); z.forEach(x => { x.prognose = A.prognose(x.t, s.find(y => y.t.x === x.t.x).befehle, {}, {wer, world: W}); }); return z; };
test("Rang: zwei Offs mit voller Moral vor drei mit niedriger; Einstellung nur clean", () => {
  const z = mitPrognose(ang(T1, 3).concat(ang(T2, 2))), v = lage([{name: "A", x: 500, y: 500, eigene: OFF(4)}]);
  const p = A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "zug4"}, wer});
  assert.deepEqual(p.rang.map(x => x.t.x), [512, 510]); assert.deepEqual(p.rang.map(x => x.ags), [4, 0]);
  const v2 = lage([{name: "A", x: 500, y: 500, eigene: OFF(4)}, {name: "B", x: 501, y: 500, eigene: OFF(4)}]);
  const nur = A.planen({ziele: z, villages: v2, world: W, now: NOW, cfg: {modus: "zug4", nur: "deff"}, wer});
  assert.deepEqual(nur.rang.map(x => [x.ags, x.gesperrt]), [[4, ""], [0, "clean"]]);
});
test("Verteilung: kürzeste Gesamtlaufzeit statt nächstes Dorf je Ziel, AG-Reichweite 35 Felder", () => {
  const v = lage([{name: "L", x: 500, y: 500, eigene: OFF(4)}, {name: "M", x: 504, y: 500, eigene: OFF(4)}]);
  const z = [{t: {x: 503, y: 500}, ankunft: T0, ausOffs: 3}, {t: {x: 512, y: 500}, ankunft: T0, ausOffs: 1}];
  const p = A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "zug4"}});
  assert.deepEqual(p.ziele.map(x => x.zuege[0][0].von.name), ["L", "M"], "3 + 8 statt 1 + 12 Felder");
  const weit = A.planen({ziele: [{t: {x: 536, y: 500}, ankunft: T0 + 864e5, ausOffs: 1}], villages: lage([{name: "L", x: 500, y: 500, eigene: OFF(4)}]), world: W, now: NOW, cfg: {modus: "zug4"}});
  assert.equal(weit.befehle.length, 0); assert.equal(weit.ziele[0].kandidaten.length, 0);
});
test("Mehrere Spieler: ein Ziel von einem Spieler, Umzug wenn nötig, laufende AGs halten das Ziel", () => {
  const sp = (a, b) => [{name: "Ich", villages: lage(a)}, {name: "Er", villages: lage(b)}];
  const z = [{t: {x: 510, y: 500}, ankunft: T0, ausOffs: 3}, {t: {x: 470, y: 500}, ankunft: T0, ausOffs: 1}];
  // „Ich“ ist beiden Zielen am nächsten, „Er“ erreicht nur das erste: beide Ziele werden belegt
  const p = A.planen({ziele: z, spieler: sp([{name: "I", x: 500, y: 500, eigene: OFF(4)}], [{name: "E", x: 530, y: 500, eigene: OFF(4)}]), world: W, now: NOW, cfg: {modus: "zug4"}});
  assert.deepEqual(p.ziele.map(x => p.spieler[x.spieler].name), ["Er", "Ich"]);
  assert.deepEqual(p.spieler.map(s => [s.name, s.befehle.length]), [["Ich", 4], ["Er", 4]]);
  // zwei 2er-Trains nie von zwei Spielern
  const q = A.planen({ziele: [z[0]], spieler: sp([{name: "I", x: 500, y: 500, eigene: OFF(2)}], [{name: "E", x: 505, y: 500, eigene: OFF(2)}]), world: W, now: NOW, cfg: {modus: "zug2"}});
  assert.equal(q.befehle.length, 0); assert.ok(q.ziele[0].zuWenig);
  const l = A.planen({ziele: [Object.assign({laufendeAGs: 2, agHer: [{x: 505, y: 500}]}, z[0])], spieler: sp([{name: "I", x: 509, y: 500, eigene: OFF(2)}], [{name: "E", x: 505, y: 500, eigene: OFF(2)}]),
    world: W, now: NOW, cfg: {modus: "zug2"}, wer: x => ({name: x === 505 ? "Er" : "Ich", points: 1})});
  assert.equal(l.spieler[1].befehle.length, 2);
});
test("Versatz: zwei Trains eines Spielers nie in derselben Sekunde, verschiedene Spieler unabhängig", () => {
  const z = [0, 1, 2].map(i => ({t: {x: 510, y: 500 + 20 * i}, ankunft: T0, ausOffs: 1}));
  const v = [0, 1, 2].map(i => ({name: "V" + i, x: 500, y: 500 + 20 * i, eigene: OFF(4)}));       // je 10 Felder: gleiche Laufzeit
  const starts = p => p.befehle.filter(b => b.nr === 1).map(b => b.sendMs);
  const p = A.planen({ziele: z, villages: lage(v), world: W, now: NOW, cfg: {modus: "zug4", versatzS: 7}}), s = starts(p);
  assert.equal(s.length, 3); s.forEach((t, i) => { if (i) assert.ok(t - s[i - 1] >= 7000, "Abstand " + (t - s[i - 1])); });
  p.ziele.forEach(x => x.zuege.forEach(g => { assert.ok(g[0].arrivalMs >= x.ankunft); g.forEach((b, i) => assert.equal(b.arrivalMs, g[0].arrivalMs + 200 * i)); }));
  assert.equal(new Set(starts(A.planen({ziele: z, villages: lage(v), world: W, now: NOW, cfg: {modus: "zug4", versatzS: 0}})).map(t => Math.floor(t / 1000))).size, 1, "ohne Versatz dieselbe Sekunde");
});
test("Alle AGs verplanen: übrige AGs aus mehreren Dörfern eines Spielers auf Ziele ohne AGs, nach Rang", () => {
  const z = [510, 512, 514].map((x, i) => ({t: {x, y: 500}, ankunft: T0, ausOffs: 3 - i}));
  const v = lage([{name: "V", x: 500, y: 500, eigene: OFF(5)}, {name: "E1", x: 501, y: 500, eigene: OFF(1)}, {name: "E2", x: 502, y: 500, eigene: OFF(2)}, {name: "E3", x: 503, y: 500, eigene: OFF(1)}]);
  const p = A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "zug4"}});
  assert.deepEqual(p.ziele.map(x => [x.ags]), [[4], [4], [0]]);
  assert.deepEqual(p.ziele[1].zuege.map(g => [g[0].von.name, g.length]).sort(), [["E1", 1], ["E2", 2], ["E3", 1]], "die nächsten zuerst");
  assert.equal(p.doerfer.reduce((n, d) => n + d.uebrig, 0), 1, "eins reicht für kein Ziel mehr");
  const a = p.ziele[1].zuege.flat().map(b => b.arrivalMs);
  assert.ok(a.every((t, i) => !i || t >= a[i - 1] + 50)); assert.ok(a[0] >= T0);
  const s = A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "zug4", spam: true, spamMax: 6}});
  assert.equal(s.doerfer.reduce((n, d) => n + d.uebrig, 0), 0, "mit AG-Spam bleibt nichts übrig");
  // laufen schon 2 AGs, gehen nur 2 des Trains dorthin, die anderen 2 mit E2 auf das nächste Ziel
  const l = A.planen({ziele: [Object.assign({laufendeAGs: 2}, z[0]), z[1]], villages: lage([{name: "V", x: 500, y: 500, eigene: OFF(4)}, {name: "E2", x: 502, y: 500, eigene: OFF(2)}]), world: W, now: NOW, cfg: {modus: "zug4"}});
  assert.deepEqual(l.ziele.map(x => x.ags), [2, 4]); assert.equal(l.doerfer.reduce((n, d) => n + d.uebrig, 0), 0);
  // L und R erreichen zusammen nur das erste Ziel, das M schon hat: sie übernehmen es, M geht auf das zweite
  const w = A.planen({ziele: [{t: {x: 530, y: 505}, ankunft: T0, ausOffs: 3}, {t: {x: 530, y: 530}, ankunft: T0, ausOffs: 1}], world: W, now: NOW, cfg: {modus: "zug4"},
    villages: lage([{name: "M", x: 530, y: 500, eigene: OFF(4)}, {name: "L", x: 500, y: 500, eigene: OFF(2)}, {name: "R", x: 560, y: 500, eigene: OFF(2)}])});
  assert.deepEqual(w.ziele.map(x => x.zuege.map(g => g[0].von.name + g.length).sort().join(" ")), ["L2 R2", "M4"]);
  // nie aus zwei Spielern gemischt
  const q = A.planen({ziele: [z[0]], spieler: [{name: "Ich", villages: lage([{name: "I", x: 500, y: 500, eigene: OFF(2)}])}, {name: "Er", villages: lage([{name: "E", x: 505, y: 500, eigene: OFF(2)}])}], world: W, now: NOW, cfg: {modus: "zug4"}});
  assert.equal(q.befehle.length, 0);
});
test("Vorrang: kurze Laufzeit wählt das nahe Ziel, Obergrenze der Laufzeit, Vergleich der Stufen", () => {
  const z = mitPrognose(ang({x: 520, y: 500}, 3).concat(ang(T1, 1))), v = lage([{name: "A", x: 507, y: 500, eigene: OFF(4)}]);
  const wohin = cfg => A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: Object.assign({modus: "zug4"}, cfg), wer}).befehle.map(b => b.nach.x);
  assert.deepEqual([...new Set(wohin({}))], [520], "Rang zuerst: das Ziel mit 3 Offs, 13 Felder");
  assert.deepEqual([...new Set(wohin({vorrang: "kuerzeste"}))], [510], "3 Felder");
  assert.deepEqual([...new Set(wohin({maxLaufH: 5}))], [510]); assert.equal(wohin({maxLaufH: 1}).length, 0);
  assert.equal(A.einstellungen({maxLaufH: "2,5"}).maxLaufH, 2.5);
  const s = A.varianten({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "zug4"}, wer});
  assert.deepEqual(s.map(x => x.vorrang), ["rang", "ausgewogen", "kurz", "kuerzeste"]); assert.ok(s.every(x => x.ags === 4));
  assert.ok(s[3].schnitt < s[0].schnitt && s[0].deff === 1 && s[3].deff === 0);
  // zwei Spieler: gemeinsam die kleinste Summe, jeder Train kommt unter
  const zz = [505, 515].map(x => ({t: {x, y: 500}, ankunft: T0, ausOffs: 1}));
  const p = A.planen({ziele: zz, spieler: [{name: "Ich", villages: lage([{name: "I", x: 508, y: 500, eigene: OFF(4)}])}, {name: "Er", villages: lage([{name: "E", x: 500, y: 500, eigene: OFF(4)}])}], world: W, now: NOW, cfg: {modus: "zug4", vorrang: "kurz"}});
  assert.deepEqual(p.ziele.map(x => p.spieler[x.spieler].name), ["Er", "Ich"]);
});
test("Versandart: je Spieler und nach Laufzeit, nahe Dörfer als Train, ferne einzeln", () => {
  assert.deepEqual(A.versand({modus: "laufzeit", nah: "zug2", grenzeH: "1,5"}, A.einstellungen({})), {nah: 2, fern: 1, grenze: 5400000, weit: 7200000, zweier: true, zweierMax: 7200000});
  assert.deepEqual(A.versand({modus: ""}, A.einstellungen({modus: "zug4"})), {nah: 4, fern: 4, grenze: Infinity, weit: Infinity, zweier: false, zweierMax: 0});
  const zeig = p => p.ziele.map(z => z.zuege.map(g => g[0].von.name + g.length).sort().join(" "));
  const c = {modus: "laufzeit", grenzeH: 2}, fern = [0, 1, 2, 3].map(i => ({name: "F" + i, x: 520, y: 500 + i, eigene: OFF(2)}));
  // Ziel 1 hat ein nahes Dorf mit 4 AGs (3 Felder, 1:45 h), Ziel 2 nur ferne: vier Dörfer mit je einem AG
  const z = [{t: {x: 503, y: 500}, ankunft: T0, ausOffs: 2}, {t: {x: 503, y: 520}, ankunft: T0, ausOffs: 1}];
  assert.deepEqual(zeig(A.planen({ziele: z, villages: lage([{name: "N", x: 500, y: 500, eigene: OFF(4)}, ...fern]), world: W, now: NOW, cfg: c})), ["N4", "F01 F11 F21 F31"]);
  // nahes Dorf mit nur 3 AGs: kein 3er-Train, sondern je Dorf eins (Dennis 30.12.2026 16:38)
  assert.deepEqual(zeig(A.planen({ziele: [z[0]], villages: lage([{name: "N", x: 500, y: 500, eigene: OFF(3)}, ...fern]), world: W, now: NOW, cfg: c})), ["F01 F11 F21 N1"]);
  // zwei nahe Dörfer: das nächste hat 1 AG, das andere 5. Kein 1 + 3, sondern ein voller Train aus dem zweiten
  assert.deepEqual(zeig(A.planen({ziele: [z[0]], villages: lage([{name: "E", x: 502, y: 500, eigene: OFF(1)}, {name: "N", x: 500, y: 500, eigene: OFF(5)}]), world: W, now: NOW, cfg: c})), ["N4"]);
  // laufen schon 2 AGs, genügt ein 2er aus dem nahen Dorf
  assert.deepEqual(zeig(A.planen({ziele: [Object.assign({laufendeAGs: 2}, z[0])], villages: lage([{name: "N", x: 500, y: 500, eigene: OFF(4)}]), world: W, now: NOW, cfg: c})), ["N2"]);
  // je Spieler: „Ich“ schickt Trains, „Er“ einzeln, obwohl allgemein 2er gelten
  const vier = (x, y, k) => lage([0, 1, 2, 3].map(i => ({name: k + i, x, y: y + i, eigene: OFF(4)})));
  const p = A.planen({ziele: [{t: {x: 503, y: 500}, ankunft: T0, ausOffs: 1}, {t: {x: 553, y: 500}, ankunft: T0, ausOffs: 1}], world: W, now: NOW, cfg: {modus: "zug2"},
    spieler: [{name: "Ich", villages: vier(500, 500, "I"), versand: {modus: "zug4"}}, {name: "Er", villages: vier(550, 500, "E"), versand: {modus: "einzeln"}}]});
  assert.deepEqual(zeig(p), ["I04", "E01 E11 E21 E31"]);
});
test("Stammes-Truppenübersicht: gelesen wie die eigene, Truppen unterwegs nach den Befehlen abgezogen", () => {
  const z = (name, x, y, u) => name + " (" + x + "|" + y + ") K55\t10.495\t" + SP.filter(c => c !== "militia").map(c => u[c] || 0).join("\t") + "\t0\t1\t0";
  const text = ["[1] Aktives Dorf\t(500|499) K55", "Spielerin", "Die Truppenübersicht zeigt die Anzahl der Truppen jedes Dorfes, einschließlich der Truppen, die sich derzeit nicht im Dorf befinden.",
    "Dorf\tPunkte\t\t\t (0)", z("001 Off", 500, 500, {axe: 6000, light: 2500, ram: 250, snob: 6}), z("002 Deff", 501, 500, {spear: 8000, sword: 7000, heavy: 300, snob: 2}), "Serverzeit: 20:00:00 18/12/2026"].join("\n");
  const g = A.leseTruppen(text, SP);
  assert.ok(g.stamm); assert.deepEqual(g.villages.map(v => [v.name, v.eigene.snob, v.eigene.axe]), [["001 Off", 6, 6000], ["002 Deff", 2, 0]]);
  assert.equal(g.stand, Date.UTC(2026, 11, 18, 19)); assert.deepEqual(g.warnings, []);
  const b = (h, arrivalMs, units) => ({von: {x: 500, y: 500}, nach: {x: 510, y: 500}, arrivalMs: g.stand + h * 3600000, units, art: "angriff"});
  const o = A.ohneUnterwegs(g.villages, [b(3, 0, {axe: 100, snob: 1}), b(3, 0, {axe: 100, snob: 1}), b(-1, 0, {axe: 5000, snob: 2})], g.stand);
  assert.deepEqual([o.villages[0].eigene.snob, o.villages[0].eigene.axe, o.villages[1].eigene.snob, o.befehle, o.ags], [4, 5800, 2, 2, 2], "gelandete zählen nicht");
  assert.equal(A.planen({ziele: ZIELE, spieler: [{name: "S", villages: o.villages}], world: W, now: NOW, cfg: {modus: "zug4"}}).befehle.length, 4);
  // Ansicht „Alle“ bleibt, wie sie war
  const n = A.leseTruppen(["Dorf (1)", "A (500|500) K55\t" + zeile("eigene", OFF(4)), zeile("im Dorf", OFF(4)), zeile("auswärts", {}), zeile("unterwegs", {}), zeile("insgesamt", OFF(4))].join("\n"), SP);
  assert.equal(n.stamm, false); assert.equal(n.villages[0].eigene.snob, 4);
});
test("Mindestens X Offs und X volle Offs je Ziel; AG-Spam nie unter der vollen Zahl", () => {
  // T1: 3 Offs mit 43 % Moral (rund 1,3 volle), T2: 1 Off mit 100 %, dazu ein Ziel von Hand und eins mit laufenden AGs
  const z = mitPrognose(ang(T1, 3).concat(ang(T2, 1))), v = lage([0, 1, 2, 3].map(i => ({name: "V" + i, x: 500, y: 500 + i, eigene: OFF(4)})));
  const hand = A.leseZiele("505|505 20.12.2026 20:00:00", null, NOW).ziele[0], laeuft = {t: {x: 506, y: 500}, ankunft: T0, ausOffs: 0, laufendeAGs: 2};
  const plan = cfg => A.planen({ziele: [...z, hand, laeuft], villages: v, world: W, now: NOW, cfg: Object.assign({modus: "zug4"}, cfg), wer}).ziele.map(x => [x.ags, x.gesperrt]);
  assert.deepEqual(plan({}), [[4, ""], [4, ""], [4, ""], [2, ""]]);
  assert.deepEqual(plan({minOffs: 2}), [[4, ""], [0, "offs"], [4, ""], [2, ""]]);
  assert.deepEqual(plan({minVoll: "1,5"}), [[0, "voll"], [0, "voll"], [4, ""], [2, ""]]);
  assert.deepEqual(plan({minOffs: 2, minVoll: 1}), [[4, ""], [0, "offs"], [4, ""], [2, ""]]);
  // Dorfpunkte: unter der Grenze keine AGs, ohne bekannte Punkte schon
  const pk = [3999, 4000, null].map((punkte, i) => ({t: {x: 505 + i, y: 500}, ankunft: T0, ausOffs: 1, punkte}));
  assert.deepEqual(A.planen({ziele: pk, villages: v, world: W, now: NOW, cfg: {modus: "zug4", minPunkte: 4000}}).ziele.map(x => [x.ags, x.gesperrt]), [[0, "punkte"], [4, ""], [4, ""]]);
  // AG-Spam: ein Ziel mit 1 laufenden AG, dem 3 fehlen, bekommt von 2 übrigen AGs nichts, das volle schon
  const teil = A.planen({ziele: [{t: {x: 505, y: 500}, ankunft: T0, ausOffs: 1, laufendeAGs: 1}, {t: {x: 506, y: 500}, ankunft: T0, ausOffs: 1, laufendeAGs: 4}],
    villages: lage([{name: "A", x: 500, y: 500, eigene: OFF(2)}]), world: W, now: NOW, cfg: {modus: "zug2", spam: true, spamMax: 6}});
  assert.deepEqual(teil.ziele.map(x => x.ags), [0, 2]);
  // mit AG-Spam zuerst neue Ziele voll, dann zusätzliche: 10 AGs auf 3 Ziele belegen zwei mit je 4, 2 gehen obendrauf, das dritte bekommt keine
  const drei = [505, 507, 509].map(x => ({t: {x, y: 500}, ankunft: T0, ausOffs: 1}));
  const sp = A.planen({ziele: drei, villages: lage([5, 3, 2].map((n, i) => ({name: "S" + i, x: 500, y: 500 + i, eigene: OFF(n)}))), world: W, now: NOW, cfg: {modus: "zug4", spam: true, spamMax: 6}});
  assert.ok(sp.ziele.every(x => x.ags === 0 || x.ags >= 4), JSON.stringify(sp.ziele.map(x => x.ags))); assert.equal(sp.ziele.filter(x => x.ags).length, 2); assert.equal(sp.befehle.length, 10);
  // 3 AGs reichen für kein Ziel: auch mit AG-Spam nicht einzeln auf ein leeres
  const s = A.planen({ziele: [ZIELE[0]], villages: lage([{name: "A", x: 500, y: 500, eigene: OFF(3)}]), world: W, now: NOW, cfg: {modus: "einzeln", spam: true}});
  assert.equal(s.befehle.length, 0); assert.equal(s.doerfer[0].uebrig, 3);
});
test("Nach Laufzeit ohne 2er-Ausnahme: über der Grenze nie zwei AGs eines Dorfs auf dasselbe Ziel (Dennis 30.12.2026 16:29)", () => {
  // ein fernes Dorf mit 4 AGs (10 Felder, 5:50 h) und eins mit 3: als Train verboten, einzeln reicht es nur für 2 von 4
  const v = lage([{name: "A", x: 500, y: 500, eigene: OFF(4)}, {name: "B", x: 500, y: 501, eigene: OFF(3)}]), z = [{t: {x: 510, y: 500}, ankunft: T0, ausOffs: 3}];
  const p = A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "laufzeit", grenzeH: 2, spam: true, zweier: false}});
  assert.equal(p.befehle.length, 0); assert.equal(p.doerfer.reduce((n, d) => n + d.uebrig, 0), 7);
  assert.equal(A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "einzeln"}}).befehle.length, 0, "einzeln: je Dorf ein AG je Ziel");
  assert.deepEqual(A.planen({ziele: z, villages: v, world: W, now: NOW, cfg: {modus: "laufzeit", grenzeH: 6}}).ziele[0].zuege.map(g => g.length), [4], "Grenze über der Laufzeit: Train");
  // verschiedene Dörfer kommen im eingestellten Abstand nacheinander an
  const w = A.planen({ziele: z, villages: lage([0, 1, 2, 3].map(i => ({name: "D" + i, x: 500, y: 500 + i, eigene: OFF(2)}))), world: W, now: NOW, cfg: {modus: "einzeln", abstandMs: 50}});
  assert.deepEqual(w.ziele[0].zuege.flat().map(b => b.arrivalMs - T0), [0, 50, 100, 150]);
});
test("Export: ein Train ist ein Befehl mit allen AGs und dem gesamten Begleitschutz", () => {
  const v = lage([{name: "A", x: 500, y: 500, eigene: OFF(4)}, {name: "B", x: 501, y: 500, eigene: OFF(1)}, {name: "C", x: 502, y: 500, eigene: OFF(3)}, {name: "D", x: 503, y: 500, eigene: OFF(1)}]);
  const p = A.planen({ziele: ZIELE, villages: v, world: W, now: NOW, cfg: {modus: "zug4"}}), id = (x, y) => x * 1000 + y;
  assert.equal(p.befehle.length, 8);
  const e = A.exportDSU(p.befehle, id), its = JSON.parse(e.text).items;
  assert.equal(e.n, 4); assert.deepEqual(its.map(i => [i.source, i.snob, i.axe]).sort(), [[500500, 4, 400], [501500, 1, 100], [502500, 2, 200], [503500, 1, 100]], "3 AGs nie als 3er");
  const erster = p.befehle.find(b => b.von.name === "A");
  assert.equal(its.find(i => i.source === 500500).arrival_time * 1000 + its.find(i => i.source === 500500).ms, erster.arrivalMs, "Ankunft des ersten AG");
  assert.equal(A.exportWB(p.befehle, id).n, 4); assert.equal(p.befehle[0].units.snob, 1, "der Plan selbst bleibt unverändert");
});
test("Volle Trains bis 30 min über der Grenze, 2er nur als Ausnahme, 3er nie (Dennis 30.12.2026 16:51)", () => {
  const zeig = p => p.ziele.map(z => z.zuege.map(g => g[0].von.name + g.length).sort().join(" ")), c = {modus: "laufzeit", grenzeH: 2, zweierH: 48}, z = x => [{t: {x, y: 500}, ankunft: T0, ausOffs: 1}];
  const plan = (ziele, l, cfg) => A.planen({ziele, villages: lage(l.map(([n, x, y, k]) => ({name: n, x, y, eigene: OFF(k)}))), world: W, now: NOW, cfg: Object.assign({}, c, cfg)});
  const lauf = f => Math.round(K.travelS(W, "snob", f) / 60);
  // 4 Felder liegen je nach Weltwerten zwischen 2:00 und 2:30 h, 5 darüber
  const vier = lauf(4), fuenf = lauf(5), grenzeH = (vier - 20) / 60;
  assert.deepEqual(zeig(plan(z(504), [["A", 500, 500, 4]], {grenzeH})), ["A4"], "20 min über der Grenze"); assert.ok(fuenf > vier + 10);
  assert.deepEqual(zeig(plan(z(504), [["A", 500, 500, 4]], {grenzeH, toleranzMin: 10})), [""], "Toleranz zu klein, ein Dorf allein reicht einzeln nicht");
  // zwei ferne Dörfer mit je 2 oder 3 AGs: 2er statt liegen lassen, abschaltbar, nie 3 + 1
  const f = [["A", 500, 500, 3], ["B", 500, 501, 3]];
  assert.deepEqual(zeig(plan(z(520), f)), ["A2 B2"]); assert.deepEqual(zeig(plan(z(520), f, {zweier: false})), [""]);
  // drei Dörfer: nur ein 2er, die anderen einzeln; vier Dörfer: gar keiner
  assert.deepEqual(zeig(plan(z(520), [...f, ["C", 500, 502, 1]]))[0].split(" ").map(x => x.slice(1)).sort(), ["1", "1", "2"]);
  assert.deepEqual(zeig(plan(z(520), [...f, ["C", 500, 502, 1], ["D", 500, 503, 1]])), ["A1 B1 C1 D1"]);
  // 1 läuft, 3 fehlen: auch im 4er-Modus 2 + 1 statt 3
  assert.deepEqual(zeig(A.planen({ziele: [Object.assign({laufendeAGs: 1}, z(505)[0])], villages: lage([{name: "A", x: 500, y: 500, eigene: OFF(4)}, {name: "B", x: 500, y: 501, eigene: OFF(4)}]), world: W, now: NOW, cfg: {modus: "zug4"}}))[0].split(" ").map(x => x.slice(1)).sort(), ["1", "2"]);
});
test("Ausnahmen sind selten: erst volle Trains bis zur Grenze und einzelne AGs, dann Toleranz, zuletzt 2er (Dennis 30.12.2026 17:10)", () => {
  const plan = (xs, l, cfg) => A.planen({ziele: xs.map(([x, y]) => ({t: {x, y}, ankunft: T0, ausOffs: 1})), villages: lage(l.map(([n, x, y, k]) => ({name: n, x, y, eigene: OFF(k)}))), world: W, now: NOW, cfg: Object.assign({modus: "laufzeit", grenzeH: (K.travelS(W, "snob", 4) / 60 - 20) / 60}, cfg)});
  const zeig = p => p.ziele.map(z => z.zuege.map(g => g[0].von.name + g.length).sort().join(" "));
  // ein Ziel innerhalb der Grenze ist frei: kein Train mit Zuschlag, auch wenn das fernere Ziel höheren Rang hat
  assert.deepEqual(zeig(plan([[504, 500], [502, 500]], [["A", 500, 500, 4]])), ["", "A4"]);
  // vier Dörfer mit je 4 AGs, vier Ziele knapp über der Grenze: einzeln, obwohl vier Trains mit Zuschlag kürzer liefen
  const vier = plan([[504, 500], [504, 501], [504, 502], [504, 503]], [["A", 500, 500, 4], ["B", 500, 501, 4], ["C", 500, 502, 4], ["D", 500, 503, 4]]);
  assert.deepEqual(zeig(vier), Array(4).fill("A1 B1 C1 D1"));
  // zwei Dörfer reichen einzeln nicht: je ein Train mit Zuschlag statt 2er-Trains
  assert.deepEqual(zeig(plan([[504, 500], [504, 501]], [["A", 500, 500, 4], ["B", 500, 501, 4]])).sort(), ["A4", "B4"]);
});
test("2er-Trains nur auf kurzen Wegen, lange Wege einzeln (Dennis 30.12.2026 17:30 und 17:31)", () => {
  const std = Math.round(K.travelS(W, "snob", 1)) / 3600, OFFS = (n, x, y, k) => ({name: n, x, y, eigene: OFF(k)});
  const plan = (xs, l, cfg) => A.planen({ziele: xs.map(([x, y]) => ({t: {x, y}, ankunft: T0, ausOffs: 1})), villages: lage(l), world: W, now: NOW, cfg: Object.assign({modus: "laufzeit", grenzeH: 1.5 * std, toleranzMin: 0, zweierH: 3 * std}, cfg)});
  const zeig = p => p.ziele.map(z => z.zuege.map(g => g[0].von.name + g.length).sort().join(" "));
  // zwei Dörfer, 10 Felder entfernt: bleibt im Dorf statt 2 + 2; bei 2,x Feldern erlaubt
  const zwei = [OFFS("A", 500, 500, 2), OFFS("B", 500, 501, 2)];
  assert.deepEqual(zeig(plan([[510, 500]], zwei)), [""]); assert.deepEqual(zeig(plan([[502, 500]], zwei)), ["A2 B2"]);
  assert.deepEqual(zeig(plan([[510, 500]], zwei, {zweierH: 48})), ["A2 B2"], "Grenze einstellbar");
  // Tausch: ein nahes Ziel übernimmt den 2er, das ferne bekommt vier einzelne AGs
  const p = plan([[502, 500], [510, 500]], [OFFS("A", 500, 500, 3), OFFS("B", 500, 501, 2), OFFS("C", 500, 502, 2), OFFS("D", 500, 503, 1)], {zweierH: 48});
  assert.equal(p.befehle.length, 8); assert.equal(zeig(p)[1], "A1 B1 C1 D1"); assert.ok(p.ziele[0].zuege.some(g => g.length === 2));
  // AG-Spam schickt übrige AGs auf langen Wegen nur einzeln
  const s = plan([[510, 500]], [OFFS("A", 500, 500, 4), OFFS("B", 500, 501, 1), OFFS("C", 500, 502, 1), OFFS("D", 500, 503, 1), OFFS("E", 500, 504, 3)], {spam: true, spamMax: 10});
  assert.ok(s.befehle.length >= 5 && s.ziele[0].zuege.every(g => g.length === 1));
});
test("Alle AGs verplanen geht vor den Grenzen der Versandart (Dennis 30.12.2026 17:47)", () => {
  const plan = (xs, l, cfg) => A.planen({ziele: xs.map(([x, y]) => ({t: {x, y}, ankunft: T0, ausOffs: 1})), villages: lage(l.map(([n, x, y, k]) => ({name: n, x, y, eigene: OFF(k)}))), world: W, now: NOW, cfg: Object.assign({modus: "laufzeit", grenzeH: 1, toleranzMin: 30, zweierH: 1.5}, cfg)});
  const zeig = p => p.ziele.map(z => z.zuege.map(g => g[0].von.name + g.length).sort().join(" "));
  // ein Dorf, zwei ferne Ziele: ohne die Einstellung bleiben 8 AGs im Dorf, mit ihr gehen sie als volle Trains
  const ein = [["A", 500, 500, 8]], fern = [[510, 500], [512, 500]];
  assert.deepEqual(zeig(plan(fern, ein)), ["", ""]); assert.deepEqual(zeig(plan(fern, ein, {alle: true})), ["A4", "A4"]);
  // vier Dörfer reichen einzeln: dann bleibt es bei einzelnen AGs
  assert.deepEqual(zeig(plan([[510, 500]], [["A", 500, 500, 1], ["B", 500, 501, 1], ["C", 500, 502, 1], ["D", 500, 503, 1]], {alle: true})), ["A1 B1 C1 D1"]);
  // nie mehr als 4 auf ein Ziel, wenn AG-Spam aus ist (18:04): die übrigen bleiben im Dorf
  const r = plan([[510, 500]], ["A", "B", "C", "D", "E", "F", "G"].map((n, i) => [n, 500, 500 + i, 1]), {alle: true, spamMax: 6});
  assert.equal(r.befehle.length, 4); assert.ok(r.befehle.every(b => !b.spam)); assert.equal(r.doerfer.reduce((n, d) => n + d.uebrig, 0), 3);
  // gemerkte Verteilung: anderer Begleitschutz, gleiche Verteilung; andere AG-Zahl, neue Verteilung
  const q = plan(fern, ein, {alle: true, begleitAxt: 40});
  assert.deepEqual(zeig(q), ["A4", "A4"]); assert.ok(q.befehle.every(b => b.units.axe <= 40)); assert.deepEqual(zeig(plan(fern, [["A", 500, 500, 4]], {alle: true})).sort(), ["", "A4"]);
});
test("Angriffsschutz: kein AG kommt darin an, auch nicht hinter laufenden Offs (Dennis 30.12.2026 18:15)", () => {
  const utc = (d, h, m = 0) => K.berlinToUtc(2026, 12, d, h, m, 0, 0), cfg = {modus: "zug4", schutzVon: "31.12.2026 10:00", schutzBis: "02.01.2027 00:00"}, now = utc(30, 18);
  const z = [[501, utc(31, 9, 58)], [502, utc(31, 9, 59) + 30000], [503, utc(31, 10, 21)], [504, K.berlinToUtc(2027, 1, 1, 23, 59, 0, 0)], [505, K.berlinToUtc(2027, 1, 2, 0, 0, 0, 0)]].map(([x, ankunft]) => ({t: {x, y: 500}, ankunft, ausOffs: 2, vonHand: true, laufendeAGs: x === 503 ? 1 : 0}));
  const p = A.planen({ziele: z, villages: lage([{name: "A", x: 500, y: 500, eigene: OFF(20)}]), world: W, now, cfg});
  assert.deepEqual(p.ziele.map(x => x.gesperrt), ["", "schutz", "schutz", "schutz", ""]); assert.deepEqual(p.ziele.map(x => x.ags), [4, 0, 0, 0, 4]);
  assert.ok(A.planen({ziele: z, villages: lage([{name: "A", x: 500, y: 500, eigene: OFF(20)}]), world: W, now, cfg: {modus: "zug4"}}).ziele.every(x => !x.gesperrt));
  // Offs im Schutz zählen nicht: AG hinter die letzte Off davor; nur Offs im Schutz: unverändert, also gesperrt
  const t = {x: 1, y: 1}, b = ms => ({arrivalMs: ms, von: "x"}), frueh = b(utc(31, 8)), spaet = b(utc(31, 10, 30));
  assert.deepEqual(A.ohneSchutz(t, [frueh, spaet], cfg), [frueh]); assert.deepEqual(A.ohneSchutz(t, [spaet], cfg), [spaet]); assert.deepEqual(A.ohneSchutz(t, [frueh, spaet], {}), [frueh, spaet]);
  // Abschicksperre: Ankunft nach dem Frieden, Abschick nur vor 16 Uhr oder ab 16 Uhr am 1.1.
  const sperre = {modus: "zug4", schutzVon: "31.12.2026 10:00", schutzBis: "01.01.2027 18:30", sendeVon: "31.12.2026 16:00", sendeBis: "01.01.2027 16:00"}, ziel = [{t: {x: 510, y: 500}, ankunft: K.berlinToUtc(2027, 1, 1, 19, 0, 0, 0), ausOffs: 1}];
  const von = x => A.planen({ziele: ziel, villages: lage([{name: "A", x, y: 500, eigene: OFF(4)}]), world: W, now, cfg: sperre}).befehle.length;
  assert.equal(von(500), 0, "Abschick läge in der Sperre"); assert.equal(von(508), 4, "kurzer Weg: Abschick nach 16 Uhr");
  assert.equal(A.einstellungen({schutzVon: "Quatsch"}).schutz, null); assert.equal(A.einstellungen({schutzVon: "31.12.2026 10:00"}).schutz.bis, Infinity);
});
test("Ein Dorf der planenden Spieler ist kein Ziel, auch wenn noch Offs darauf laufen", () => {
  const p = A.planen({ziele: [[500, 500], [502, 500]].map(([x, y]) => ({t: {x, y}, ankunft: T0, ausOffs: 1, vonHand: true})), villages: lage([{name: "A", x: 501, y: 500, eigene: OFF(8)}, {name: "neu geadelt", x: 500, y: 500, eigene: OFF(0)}]), world: W, now: NOW, cfg: {modus: "zug4"}});
  assert.deepEqual(p.ziele.map(z => [z.gesperrt, z.ags]), [["eigen", 0], ["", 4]]);
});
test("Feste Pläne: Ziele der Mitangreifer bleiben tabu, laufende Züge zählen nicht doppelt (Dennis 30.12.2026 20:39)", () => {
  const fest = [{von: {x: 510, y: 500}, nach: {x: 502, y: 500}, n: 4, spieler: "Mit"}, {von: {x: 511, y: 500}, nach: {x: 503, y: 500}, n: 4, spieler: "Mit"}];
  const ziele = [502, 503, 504].map(x => ({t: {x, y: 500}, ankunft: T0, ausOffs: 1})); Object.assign(ziele[1], {laufendeAGs: 4, agHer: [{x: 511, y: 500}]});
  const p = A.planen({ziele, villages: lage([{name: "A", x: 500, y: 500, eigene: OFF(12)}]), world: W, now: NOW, cfg: {modus: "zug4"}, fest});
  assert.deepEqual(p.ziele.map(z => [z.ags, z.laufend, z.festVon.join()]), [[0, 4, "Mit"], [0, 4, "Mit"], [4, 0, ""]]);
});
test("Vergessene AGs: gleiches Ziel später, freies Ziel, Tausch; die Kombination nimmt kein Ziel doppelt (Dennis 30.12.2026 20:36)", () => {
  const h = 3600000, zug = (id, vx, vy, nx, ny, ank, n = 4) => { const von = {x: vx, y: vy, name: id}, nach = {x: nx, y: ny}, l = K.travelS(W, "snob", K.dist(von, nach)) * 1000; return {id, von, nach, n, sendMs: ank - l, arrivalMs: ank, units: {snob: n}, spieler: "P"}; };
  const z = (x, y, ankunft, extra) => Object.assign({t: {x, y}, ankunft, laufendeAGs: 0, agHer: []}, extra), a = zug("a", 500, 500, 503, 500, T0), b = zug("b", 503, 501, 506, 500, T0 + 3 * h), now = a.sendMs + 20 * 60000;
  const ziele = [z(503, 500, T0), z(506, 500, T0 + 3 * h), z(501, 503, T0 + 2 * h), z(509, 500, T0 + 4 * h, {gesperrt: "punkte"}), z(500, 504, T0 + 2 * h, {laufendeAGs: 4})], cfg = {};
  const v = A.nachVorschlaege({zug: a, bleibt: [b], ziele, world: W, now, cfg});
  assert.deepEqual(v.map(x => x.art).sort(), ["spaeter", "tausch", "ziel"], "gesperrte und volle Ziele fehlen");
  assert.equal(Math.round(v.find(x => x.art === "spaeter").spaetMs / 60000), 25, "20 min zu spät und 5 min Vorlauf"); assert.equal(v.find(x => x.art === "ziel").spaetMs, 0);
  const t = v.find(x => x.art === "tausch"); assert.deepEqual(t.neu.map(g => [g.von.name, g.nach.x]), [["a", 506], ["b", 503]]); assert.deepEqual(t.ersetzt, [b]);
  // zwei vergessene Züge: nie beide auf dasselbe freie Ziel, Wahl von Hand gilt
  const c = zug("c", 500, 501, 505, 505, T0), zwei = A.nachplanen({verpasst: [a, c], bleibt: [], ziele, world: W, now, cfg}), k = r => r.wahl.neu[0].nach.x + "|" + r.wahl.neu[0].nach.y;
  assert.notEqual(k(zwei[0]), k(zwei[1]));
  const hand = A.nachplanen({verpasst: [a, c], bleibt: [], ziele, world: W, now, cfg, gewaehlt: {a: "z506|500", c: "-"}}); assert.equal(k(hand[0]), "506|500"); assert.equal(hand[1].wahl, null);
  // Angriffsschutz gilt auch hier
  assert.equal(A.nachVorschlaege({zug: a, bleibt: [], ziele: ziele.slice(0, 1), world: W, now, cfg: {schutzVon: K.fmtZeit(T0 - h).slice(0, 16)}}).length, 0);
});
test("Nachtbonus: kein Ziel und kein Vorschlag, der darin ankommt; Verspätung begrenzt (Dennis 30.12.2026 20:56)", () => {
  const um = (t, h, m = 0) => K.berlinToUtc(2026, 12, t, h, m, 0, 0), welt = Object.assign({}, W, {night: {active: true, start_hour: 23, end_hour: 8}}), now = um(29, 18), ziele = [[502, um(29, 22)], [503, um(29, 23, 30)], [504, um(30, 8, 5)]].map(([x, ankunft]) => ({t: {x, y: 500}, ankunft, ausOffs: 1}));
  const p = cfg => A.planen({ziele, villages: lage([{name: "A", x: 500, y: 500, eigene: OFF(12)}]), world: welt, now, cfg: Object.assign({modus: "zug4"}, cfg)}).ziele.map(z => z.gesperrt + z.ags);
  assert.deepEqual(p({ohneNacht: true}), ["4", "nacht0", "4"]); assert.deepEqual(p({}), ["4", "4", "4"]);
  const l = K.travelS(welt, "snob", 2) * 1000, zug = {id: "a", von: {x: 500, y: 500, name: "A"}, nach: {x: 502, y: 500}, n: 4, sendMs: um(29, 22) - l, arrivalMs: um(29, 22), units: {snob: 4}, spieler: "P"};
  const v = (spaetMin, cfg) => A.nachVorschlaege({zug, bleibt: [], ziele: ziele.slice(0, 1).map(z => Object.assign({laufendeAGs: 0, agHer: []}, z)), world: welt, now: zug.sendMs + (spaetMin - 5) * 60000, cfg}).length;
  assert.equal(v(40, {ohneNacht: true}), 1); assert.equal(v(70, {ohneNacht: true, nachSpaetMin: 120}), 0, "23:10 Uhr"); assert.equal(v(70, {nachSpaetMin: 120}), 1); assert.equal(v(70, {}), 0, "mehr als 60 min");
});
test("Freie AGs aus der Truppenübersicht: offene Befehle behalten ihre, vergessene zuerst, Rest als neue Züge (Dennis 30.12.2026 20:56)", () => {
  const g = (id, n, sendMs, x = 500) => ({id, von: {x, y: 500, name: "A"}, nach: {x: 510, y: 500}, n, sendMs, arrivalMs: sendMs + 1e6, units: {snob: n, axe: 40 * n}, spieler: "P"});
  const zuege = [g("weg", 4, NOW - 9e5), g("vergessen", 4, NOW - 6e5), g("offen", 4, NOW + 9e5), g("anderes Dorf", 4, NOW + 9e5, 501)];
  const x = A.freieZuege({villages: lage([{name: "A", x: 500, y: 500, eigene: Object.assign(OFF(15), {axe: 400})}, {name: "B", x: 501, y: 500, eigene: OFF(2)}]), zuege, laeuft: z => z.id === "weg", now: NOW, groesse: 4, cfg: {begleitAxt: 40}, spieler: "P"});
  assert.deepEqual(x.vergessen, ["vergessen"]); assert.equal(x.frei, 11); assert.deepEqual(x.neu.map(z => z.n), [4, 2, 1], "nie ein 3er"); assert.deepEqual(x.fehlen.map(z => [z.von.x, z.n]), [[501, 2]]);
  assert.ok(x.neu.every(z => z.units.snob === z.n && !z.nach && z.verpasst)); assert.ok(x.neu.reduce((n, z) => n + z.units.axe, 0) <= 400 - 320, "Truppen der offenen und vergessenen Befehle bleiben reserviert");
});
test("AG-Zahl von Hand: mehr AGs als in der Übersicht, fehlende markiert; nach neuer Übersicht nichts doppelt", () => {
  const v = lage([{name: "A", x: 500, y: 500, eigene: OFF(1)}, {name: "B", x: 501, y: 500, eigene: OFF(4)}, {name: "C", x: 502, y: 500, eigene: {axe: 6000}}]);
  const ags = {500500: 4, 501500: 0, 502500: 4}, q = A.agDoerfer(v, ags);
  assert.deepEqual(q.map(d => [d.name, d.ags, d.da]), [["A", 4, 1], ["C", 4, 0]]);
  const p = A.planen({ziele: ZIELE, spieler: [{name: "Ich", villages: v, ags}], world: W, now: NOW, cfg: {modus: "zug4"}});
  assert.equal(p.befehle.length, 8); assert.equal(p.befehle.filter(b => b.bauen).length, 7);
  const neu = n => lage([{name: "A", x: 500, y: 500, eigene: OFF(n)}]);
  assert.deepEqual(A.agsNachUpdate({500500: 4}, neu(1), neu(2), []), {500500: 4}, "weiter im Bau");
  assert.deepEqual(A.agsNachUpdate({500500: 4}, neu(1), neu(4), []), {}, "fertig gebaut");
  assert.deepEqual(A.agsNachUpdate({500500: 4}, neu(1), neu(0), []), {}, "abgeschickt");
  assert.deepEqual(A.agsNachUpdate({500500: 4}, neu(0), neu(0), [500500]), {}, "gebaut und unterwegs");
});
