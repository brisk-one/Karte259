// Staemmeguessr (Name Dennis 20.12.2026 03:00): Rechenkern
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../site/staemmeguessr-core.js");

// Kunstwelt: 200 x 200 Felder ab 400|400, jedes dritte Feld ein Dorf. Linke Hälfte Stamm 1, rechte Stamm 2,
// je Stamm 40 Spieler in Streifen. Dazu ein Stamm 3 mit einem Spieler ganz im Nordwesten.
function kunstwelt() {
  const players = {rows: []}, allies = {rows: [[1, "Links", "LI", 40, 0], [2, "Rechts", "RE", 40, 0], [3, "Klein", "KL", 1, 0]]};
  for (let i = 0; i < 80; i++) players.rows.push([1000 + i, "Spieler" + i, i < 40 ? 1 : 2, 0, 0, 0]);
  players.rows.push([2000, "Einsiedler", 3, 0, 0, 0]);
  const rows = [];
  for (let y = 400; y < 600; y++) {
    for (let x = 400; x < 600; x++) {
      if ((x * 7 + y * 13) % 3) continue;
      let p = x < 500 ? Math.floor((y - 400) / 5) : 40 + Math.floor((y - 400) / 5);
      if (x < 412 && y < 412) p = 80;
      players.rows[p][3]++;
      allies.rows[players.rows[p][2] - 1][4]++;
      rows.push([x * 1000 + y, p, 9000 + (x % 7) * 100, (x + y) % 11 === 0 ? 4 : 0, "Dorf " + x + "|" + y]);
    }
  }
  rows.push([700 * 1000 + 700, -1, 300, 0, "Barbarendorf"]);
  return K.welt({rows}, players, allies);
}
const W = kunstwelt();

test("Welt: Gitter, Grenzen und Diagonale", () => {
  assert.deepEqual(W.box, {x0: 400, y0: 400, x1: 700, y1: 700});
  assert.equal(Math.round(W.D), Math.round(Math.hypot(300, 300)));
  const d = K.dorf(W, W.gitter[400 * 1000 + 401]);
  assert.equal(d.x, 401); assert.equal(d.y, 400); assert.equal(d.tag, "KL");
  assert.equal(K.dorf(W, W.gitter[700 * 1000 + 700]).spieler, null);          // Barbarendorf ohne Spieler
  assert.equal(K.kontinent(473, 614), "K64");
});

test("Gleicher Startwert, gleiche Ausschnitte", () => {
  const a = K.runden("abc12345", W, {gebiet: "welt"}, 5), b = K.runden("abc12345", W, {gebiet: "welt"}, 5);
  assert.deepEqual(a, b);
  assert.equal(a.length, 5);
  assert.notDeepEqual(a, K.runden("abc12346", W, {gebiet: "welt"}, 5));
  a.forEach(f => assert.ok(K.fenster(W, f.x0, f.y0, f.gr).length >= 15));
  // Runde 3 hängt nicht davon ab, wie viele Runden gewürfelt werden
  assert.deepEqual(K.rundeNr("abc12345", W, {gebiet: "welt"}, 2), a[2]);
});

test("Gebiete: Front, Stamm und Ersatz", () => {
  K.runden("front1", W, {gebiet: "front"}, 8).forEach(f => {
    const idx = K.fenster(W, f.x0, f.y0, f.gr), je = {};
    idx.forEach(i => { const t = K.dorf(W, i).tag; je[t] = (je[t] || 0) + 1; });
    const gross = Object.values(je).filter(c => c >= idx.length * 0.25).length;
    assert.ok(gross >= 2, "an einer Front stellen mindestens zwei Stämme je ein Viertel der Dörfer");
  });
  K.runden("stamm1", W, {gebiet: "stamm", stamm: 2}, 8).forEach(f => assert.ok(f.x0 + f.gr / 2 >= 499));
  const ersatz = K.runden("stamm9", W, {gebiet: "stamm", stamm: 99}, 2);      // Stamm gibt es nicht
  ersatz.forEach(f => { assert.ok(f); assert.equal(f.ersatz, true); });
});

