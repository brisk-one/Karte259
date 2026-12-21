/* Reiter „Deffpakete“ (Dennis 20.12.2026 18:43): Unterstützungs-Übersicht eines Spielers einfügen, je Zieldorf die Pakete zählen,
   die nach dem Adeln des Spielers zu ersetzen sind. Gerechnet wird in pakete-core.js; pakete.html lädt es erst nach dem Freischalten. */
const P = window.Pakete;
const SPEICHER = "k259-pakete";
let S = {text: "", eigeneZeigen: false, bereich: {}};
try { const d = JSON.parse(localStorage.getItem(SPEICHER) || "null"); if (d && typeof d === "object") S = Object.assign(S, d); } catch (e) { /* leer */ }
if (!S.bereich || typeof S.bereich !== "object") S.bereich = {};
const speichern = () => { try { localStorage.setItem(SPEICHER, JSON.stringify(S)); } catch (e) { /* ohne Speicher */ } };
const plural = (n, a, b) => nf.format(n) + " " + (n === 1 ? a : b);
const koord = t => t.x + "|" + t.y;

async function kopieren(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
  const m = el("span", ok ? "ap-note" : "ap-warn", ok ? " kopiert" : " Kopieren nicht möglich");
  btn.after(m); setTimeout(() => m.remove(), 2000);
}

function zeigen() {
  const r = P.lesen(S.text, S.bereich), drin = r.quellen.filter(q => q.drin).length, box = $("erg"), note = $("ein-note");
  const fremd = r.ziele.filter(z => !z.eigen), eigen = r.ziele.filter(z => z.eigen);
  note.className = S.text.trim() && !r.quellen.length ? "ap-warn" : "ap-note";
  note.textContent = !S.text.trim() ? "" : !r.quellen.length ? "Keine Dörfer erkannt. Ansicht „Unterstützungen“ der Truppenübersicht mit Strg+A kopieren." :
    plural(r.quellen.length, "Dorf", "Dörfer") + " des Spielers gelesen" + (drin < r.quellen.length ? ", davon " + nf.format(drin) + " im Bereich" : "") + ", " + plural(r.ziele.length, "unterstütztes Dorf", "unterstützte Dörfer") +
    (r.fehler.length ? "; " + plural(r.fehler.length, "Zeile", "Zeilen") + " nicht lesbar (" + r.fehler[0] + ")" : "") + ".";
  if (!r.ziele.length) { box.replaceChildren(el("p", "empty", "Erst die Übersicht einfügen.")); $("erg-hint").textContent = ""; return; }
  const summe = fremd.reduce((s, z) => s + z.pakete, 0);
  $("erg-hint").textContent = plural(fremd.length, "Zieldorf", "Zieldörfer") + ", " + plural(summe, "Paket", "Pakete");
  const sum = el("div", "df-sum");
  [[fremd.length, "Zieldörfer anderer Spieler"], [summe, "Pakete zu ersetzen"], [eigen.reduce((s, z) => s + z.pakete, 0), "Pakete in eigenen Dörfern (fallen beim Adeln mit)"]]
    .forEach(([n, t]) => { const d = el("div"); d.append(el("b", null, nf.format(n)), " " + t); sum.append(d); });
  const row = el("div", "ap-row");
  const kb = el("button", "tw", "Ziele und Pakete kopieren"); kb.type = "button";
  kb.title = "Je Zeile: Koordinaten, Pakete, Dorf, Besitzer (tab-getrennt)";
  kb.addEventListener("click", () => kopieren(P.liste(fremd), kb));
  const ek = el("label"), ei = el("input"); ei.type = "checkbox"; ei.checked = !!S.eigeneZeigen;
  ei.addEventListener("change", () => { S.eigeneZeigen = ei.checked; speichern(); zeigen(); });
  ek.append(ei, " eigene Dörfer des Spielers mit anzeigen");
  row.append(kb, ek);
  const liste = S.eigeneZeigen ? r.ziele : fremd;
  const t = el("table", "pk-tab"), kopf = el("tr");
  [["Ziel", ""], ["Dorf", ""], ["Besitzer", ""], ["Pakete", "r"], ["genau", "r"], ["Speer", "r"], ["Schwert", "r"], ["Bogen", "r"], ["Späher", "r"], ["aus Dörfern", "r"]]
    .forEach(([s, c]) => kopf.append(el("th", c || null, s)));
  const thead = el("thead"); thead.append(kopf);
  const tb = el("tbody");
  liste.forEach(z => {
    const tr = el("tr", z.eigen ? "pk-eigen" : null);
    const nm = el("td", "pk-name", z.name); nm.title = z.name;
    tr.append(el("td", null, koord(z.t)), nm, el("td", null, z.eigen ? "eigenes Dorf" : z.besitzer), el("td", "r pk", nf.format(z.pakete)),
      el("td", "r", z.anteil.toFixed(1).replace(".", ",")), el("td", "r", nf.format(z.truppen.spear)), el("td", "r", nf.format(z.truppen.sword)),
      el("td", "r", nf.format(z.truppen.archer)), el("td", "r", nf.format(z.truppen.spy)), el("td", "r", nf.format(z.von.length)));
    tb.append(tr);
  });
  t.append(thead, tb);
  const sc = el("div", "ap-scroll"); sc.append(t);
  box.replaceChildren(sum, row, sc, el("p", "ap-note", "„Pakete“ ist je Unterstützung auf ganze Pakete gerundet und dann je Ziel addiert, „genau“ der ungerundete Anteil. Eigene Dörfer des Spielers werden beim Adeln mitgenommen und zählen nicht zu den zu ersetzenden Paketen."));
}

let timer = null;
/* Bereichsfilter (Dennis 21.12.2026 11:42): nur Herkunftsdörfer des Spielers im Bereich zählen; leer = keine Grenze. */
function bereichFelder() {
  const box = $("bereich");
  box.replaceChildren(el("b", null, "Bereich der Herkunftsdörfer"), ...[["xMin", "X von"], ["xMax", "bis"], ["yMin", "Y von"], ["yMax", "bis"]].map(([k, lab]) => {
    const l = el("label", null, lab + " "), i = el("input", "df-in");
    i.type = "number"; i.min = 0; i.max = 999; i.placeholder = "offen"; i.value = S.bereich[k] != null ? S.bereich[k] : "";
    i.addEventListener("input", () => { S.bereich[k] = i.value; speichern(); clearTimeout(timer); timer = setTimeout(zeigen, 250); });
    l.append(i); return l;
  }));
  const w = el("button", "tw", "Bereich leeren"); w.type = "button";
  w.addEventListener("click", () => { S.bereich = {}; speichern(); bereichFelder(); zeigen(); });
  box.append(w);
}
$("ein").value = S.text;
$("ein").addEventListener("input", () => { S.text = $("ein").value; speichern(); clearTimeout(timer); timer = setTimeout(zeigen, 250); });
$("zusatz-sperren").addEventListener("click", () => { zusatzSperren(); location.href = "./"; });
bereichFelder();
zeigen();
