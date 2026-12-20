// Tests der Zusatzfunktionen: einfache Passwortsperre im Browser, ohne das echte Passwort.
// Seit 10.11.2026 (Dennis) liegt der Planer lesbar im Repo; zusatz.json enthält nur noch den Prüfwert.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const Z = require("../tools/zusatz_passwort.js");
const SITE = path.join(__dirname, "..", "site");

/** Schlüssel ableiten und Prüfwert lesen wie zusatzFreischalten() in app.js (WebCrypto). */
async function wieImBrowser(pw, z) {
  const {subtle} = require("crypto").webcrypto;
  const b = s => Buffer.from(s, "base64");
  const basis = await subtle.importKey("raw", Buffer.from(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt: b(z.salt), iterations: z.iter}, basis, 256);
  const key = await subtle.importKey("raw", bits, "AES-GCM", false, ["decrypt"]);
  try { return Buffer.from(await subtle.decrypt({name: "AES-GCM", iv: b(z.pruef.iv)}, key, b(z.pruef.ct))).toString("utf8"); }
  catch (e) { return null; }
}

test("Neues Passwort: der Browser erkennt das richtige und lehnt ein falsches ab", async () => {
  const z = Z.bauen("Testpasswort", 1000);
  assert.deepEqual(Object.keys(z).sort(), ["iter", "pruef", "salt", "v"]);
  assert.equal(await wieImBrowser("Testpasswort", z), Z.PRUEF);
  assert.equal(await wieImBrowser("Tippfehler", z), null);
  assert.notEqual(Z.bauen("Testpasswort", 1000).salt, z.salt, "jedes Mal neues Salz");
});

test("zusatz.json: nur Prüfwert, kein Chiffrat der Seite mehr", () => {
  const z = JSON.parse(fs.readFileSync(path.join(SITE, "zusatz.json"), "utf8"));
  assert.ok(z.salt && z.iter >= 100000 && z.pruef && z.pruef.iv && z.pruef.ct);
  assert.equal(z.seiten, undefined);
  assert.ok(fs.readFileSync(path.join(SITE, "app.js"), "utf8").includes('ZUSATZ_PRUEF = "' + Z.PRUEF + '"'));
});

test("angriff.html: Planer gesperrt, Skripte erst nach dem Freischalten", () => {
  const h = fs.readFileSync(path.join(SITE, "angriff.html"), "utf8");
  assert.match(h, /id="zusatz-sperre"/);
  assert.match(h, /<main class="wrap" id="planer" hidden>/);
  assert.ok(!/<script src="angriff-(core|seite)\.js">/.test(h), "kein direktes Laden vor der Prüfung");
  assert.match(h, /\["angriff-core\.js", "angriff-seite\.js"\]/);
  assert.match(h, /zusatzEntschluesseln\(z\.k, d\.pruef\) === ZUSATZ_PRUEF/);
  for (const f of ["angriff-core.js", "angriff-seite.js"]) assert.ok(fs.existsSync(path.join(SITE, f)), f);
});

test("aufstocken.html: Reiter „DS Ultimate Config“ (bis 14.11.2026 „Fakes aufstocken“) gesperrt wie der Planer, Skripte erst nach dem Freischalten", () => {
  const h = fs.readFileSync(path.join(SITE, "aufstocken.html"), "utf8");
  assert.match(h, /id="zusatz-sperre"/);
  assert.match(h, /<main class="wrap" id="seite" hidden>/);
  assert.ok(!/<script src="(angriff-core|aufstocken-seite)\.js">/.test(h), "kein direktes Laden vor der Prüfung");
  assert.match(h, /\["angriff-core\.js", "aufstocken-seite\.js"\]/);
  assert.match(h, /zusatzEntschluesseln\(z\.k, d\.pruef\) === ZUSATZ_PRUEF/);
  assert.ok(fs.existsSync(path.join(SITE, "aufstocken-seite.js")));
  assert.match(fs.readFileSync(path.join(SITE, "app.js"), "utf8"), /\["aufstocken\.html", "DS Ultimate Config", "aufstocken", true\]/);
});

