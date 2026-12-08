/* Rechnet den Angriffsplaner im Hintergrund, damit die Seite bedienbar bleibt (Dennis 03.12.2026 18:18, 1c). Die Seite
   schickt die Adresse des Rechenkerns (angriff-core.js) mit, die Eingabe und einen Zufallswert; mehrere Worker rechnen
   verschiedene Zufallswerte gleichzeitig, die Seite nimmt den besten Plan. Nachricht {core, token, input, seed?},
   Antwort {token, seed, r, ms} oder {token, seed, error}. */
"use strict";
let geladen = null;
self.onmessage = e => {
  const m = e.data;
  try {
    if (geladen !== m.core) { importScripts(m.core); geladen = m.core; }
    const K = self.Angriff, t0 = Date.now();
    const input = m.seed != null ? Object.assign({}, m.input, {cfg: Object.assign({}, m.input.cfg, {seed: m.seed})}) : m.input;
    // gesamt: einmal auf dem besten Plan weiter bündeln (Dennis 08.12.2026 14:54)
    self.postMessage({token: m.token, seed: m.seed, r: m.gesamt ? K.gesamtBuendeln(input, m.gesamt) : K.plan(input), ms: Date.now() - t0});
  } catch (err) {
    self.postMessage({token: m.token, seed: m.seed, error: String((err && err.stack) || err)});
  }
};
