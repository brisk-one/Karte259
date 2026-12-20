/* Stämmeguessr, Lobby (Wunsch Dennis 20.12.2026 03:36 und 03:53): bis zu 20 Browser teilen sich einen Raum in einer
   Firebase Realtime Database. Die Seite spricht nur die offene REST-Schnittstelle: Schreiben per fetch (PUT, PATCH,
   DELETE), Mitlesen per EventSource. Es wird kein fremdes Skript geladen, und die Verbindung entsteht erst, wenn
   jemand eine Lobby eröffnet oder einer beitritt.

   Die Adresse der Datenbank steht in staemmeguessr-live.json ({"db": "https://…"}). Ohne Adresse gibt es keine Lobby.

   Aufbau eines Raums unter lobbys/<id> (id: 12 Zeichen a bis z und 0 bis 9, wirkt als Schlüssel zum Raum):
     v: 2, erstellt, D (Diagonale der bewohnten Fläche beim Gastgeber, damit alle gleich rechnen),
     cfg: {z: Zeitlimit, g: Gebiet, a: Stamm, k: Weltkarte},
     host: Kennung des Gastgebers,
     spieler: {<kennung>: {name, seen}}        Kennung: p und 7 Zeichen, je Browser neu gewürfelt
     runde: {n, x0, y0}                        wer das Spiel leitet, startet jede Runde mit dem Ausschnitt
     tipps: {<n>: {<kennung>: {x, y, p}}}      x und y in Feldern, −1 ohne Tipp; p = Punkte
     ende: true */
(function (root) {
"use strict";

let DB = "";
function setzeDb(u) { DB = /^https?:\/\/[^\s"'<>]+$/.test(String(u || "")) ? String(u).replace(/\/+$/, "") : ""; }
function verfuegbar() { return !!DB && typeof EventSource !== "undefined" && typeof fetch !== "undefined"; }
function neueKennung() { return "p" + neueId().slice(0, 7); }
function neueId() {
  const z = "abcdefghijklmnopqrstuvwxyz0123456789", a = new Uint8Array(12);
  (root.crypto || require("node:crypto").webcrypto).getRandomValues(a);
  return Array.from(a, b => z[b % 36]).join("");
}
/* Wert an einem Pfad setzen, wie die Datenbank es meldet: "/" ersetzt alles, null löscht. Liefert den neuen Stand. */
function setzen(stand, pfad, wert) {
  const teile = String(pfad || "/").split("/").filter(Boolean);
  if (!teile.length) return wert;
  const neu = stand && typeof stand === "object" ? stand : {};
  let o = neu;
  for (let i = 0; i < teile.length - 1; i++) {
    if (!o[teile[i]] || typeof o[teile[i]] !== "object") o[teile[i]] = {};
    o = o[teile[i]];
  }
  if (wert === null) delete o[teile[teile.length - 1]]; else o[teile[teile.length - 1]] = wert;
  return neu;
}
function flicken(stand, pfad, werte) {
  let neu = stand;
  Object.keys(werte || {}).forEach(k => { neu = setzen(neu, String(pfad || "/").replace(/\/+$/, "") + "/" + k, werte[k]); });
  return neu;
}

class Raum {
  constructor(id) { this.id = id; this.daten = null; this.hoerer = []; this.es = null; }
  url(p) { return DB + "/lobbys/" + this.id + (p ? "/" + p : "") + ".json"; }
  /* Mitlesen. Erfüllt sich mit dem ersten Stand (null, wenn es den Raum nicht gibt). Danach verbindet der Browser
     nach einer Unterbrechung selbst neu und bekommt wieder den ganzen Stand. */
  verbinden() {
    return new Promise((ok, nein) => {
      const es = new EventSource(this.url());
      let erst = true;
      const anwenden = (e, patch) => {
        let m;
        try { m = JSON.parse(e.data); } catch (f) { return; }
        if (!m) return;
        this.daten = patch ? flicken(this.daten, m.path, m.data) : setzen(this.daten, m.path, m.data);
        if (erst) { erst = false; ok(this.daten); }
        this.hoerer.forEach(h => h(this.daten));
      };
      es.addEventListener("put", e => anwenden(e, false));
      es.addEventListener("patch", e => anwenden(e, true));
      es.onerror = () => { if (erst) { erst = false; es.close(); nein(new Error("keine Verbindung")); } };
      this.es = es;
    });
  }
  async senden(methode, p, wert) {
    const r = await fetch(this.url(p), {method: methode, headers: {"Content-Type": "application/json"}, body: JSON.stringify(wert)});
    if (!r.ok) throw new Error("HTTP " + r.status);
  }
  schreiben(p, wert) { return this.senden("PUT", p, wert); }
  loeschen(p) { return fetch(this.url(p), {method: "DELETE", keepalive: true}).catch(() => {}); }
  ergaenzen(p, wert) { return this.senden("PATCH", p, wert); }
  bei(h) { this.hoerer.push(h); }
  schliessen() { if (this.es) this.es.close(); this.es = null; this.hoerer = []; }
}

const api = {setzeDb, verfuegbar, neueId, neueKennung, setzen, flicken, Raum};
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.StaemmeguessrLive = api;
})(typeof window !== "undefined" ? window : globalThis);
