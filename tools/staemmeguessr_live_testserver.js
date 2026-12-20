/* Nachbau der REST-Schnittstelle einer Firebase Realtime Database für lokale Tests des Live-Duells im Staemmeguessr
   (Wunsch Dennis 20.12.2026). Kann nur, was staemmeguessr-live.js braucht: GET, PUT, PATCH auf <pfad>.json und Mitlesen
   per text/event-stream mit den Ereignissen put und patch. Kein Ersatz für die echten Regeln der Datenbank.
   Aufruf: node tools/staemmeguessr_live_testserver.js [Port, Standard 8766] */
const http = require("node:http");
let baum = null;
const hoerer = new Set();
const teile = p => p.replace(/\.json$/, "").split("/").filter(Boolean);
function holen(t) { let o = baum; for (const k of t) { if (o == null || typeof o !== "object") return null; o = o[k]; } return o === undefined ? null : o; }
function setzen(t, wert) {
  if (!t.length) { baum = wert; return; }
  if (baum == null || typeof baum !== "object") baum = {};
  let o = baum;
  for (let i = 0; i < t.length - 1; i++) { if (o[t[i]] == null || typeof o[t[i]] !== "object") o[t[i]] = {}; o = o[t[i]]; }
  if (wert === null) delete o[t[t.length - 1]]; else o[t[t.length - 1]] = wert;
}
function melden(art, t, daten) {
  for (const h of hoerer) {
    if (t.length < h.t.length ? !h.t.slice(0, t.length).every((k, i) => k === t[i]) : !h.t.every((k, i) => k === t[i])) continue;
    if (t.length < h.t.length) h.res.write("event: put\ndata: " + JSON.stringify({path: "/", data: holen(h.t)}) + "\n\n");
    else h.res.write("event: " + art + "\ndata: " + JSON.stringify({path: "/" + t.slice(h.t.length).join("/"), data: daten}) + "\n\n");
  }
}
http.createServer((req, res) => {
  const t = teile(new URL(req.url, "http://x").pathname);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  if (req.method === "GET" && (req.headers.accept || "").includes("text/event-stream")) {
    res.writeHead(200, {"Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive"});
    res.write("event: put\ndata: " + JSON.stringify({path: "/", data: holen(t)}) + "\n\n");
    const h = {t, res};
    hoerer.add(h);
    req.on("close", () => hoerer.delete(h));
    return;
  }
  if (req.method === "GET") { res.writeHead(200, {"Content-Type": "application/json"}); res.end(JSON.stringify(holen(t))); return; }
  let text = "";
  req.on("data", c => { text += c; });
  req.on("end", () => {
    let wert;
    try { wert = JSON.parse(text || "null"); } catch (e) { res.writeHead(400); res.end("{}"); return; }
    if (req.method === "PUT") { setzen(t, wert); melden("put", t, wert); }
    else if (req.method === "PATCH") { Object.keys(wert || {}).forEach(k => setzen(t.concat(k), wert[k])); melden("patch", t, wert); }
    else if (req.method === "DELETE") { setzen(t, null); melden("put", t, null); }
    res.writeHead(200, {"Content-Type": "application/json"}); res.end(JSON.stringify(wert));
  });
}).listen(+process.argv[2] || 8766, "127.0.0.1", () => console.log("Testserver bereit"));