test("Abstand zum Ausschnitt und Punkte", () => {
  const f = {x0: 470, y0: 610, gr: 10};
  assert.equal(K.abstand(475.2, 615.9, f), 0);                                 // im Ausschnitt
  assert.equal(K.abstand(480, 620, f), 0);                                     // auf der Ecke
  assert.equal(K.abstand(490, 615, f), 10);
  assert.equal(K.abstand(467, 606, f), 5);                                     // 3 und 4 daneben
  assert.equal(K.punkte(0, 684.5), 5000);
  assert.equal(K.punkte(15.3, 684.5), 3998);                                   // Konzept Abschnitt 4: rund 4.000 bei 15 Feldern
  assert.equal(K.punkte(62.7, 684.5), 2001);
  assert.equal(K.punkte(110.2, 684.5), 1000);
  assert.equal(K.punkte(62.7, 684.5, 3000), 1200);                             // Aufdecken, dritte Stufe
  assert.equal(K.punkte(null, 684.5), 0);                                      // kein Tipp
});

test("Lobby: Rangliste nach Punkten, gleiche Summe gleicher Platz", () => {
  const spieler = {pb: {name: "Bert"}, pa: {name: "Anna"}, pc: {name: "Cleo"}, pd: {name: "Dora"}};
  const tipps = [null, {pa: {x: 1, y: 1, p: 3000}, pb: {x: 1, y: 1, p: 1000}, pc: {x: -1, y: -1, p: 0}},
                 {pa: {x: 1, y: 1, p: 500}, pb: {x: 1, y: 1, p: 2500}, pc: {x: 1, y: 1, p: 4000}, pd: {x: 1, y: 1, p: 99999}}];
  const r = K.rangliste(spieler, tipps, 2);
  assert.deepEqual(r.map(z => z.name), ["Dora", "Cleo", "Anna", "Bert"]);
  assert.deepEqual(r.map(z => z.summe), [5000, 4000, 3500, 3500]);             // Punkte über 5.000 werden gekappt
  assert.deepEqual(r.map(z => z.platz), [1, 2, 3, 3]);
  assert.deepEqual(r[2].runden, [3000, 500]);
  assert.equal(K.rangliste(spieler, tipps, 1)[0].name, "Anna");
  assert.deepEqual(K.rangliste({}, null, 3), []);
  assert.equal(K.rang(12193, 25000).name, "Wanderer");
  assert.equal(K.rang(12193, 25000).naechster, "Späher");
  assert.equal(K.rang(12193, 25000).fehlt, 307);
  assert.equal(K.rang(25000, 25000).fehlt, 0);
  assert.deepEqual([5000, 4500, 3000, 1500, 1499].map(p => K.medaille(p, 5000)), [3, 3, 2, 1, 0]);
});

test("Link und Ergebniscode", () => {
  const c = {modus: "aufdecken", startwert: "k3x9q2ab", zeit: 40, gebiet: "stamm", stamm: 456, karte: "staemme"};
  assert.deepEqual(K.linkLesen("#" + K.linkBauen(c)), Object.assign({stufe: "mittel"}, c));
  assert.equal(K.linkLesen("#m=klassik"), null);                               // ohne Startwert kein Spiel
  assert.equal(K.linkLesen("#m=unsinn&s=abcd1234&z=7&g=mond").modus, "klassik");
  assert.equal(K.linkLesen("#m=unsinn&s=abcd1234&z=7&g=mond").zeit, 0);
  assert.deepEqual(K.linkLesen("#lobby=abc123def456"), {live: "abc123def456"});
  assert.equal(K.linkLesen("#lobby=<script>"), null);
  const code = K.codeErzeugen(c, [5000, 0, 1234, 4999, 87]);
  const gelesen = K.codeLesen("  " + code + " ");
  assert.deepEqual(gelesen.punkte, [5000, 0, 1234, 4999, 87]);
  assert.equal(gelesen.startwert, "k3x9q2ab");
  assert.equal(gelesen.summe, 11320);
  assert.equal(K.codeLesen(code.replace(":aufdecken:", ":klassik:")), null);   // verändert: Prüfwert passt nicht
  assert.equal(K.codeLesen("irgendwas"), null);
});