test("deff.html: Reiter „Deffplaner“ (Dennis 14.11.2026 04:46) gesperrt wie der Planer, Skripte erst nach dem Freischalten", () => {
  const h = fs.readFileSync(path.join(SITE, "deff.html"), "utf8");
  assert.match(h, /id="zusatz-sperre"/);
  assert.match(h, /<main class="wrap" id="seite" hidden>/);
  assert.ok(!/<script src="(angriff-core|sortieren|booster-core|deff-core|deff-seite)\.js">/.test(h), "kein direktes Laden vor der Prüfung");
  assert.match(h, /\["angriff-core\.js", "sortieren\.js", "booster-core\.js", "deff-core\.js", "deff-seite\.js"\]/);
  assert.match(h, /zusatzEntschluesseln\(z\.k, d\.pruef\) === ZUSATZ_PRUEF/);
  for (const f of ["deff-core.js", "deff-seite.js"]) assert.ok(fs.existsSync(path.join(SITE, f)), f);
  assert.match(fs.readFileSync(path.join(SITE, "app.js"), "utf8"), /\["deff\.html", "Deffplaner", "deff", true\]/);
});

test("booster.html: Reiter „DS Ultimate Boosteranpasser“ (Dennis 07.12.2026) gesperrt wie der Planer, direkt hinter der DS Ultimate Config", () => {
  const h = fs.readFileSync(path.join(SITE, "booster.html"), "utf8");
  assert.match(h, /id="zusatz-sperre"/);
  assert.match(h, /<main class="wrap" id="seite" hidden>/);
  assert.ok(!/<script src="(angriff-core|booster-core|booster-seite)\.js">/.test(h), "kein direktes Laden vor der Prüfung");
  assert.match(h, /\["angriff-core\.js", "booster-core\.js", "booster-seite\.js"\]/);
  assert.match(h, /zusatzEntschluesseln\(z\.k, d\.pruef\) === ZUSATZ_PRUEF/);
  for (const f of ["booster-core.js", "booster-seite.js"]) assert.ok(fs.existsSync(path.join(SITE, f)), f);
  assert.match(fs.readFileSync(path.join(SITE, "app.js"), "utf8"),
    /\["aufstocken\.html", "DS Ultimate Config", "aufstocken", true\],\s*\["booster\.html", "DS Ultimate Boosteranpasser", "booster", true\]/);
});

test("namen.html: Reiter „Dorfnamen“ mit eigenem Passwort (Dennis 20.12.2026, vorher Zusatz-Passwort), Skripte erst nach dem Freischalten", () => {
  const h = fs.readFileSync(path.join(SITE, "namen.html"), "utf8");
  assert.match(h, /id="zusatz-sperre"/);
  assert.match(h, /<main class="wrap" id="seite" hidden>/);
  assert.ok(!/<script src="namen-(core|daten|seite)\.js">/.test(h), "kein direktes Laden vor der Prüfung");
  assert.match(h, /\["namen-core\.js", "namen-daten\.js", "namen-seite\.js"\]/);
  assert.match(h, /if \(!\(await privatGueltig\(\)\)\)/);               // eigenes Dorfnamen-Passwort, nicht das Zusatz-Passwort
  assert.ok(!/ZUSATZ_PRUEF/.test(h), "Zusatz-Passwort schaltet Dorfnamen nicht frei");
  for (const f of ["namen-core.js", "namen-daten.js", "namen-seite.js"]) assert.ok(fs.existsSync(path.join(SITE, f)), f);
  const app = fs.readFileSync(path.join(SITE, "app.js"), "utf8");
  assert.match(app, /\["namen\.html", "Dorfnamen", "namen", "privat"\]/);
  assert.match(app, /PRIVAT_PRUEF = "Karte259-privat"/);
});
