/* Reiter „AG-Planer“ (Dennis 18.12.2026 04:52): Ziele und Truppenübersicht einfügen, AGs einzeln oder als 2er-/4er-Train,
   Export für DS-Ultimate nach Abschickzeit. Gerechnet wird in ag-core.js. Aufbau wie der Deffplaner (deff-seite.js),
   ag.html lädt es erst nach dem Freischalten. */
const K = window.Angriff, So = window.Sortieren, A = window.AG;
const SPEICHER = "k259-ag";
const EINHEIT = {spear: "Speer", sword: "Schwert", axe: "Axt", archer: "Bogen", spy: "Späher", light: "LKav", marcher: "BBogen",
                 heavy: "SKav", ram: "Ramme", catapult: "Katapult", knight: "Paladin", snob: "AG"};
const MODI = [["einzeln", "Einzeln", "jedes AG eines Dorfs auf ein anderes Ziel"], ["zug2", "2er-Train", "je 2 AGs eines Dorfs zusammen"],
              ["zug4", "4er-Train", "je 4 AGs eines Dorfs zusammen"]];
const CFG = [["agsJeZiel", "AGs je Ziel"], ["begleitAxt", "Begleitschutz je AG (Äxte, ersatzweise halb so viele LKav oder SKav)"], ["abstandMs", "Abstand der AGs (ms)"], ["nachOffMs", "AG nach letzter Off (ms)"], ["vorlaufMin", "Vorlauf (Minuten)"]];
let S = {fremd: [], bereich: {}, sortierung: "x", dorfseiten: [], befehle: "", ziele: "", ankunft: "", seiten: "", keinOff: [], truppen: "", cfg: {modus: "zug4"}};
let P = null, pIdx = {}, V = null, IDS = null, W = null, SPALTEN, WELT = "de259";
const byXY = new Map();
let ERG = null;

function laden() {
  try {
    const d = JSON.parse(localStorage.getItem(SPEICHER) || "null");
    if (d && typeof d === "object") S = Object.assign(S, d, {cfg: Object.assign({modus: "zug4"}, d.cfg)});
  } catch (e) { /* Speicher gesperrt oder kaputt: leer */ }
  if (typeof S.seiten !== "string") S.seiten = "";
  if (typeof S.befehle !== "string") S.befehle = "";
  if (!Array.isArray(S.dorfseiten)) S.dorfseiten = [];
  if (!S.bereich || typeof S.bereich !== "object") S.bereich = {};
  if (!Array.isArray(S.fremd)) S.fremd = [];
  if (S.seiten.trim()) {          // altes Dorfseiten-Feld übernehmen; stand dort die Befehlsübersicht, kommt sie ins Befehlsfeld
    const alt = A.leseDorfseiten(S.seiten);
    if (alt.length) dorfDazu(alt); else if (!S.befehle.trim()) S.befehle = S.seiten;
    S.seiten = "";
  }
  if (!Array.isArray(S.keinOff)) S.keinOff = [];
}
/** Gelesene Dorfseiten übernehmen; eine neue Seite zum selben Ziel ersetzt die alte. */
function dorfDazu(seiten) {
  const neu = new Set(seiten.map(x => koord(x.t)));
  S.dorfseiten = S.dorfseiten.filter(x => !neu.has(koord(x.t))).concat(seiten);
}
function speichern() { try { localStorage.setItem(SPEICHER, JSON.stringify(S)); } catch (e) { /* ohne Speicher */ } }
const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
const koord = d => d.x + "|" + d.y;
const zeit = ms => { const t = K.fmtZeit(ms, true); return t.slice(0, 6) + " " + t.slice(11); };
const spielerName = p => p >= 0 && P && P.rows[p] ? P.rows[p][pIdx.name] : "Barbaren";
const zielText = t => { const i = byXY.get(t.x * 1000 + t.y); return koord(t) + (i != null ? " (" + spielerName(V.rows[i][1]) + ")" : ""); };
const idVon = (x, y) => { const i = byXY.get(x * 1000 + y); return i != null && IDS ? IDS[i] : null; };
const truppen = u => K.UNITS.filter(x => x !== "snob" && u[x] > 0).map(x => nf.format(u[x]) + " " + EINHEIT[x]).join(", ");