test("Tagesrunde und Ergebnistext", () => {
  assert.equal(K.tagBerlin(new Date("2026-12-19T23:30:00Z")), "2026-12-20");   // in Berlin ist schon der 20.
  assert.equal(K.tagesStartwert("2026-12-20"), "tag-2026-12-20");
  const t = K.teilenText("Titel", [5000, 3200, 1600, 100, 4500], 5000);
  assert.equal(t.split("\n")[1], "🟩🟨🟧🟥🟩 14.400 von 25.000");
  assert.equal(K.rangTitel(23000, 25000), "Kartograf des Königs");
  assert.equal(K.rangTitel(2000, 25000), "Ortsfremder");
  assert.equal(K.laufzeit(34, 35), "19:50");
});

test("Wer wohnt hier: genau eine richtige unter vier Antworten", () => {
  const fs = K.runden("wer1", W, {gebiet: "welt", minEigene: 3}, 10);
  fs.forEach((f, i) => {
    const q = K.werFrage(K.zufall("wer1|" + i), W, f);
    assert.ok(q);
    assert.equal(q.optionen.length, 4);
    assert.equal(new Set(q.optionen).size, 4);
    assert.equal(q.optionen.filter(p => p === q.ziel).length, 1);
    const eigene = K.fenster(W, f.x0, f.y0, f.gr).filter(v => W.rows[v][1] === q.ziel).length;
    assert.ok(eigene >= 3);
  });
  assert.equal(K.ziffernVerdecken("W259 | 53:89:94"), "W••• | ••:••:••");
});

/* Die echte Datenbank liefert Zahlenschlüssel als Liste zurück: tipps {1: …} kommt als [null, …] an
   (gemessen 20.12.2026 gegen die Datenbank des Live-Duells). Der Stand muss damit weiterrechnen. */
test("Lobby: Stand mit Tipps als Liste, wie die Datenbank sie liefert", () => {
  const L = require("../site/staemmeguessr-live.js");
  let s = L.setzen(null, "/", {v: 1, host: {name: "A", seen: 1}, tipps: [null, {host: {x: 400, y: 500, p: 3000}}]});
  s = L.setzen(s, "/tipps/1/gast", {x: -1, y: -1, p: 0});
  s = L.flicken(s, "/host", {seen: 2});
  s = L.setzen(s, "/tipps/2/host", {x: 1, y: 2, p: 10});
  assert.equal(s.tipps[1].host.p, 3000);
  assert.equal(s.tipps[1].gast.x, -1);
  assert.equal(s.tipps[2].host.p, 10);
  assert.deepEqual(s.host, {name: "A", seen: 2});
  assert.equal(L.setzen(s, "/", null), null);
  L.setzeDb("https://beispiel.invalid/");
  assert.equal(new L.Raum("abcdefghijkl").url("tipps/1/host"), "https://beispiel.invalid/lobbys/abcdefghijkl/tipps/1/host.json");
  L.setzeDb("kein link");
  assert.equal(new L.Raum("abcdefghijkl").url(), "/lobbys/abcdefghijkl.json");
});

test("Wer wohnt hier: Stufen nach Punkten, nie unter 100.000", () => {
  const w = {spieler: Array.from({length: 200}, (_, i) => [i, "S" + i, 0, 5, (200 - i) * 50000, i + 1])};
  assert.equal(K.werGrenze(w, "leicht"), 151 * 50000);
  assert.equal(K.werGrenze(w, "mittel"), 101 * 50000);
  assert.equal(K.werGrenze(w, "schwer"), 100000);
  assert.equal(K.werGrenze({spieler: [[1, "a", 0, 1, 500, 1]]}, "leicht"), 100000);
  assert.equal(K.linkLesen("#" + K.linkBauen({modus: "wer", startwert: "abcd", stufe: "schwer"})).stufe, "schwer");
  assert.equal(K.linkLesen("#m=wer&s=abcd").stufe, "mittel");
  assert.ok(K.linkBauen({modus: "klassik", startwert: "abcd", stufe: "schwer"}).indexOf("w=") < 0);
  const grenze = Math.max(...W.spieler.map(s => s[4])) ;
  const fs = K.runden("wer2", W, {gebiet: "welt", minEigene: 3, minPunkte: 0, stufe: "schwer"}, 5);
  fs.forEach((f, i) => { const q = K.werFrage(K.zufall("wer2|" + i), W, f, 0); assert.ok(q); });
  assert.equal(K.werFrage(K.zufall("x"), W, fs[0], grenze + 1), null);
});