async function kopieren(text, btn, n) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
    ta.remove();
  }
  const m = el("span", "ap-done", ok ? " kopiert (" + n + " Befehle)" : " Kopieren nicht möglich");
  btn.after(m);
  setTimeout(() => m.remove(), 2500);
}
function herunterladen(text, name) {
  const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
  const a = el("a"); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function tabelle(kopf, zeilen) {
  const t = el("table", "df-tab"), th = el("tr"), tb = el("tbody");
  kopf.forEach(k => th.append(el("th", null, k)));
  zeilen.forEach(({zellen, cls}) => {
    const tr = el("tr", cls || null);
    zellen.forEach(c => { const td = el("td"); if (c instanceof Node) td.append(c); else td.textContent = c; tr.append(td); });
    tb.append(tr);
  });
  const kp = el("thead"); kp.append(th); t.append(kp, tb);
  const d = el("div", "ap-scroll"); d.append(t);
  return d;
}

/* ---------- Bereich und Sortierung (Dennis 18.12.2026 05:44) ----------
   Grenzen für X und Y (von/bis, leer = offen): nur Ziele im Bereich kommen aus den laufenden Befehlen in den Plan. */
const GRENZE = [["xMin", "X von"], ["xMax", "bis"], ["yMin", "Y von"], ["yMax", "bis"]];
const grenze = k => { const v = S.bereich[k]; return v === "" || v == null || !Number.isFinite(+v) ? null : +v; };
const imBereich = s => {
  const [a, b, c, d] = ["xMin", "xMax", "yMin", "yMax"].map(grenze);
  return (a == null || s.t.x >= a) && (b == null || s.t.x <= b) && (c == null || s.t.y >= c) && (d == null || s.t.y <= d);
};
const letzte = s => s.befehle.length ? s.befehle[s.befehle.length - 1].arrivalMs : 0;
const SORT = {x: (a, b) => a.t.x - b.t.x || a.t.y - b.t.y, y: (a, b) => a.t.y - b.t.y || a.t.x - b.t.x,
              offs: (a, b) => b.befehle.length - a.befehle.length || a.t.x - b.t.x, zeit: (a, b) => letzte(a) - letzte(b)};
function bereichFelder() {
  const box = $("bereich");
  box.replaceChildren(el("b", null, "Bereich"), ...GRENZE.map(([k, lab]) => {
    const l = el("label", null, lab + " "), i = el("input", "df-in");
    i.type = "number"; i.min = 0; i.max = 999; i.placeholder = "offen"; i.style.width = "5.5em"; i.value = S.bereich[k] != null ? S.bereich[k] : "";
    i.addEventListener("input", () => { S.bereich[k] = i.value; speichern(); spaeter(() => { rechnen(); zeigen(); }); });
    l.append(i); return l;
  }));
  const l = el("label", null, "Sortierung "), sel = el("select");
  [["x", "nach X"], ["y", "nach Y"], ["offs", "meiste Offs zuerst"], ["zeit", "nach letzter Off"]].forEach(([v, t]) => sel.append(new Option(t, v)));
  sel.value = SORT[S.sortierung] ? S.sortierung : "x";
  sel.addEventListener("change", () => { S.sortierung = sel.value; speichern(); rechnen(); zeigen(); });
  l.append(sel);
  const w = el("button", "tw", "Bereich leeren"); w.type = "button";
  w.addEventListener("click", () => { S.bereich = {}; speichern(); bereichFelder(); rechnen(); zeigen(); });
  box.append(l, w, el("span", "ap-note", "", ));
  box.lastChild.id = "bereich-note";
}

/* ---------- Rechnen ---------- */
function rechnen() {
  const now = Date.now(), ank = A.parseZeit(S.ankunft, now);
  const z = A.leseZiele(S.ziele, ank, now), bef = S.befehle.trim() ? K.parseBefehle(S.befehle, now, SPALTEN) : {befehle: [], fehler: []};
  // andere Spieler (Dennis 18.12.2026 05:50): ihre Befehlsübersichten zählen wie die eigene
  const fremd = S.fremd.map(f => K.parseBefehle(f.text, now, SPALTEN).befehle.map(b => Object.assign({}, b, {von: Object.assign({}, b.von, {name: f.name})})));
  const alle = A.seitenZusammen(A.seitenAusBefehle(bef.befehle), ...fremd.map(A.seitenAusBefehle), A.leseDorfseiten(S.befehle, now), S.dorfseiten);
  const seiten = alle.filter(imBereich).sort(SORT[S.sortierung] || SORT.x);
  z.ziele = A.zieleMitOffs(z.ziele, seiten, S.keinOff, S.cfg);
  const tr = S.truppen.trim() ? So.leseDorfTruppen(S.truppen, SPALTEN) : {villages: [], errors: [], warnings: []};
  const plan = z.ziele.some(x => x.ankunft != null) && tr.villages.length ? A.planen({ziele: z.ziele, villages: tr.villages, world: W, now, cfg: S.cfg}) : null;
  ERG = {now, ank, z, seiten, alle, bef, fremd, tr, plan, quellen: A.agDoerfer(tr.villages)};
}

/* ---------- Anzeige ---------- */
function zeigen() {
  const e = ERG, c = A.einstellungen(S.cfg);
  $("modi").querySelectorAll(".ag-modus").forEach(b => b.classList.toggle("an", b.dataset.m === c.modus));
  const zn = $("ziele-note"), ohne = e.z.ziele.filter(x => x.ankunft == null).length;
  zn.className = e.z.fehler.length || ohne || (S.ankunft.trim() && e.ank == null) ? "ap-warn" : "ap-note";
  zn.textContent = (S.ankunft.trim() && e.ank == null ? "Ankunft nicht erkannt (Format 20.12.2026 20:00:00:000). " : "") +
    (S.ziele.trim() ? plural(e.z.ziele.length, "Ziel", "Ziele") + " gelesen" + (ohne ? ", " + ohne + " ohne Ankunft" : "") +
    (e.z.fehler.length ? "; nicht gelesen: " + e.z.fehler.join(", ") : "") + "." : "");
  const bn = $("bef-note");
  bn.className = S.befehle.trim() && !e.alle.length ? "ap-warn" : "ap-note";
  bn.textContent = S.befehle.trim() ? plural(e.alle.reduce((n, x) => n + x.befehle.length, 0), "laufender Angriff", "laufende Angriffe") + " gelesen, " + plural(e.alle.length, "Ziel", "Ziele") +
    " (Offs unten abwählbar)" + (e.bef.fehler.length && !A.leseDorfseiten(S.befehle, e.now).length ? ". " + plural(e.bef.fehler.length, "Zeile", "Zeilen") + " nicht gelesen (" + e.bef.fehler[0] + ")" : "") + "." : "";
  const raus = e.alle.length - e.seiten.length;
  $("bereich-note").textContent = e.alle.length ? e.seiten.length + " von " + plural(e.alle.length, "Ziel", "Zielen") + " im Bereich" + (raus ? ", " + raus + " ausgeblendet und nicht im Plan" : "") + "." : "";
  const wer = $("upd-wer"), vorher = wer.value;          // Auswahl „Befehlsübersicht von“: ich, andere Spieler, neuer Spieler
  wer.replaceChildren(new Option("mir", ""), ...S.fremd.map(f => new Option(f.name, f.name)), new Option("neuer Spieler …", "\u0000neu"));
  wer.value = [...wer.options].some(o => o.value === vorher) ? vorher : "";
  $("upd-name-l").hidden = wer.value !== "\u0000neu";
  $("fremd-liste").replaceChildren(...S.fremd.map((f, i) => {
    const c = el("span", "df-chip an"), w = el("button", "tw", "entfernen"); w.type = "button";
    w.addEventListener("click", () => { S.fremd.splice(i, 1); speichern(); rechnen(); zeigen(); });
    c.append(el("span", null, f.name + ": " + plural(e.fremd[i].length, "Angriff", "Angriffe")), w);
    return c;
  }));
  zeigenSeiten();
  const tn = $("tr-note");
  tn.className = e.tr.errors.length ? "ap-warn" : "ap-note";
  tn.textContent = S.truppen.trim() ? (e.tr.errors.length ? e.tr.errors.join(" ") + " " : "") + plural(e.tr.villages.length, "Dorf", "Dörfer") + " gelesen, " +
    plural(e.quellen.length, "Dorf", "Dörfer") + " mit AGs, zusammen " + plural(e.quellen.reduce((s, q) => s + q.ags, 0), "AG", "AGs") + "." : "";
  const n = A.MODI[c.modus];
  $("cfg-note").textContent = "Je Ziel " + plural(c.agsJeZiel, "AG", "AGs") + (n > 1 ? " in " + plural(Math.ceil(c.agsJeZiel / n), n + "er-Train", n + "er-Trains") + " aus verschiedenen Dörfern" : " aus verschiedenen Dörfern") +
    ", die nächsten Dörfer zuerst. Die AGs eines Ziels kommen nacheinander im Abstand von " + c.abstandMs + " ms an, jedes mit " + nf.format(c.begleitAxt) + " Äxten Begleitschutz, ersatzweise " + nf.format(Math.ceil(c.begleitAxt / 2)) + " LKav oder SKav, nie Speer oder Schwert. Abschick frühestens jetzt plus Vorlauf.";
  zeigenPlan();
}
/** Dorfseiten: je Ziel die laufenden Angriffe als Häkchen „Off“ (Standard an). */
function zeigenSeiten() {
  const e = ERG, aus = new Set(S.keinOff);
  $("seiten-liste").replaceChildren(...e.seiten.map(s => {
    const box = el("div", "ag-seite"), offs = s.befehle.filter(b => !aus.has(A.befehlKey(s.t, b)));
    const ds = S.dorfseiten.find(x => koord(x.t) === koord(s.t));
    box.append(el("b", null, zielText(s.t) + (ds ? " · mit Dorfseite" : "") + " · " + (offs.length ? "AG ab " + zeit(Math.max(...offs.map(b => b.arrivalMs)) + A.einstellungen(S.cfg).nachOffMs) : "keine Off markiert")));
    const chips = el("div", "df-chips");
    s.befehle.forEach(b => {
      if (b.ag) {          // laufendes AG: zählt fürs Ziel, keine Off
        const c = el("span", "df-chip an"); c.append(el("span", null, "AG ×" + b.ag + " " + zeit(b.arrivalMs)), el("small", null, b.von || ""));
        chips.append(c); return;
      }
      const k = A.befehlKey(s.t, b), c = el("label", "df-chip" + (aus.has(k) ? "" : " an")), i = el("input");
      i.type = "checkbox"; i.checked = !aus.has(k);
      i.addEventListener("change", () => { const st = new Set(S.keinOff); i.checked ? st.delete(k) : st.add(k); S.keinOff = [...st]; speichern(); rechnen(); zeigen(); });
      c.append(i, el("span", null, "Off " + zeit(b.arrivalMs)), el("small", null, b.von || ""));
      chips.append(c);
    });
    if (!s.befehle.length) chips.append(el("span", "ap-note", "keine laufenden Angriffe"));
    box.append(chips);
    if (ds) {
      const w = el("button", "tw", "Dorfseite entfernen"); w.type = "button";
      w.addEventListener("click", () => { S.dorfseiten = S.dorfseiten.filter(x => x !== ds); speichern(); rechnen(); zeigen(); });
      const r = el("div", "ap-row"); r.append(w); box.append(r);
    }
    return box;
  }));
}
function zeigenPlan() {
  const box = $("plan"), e = ERG, p = e.plan;
  if (!p) {
    box.replaceChildren(el("p", "empty", !e.z.ziele.length ? "Erst laufende Befehle (Abschnitt 2) oder Ziele mit Ankunft (Abschnitt 3) eintragen." : e.ank == null && !e.z.ziele.some(x => x.eigen) ? "Erst eine Ankunft eintragen (Abschnitt 3)." : "Erst die Truppenübersicht einfügen (Abschnitt 4)."));
    $("plan-hint").textContent = "";
    return;
  }
  $("plan-hint").textContent = "gerechnet " + hmf.format(new Date(e.now)) + " Uhr, " + MODI.find(m => m[0] === p.c.modus)[1];
  const teile = [], sum = el("div", "df-sum");
  [[p.ziele.length, "Ziele"], [p.befehle.length, "AG-Befehle"], [p.ziele.filter(z => z.erreicht).length + " von " + p.ziele.length, "voll belegt"]]
    .forEach(([n, t]) => { const d = el("div"); d.append(el("b", null, String(n)), " " + t); sum.append(d); });
  teile.push(sum);
  const knapp = p.ziele.filter(z => !z.erreicht);
  if (knapp.length) {
    const f = el("div", "df-fehlt");
    f.append(el("h3", null, plural(knapp.length, "Ziel bleibt", "Ziele bleiben") + " ohne AGs (zu wenige erreichbar)"));
    knapp.forEach(z => f.append(el("p", null, zielText(z.t) + " (" + plural(z.offs, "Off", "Offs") + "): " + (z.kandidaten.length ? "nicht belegt, " + (z.zuWenig ? "nur noch " + plural(z.kandidaten.filter(d => d.frei > 0).length, "Train", "Trains") + " frei erreichbar, gebraucht " + p.zuegeJe : z.ags + " von " + p.c.agsJeZiel + " AGs") : "kein Dorf mit AGs erreicht es rechtzeitig") + " (Ankunft " + zeit(z.ankunft) + ")")));
    teile.push(f);
  }
  teile.push(exportZeile(p), el("p", "ap-note", "In DS-Ultimate einen Angriffsplan für Welt 259 öffnen, „Import DS-Ultimate“ (JSON) oder „Import Workbench“ (Zeilen) wählen, einfügen. Symbol: AG. Abschickzeiten, die schon vorbei sind (durchgestrichen), kommen nicht mit."));
  teile.push(el("h3", null, "Je Ziel"));
  teile.push(tabelle(["Ziel", "Ankunft", "AGs", "Herkunft"], p.ziele.map(z => ({cls: z.erreicht ? null : "warn", zellen: [
    zielText(z.t), zeit(z.ankunft) + (z.offs ? " (nach " + plural(z.offs, "Off", "Offs") + ")" : ""), (z.laufend ? z.laufend + " laufend + " : "") + z.ags + (z.laufend ? " neu" : "") + (z.spam ? " (" + z.spam + " Spam)" : "") + " von " + p.c.agsJeZiel, z.zuege.map(zg => koord(zg[0].von) + " " + (zg[0].von.name || "") + (zg.length > 1 ? " (" + zg.length + "er)" : "")).join("; ") || "–"]}))));
  teile.push(el("h3", null, "Alle AGs nach Abschickzeit"), exportZeile(p));
  teile.push(tabelle(["Abschick", "Herkunft", "Ziel", "Train", "Begleitschutz", "Ankunft"], p.befehle.map(b => ({cls: b.sendMs < Date.now() ? "vorbei" : null, zellen: [
    zeit(b.sendMs), koord(b.von) + " " + (b.von.name || ""), zielText(b.nach), p.n > 1 ? "AG " + b.nr + " von " + p.n : "einzeln",
    (truppen(b.units) || "ohne") + (b.split ? " (Off geteilt)" : "") + (b.knapp ? " (zu wenig Truppen im Dorf)" : ""), zeit(b.arrivalMs)]}))));
  const rest = p.doerfer.filter(d => d.frei > 0 || d.rest > 0);
  if (rest.length) teile.push(el("p", "ap-note", "AGs, die im Dorf bleiben: " + rest.map(d => koord(d) + " " + d.name + " (" + (d.frei * p.n + d.rest) + ")").join(", ") + "."));
  box.replaceChildren(...teile);
}
function exportZeile(p) {
  const offen = () => p.befehle.filter(b => b.sendMs > Date.now());
  const meta = () => ({title: "AGs " + K.fmtZeit(ERG.now).slice(0, 6), world: WELT});
  const row = el("div", "ap-row"), n = offen().length;
  const knopf = (t, f) => { const b = el("button", "tw", t); b.type = "button"; b.addEventListener("click", () => f(b)); row.append(b); };
  knopf("Für DS-Ultimate kopieren (" + n + ")", b => { const ex = A.exportDSU(offen(), idVon, meta()); kopieren(ex.text, b, ex.n); });
  knopf("als Workbench-Zeilen kopieren", b => { const ex = A.exportWB(offen(), idVon); kopieren(ex.text, b, ex.n); });
  knopf("als Datei", () => herunterladen(A.exportDSU(offen(), idVon, meta()).text, "ags_" + K.fmtZeit(ERG.now).slice(0, 5).replace(".", "-") + ".json"));
  knopf("Neu laden und rechnen", () => { speichern(); location.replace(location.pathname + "?neu=" + Date.now()); });   // Seite und Skripte frisch, Eingaben bleiben im Browser
  const weg = p.befehle.length - n, fehlt = A.exportDSU(offen(), idVon, {}).fehlt.length;
  if (weg || fehlt) row.append(el("span", "ap-note", (weg ? plural(weg, "Abschickzeit", "Abschickzeiten") + " schon vorbei, nicht im Export" : "") +
    (weg && fehlt ? "; " : "") + (fehlt ? plural(fehlt, "Befehl", "Befehle") + " ohne Dorf-ID in den Weltdaten" : "") + "."));
  return row;
}

/* ---------- Bedienung ---------- */
let timer = null;
function spaeter(f) { clearTimeout(timer); timer = setTimeout(f, 250); }
function felder() {
  $("bef").value = S.befehle;
  bereichFelder(); $("ziele").value = S.ziele; $("ankunft").value = S.ankunft; $("tr").value = S.truppen;
  $("modi").replaceChildren(...MODI.map(([m, t, s]) => {
    const b = el("button", "ag-modus"); b.type = "button"; b.dataset.m = m;
    b.append(el("b", null, t), el("small", null, s));
    b.addEventListener("click", () => { S.cfg.modus = m; speichern(); rechnen(); zeigen(); });
    return b;
  }));
  const c = A.einstellungen(S.cfg);
  $("cfg").replaceChildren(...CFG.map(([k, lab]) => {
    const l = el("label", null, lab + " ");
    const i = el("input", "df-in"); i.type = "number"; i.min = A.GRENZEN[k][0]; i.max = A.GRENZEN[k][1]; i.value = c[k];
    i.addEventListener("change", () => { S.cfg[k] = i.value; speichern(); rechnen(); zeigen(); });
    l.append(i);
    return l;
  }), (() => {          // Off-Truppen gleichmäßig auf die AGs (Dennis 18.12.2026 05:59)
    const l = el("label", null), i = el("input"); i.type = "checkbox"; i.checked = !!S.cfg.offSplit;
    i.addEventListener("change", () => { S.cfg.offSplit = i.checked; speichern(); rechnen(); zeigen(); });
    l.append(i, " Off-Truppen gleichmäßig auf die AGs verteilen (Deff-Dörfer: nur SKav)");
    return l;
  })(), (() => {        // AG-Spam (Dennis 18.12.2026 06:10)
    const l = el("label", null), i = el("input"), m = el("input", "df-in"); i.type = "checkbox"; i.checked = !!S.cfg.spam;
    m.type = "number"; m.min = A.GRENZEN.spamMax[0]; m.max = A.GRENZEN.spamMax[1]; m.value = c.spamMax; m.style.width = "4em";
    i.addEventListener("change", () => { S.cfg.spam = i.checked; speichern(); rechnen(); zeigen(); });
    m.addEventListener("change", () => { S.cfg.spamMax = m.value; speichern(); rechnen(); zeigen(); });
    l.append(i, " AG-Spam: alle übrigen AGs so früh wie möglich hinter die letzte Off, bis ", m, " AGs je Ziel");
    return l;
  })());
}
[["bef", "befehle"], ["ziele", "ziele"], ["ankunft", "ankunft"], ["tr", "truppen"]].forEach(([id, k]) => $(id).addEventListener("input", () => {
  S[k] = $(id).value; speichern(); spaeter(() => { rechnen(); zeigen(); });
}));
$("upd-wer").addEventListener("change", () => { $("upd-name-l").hidden = $("upd-wer").value !== "\u0000neu"; });
$("upd-los").addEventListener("click", () => {          // Plan aktualisieren (Dennis 18.12.2026 07:18): neue Stände ersetzen die alten
  const b = $("upd-bef").value, t = $("upd-tr").value, n = $("upd-note");
  if (!b.trim() && !t.trim()) { n.className = "ap-warn"; n.textContent = "Erst Befehls- oder Truppenübersicht einfügen."; return; }
  const wer = $("upd-wer").value, name = wer === "\u0000neu" ? $("upd-name").value.trim() : wer;
  if (b.trim() && wer === "\u0000neu" && !name) { n.className = "ap-warn"; n.textContent = "Für einen neuen Spieler einen Namen eintragen."; return; }
  if (b.trim()) {
    if (wer === "") S.befehle = b;
    else S.fremd = S.fremd.filter(f => f.name !== name).concat({name, text: b});   // anderer Spieler: seine Übersicht ersetzen oder neu
  }
  if (t.trim()) S.truppen = t;
  speichern(); $("upd-bef").value = ""; $("upd-tr").value = ""; $("bef").value = S.befehle; $("tr").value = S.truppen;
  $("upd-name").value = "";
  rechnen(); zeigen();
  const p = ERG.plan;
  n.className = "ap-done";
  n.textContent = "Aktualisiert " + hmf.format(new Date()) + " Uhr: " + [b.trim() && (wer === "" ? "deine Befehle" : "Befehle von " + name), t.trim() && "Truppen"].filter(Boolean).join(" und ") + " ersetzt" +
    (p ? "; " + plural(p.ziele.reduce((x, z) => x + z.laufend, 0), "AG läuft", "AGs laufen") + ", " + plural(p.befehle.length, "AG", "AGs") + " neu verplant." : ".");
});
$("fremd-dazu").addEventListener("click", () => {
  const text = $("fremd").value, name = $("fremd-name").value.trim() || "Spieler " + (S.fremd.length + 1), n = $("fremd-note");
  const anz = text.trim() ? K.parseBefehle(text, Date.now(), SPALTEN).befehle.length : 0;
  n.className = anz ? "ap-done" : "ap-warn";
  if (!anz) { n.textContent = "Keine laufenden Angriffe erkannt."; return; }
  S.fremd = S.fremd.filter(f => f.name !== name).concat({name, text});   // gleicher Name: ersetzt die alte Übersicht
  speichern(); $("fremd").value = ""; $("fremd-name").value = "";
  rechnen(); zeigen();
  n.textContent = name + ": " + plural(anz, "Angriff", "Angriffe") + " übernommen, Plan neu gerechnet.";
});
$("dorf-dazu").addEventListener("click", () => {
  const seiten = A.leseDorfseiten($("dorf").value), n = $("dorf-note");
  n.className = seiten.length ? "ap-done" : "ap-warn";
  if (!seiten.length) { n.textContent = "Keine Dorfseite erkannt (Zeile „Koordinaten:“ fehlt)."; return; }
  dorfDazu(seiten); speichern(); $("dorf").value = "";
  rechnen(); zeigen();
  n.textContent = seiten.map(x => koord(x.t) + ": " + plural(x.befehle.length, "laufender Angriff", "laufende Angriffe")).join("; ") + ", Plan neu gerechnet.";
});
$("zusatz-sperren").addEventListener("click", () => { zusatzSperren(); location.href = "./"; });

/* ---------- Start ---------- */
(async function () {
  laden();
  felder();
  $("plan").replaceChildren(el("p", "empty", "Lade Weltdaten …"));
  const lade = n => loadData(n).catch(() => null);
  const [players, villages, ids, units, angriff] = await Promise.all(["players", "villages", "dorf_ids", "units", "angriff"].map(lade));
  if (!players || !villages) { $("plan").replaceChildren(el("p", "ap-warn", "Weltdaten nicht verfügbar.")); return; }
  P = players; V = villages;
  pIdx = Object.fromEntries(P.fields.map((f, i) => [f, i]));
  IDS = ids && ids.ids && ids.ids.length === V.rows.length ? ids.ids : null;
  V.rows.forEach((r, i) => byXY.set(r[0], i));
  W = K.makeWorld(units, angriff);
  SPALTEN = units && units.units ? units.units.map(u => u.id).concat(["militia"]) : undefined;
  if (angriff && angriff.world) WELT = angriff.world;
  rechnen();
  zeigen();
})();
