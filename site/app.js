/* Gemeinsame Bausteine aller Seiten: Kopfzeile mit Navigation, Umschalter für die Gestaltung,
   Zahlenformate, Laden der Daten und sortierbare Tabellen. */

const nf = new Intl.NumberFormat("de-DE");
const nf1 = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 1});
const dtf = new Intl.DateTimeFormat("de-DE", {timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit",
                                              hour: "2-digit", minute: "2-digit"});
const hmf = new Intl.DateTimeFormat("de-DE", {timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit"});
const $ = id => document.getElementById(id);
const SVGNS = "http://www.w3.org/2000/svg";

const fmtTime = s => { if (!s) return "k. A."; const d = new Date(s); return isNaN(d) ? s : dtf.format(d) + " Uhr"; };
const fmtDay = s => { if (!s) return ""; const p = String(s).split("-"); return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : s; };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function svgEl(tag, attrs) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}
function signed(v, unit) {
  if (v == null) return el("span", "na", "–");
  return el("span", v > 0 ? "up" : (v < 0 ? "down" : "na"), (v > 0 ? "+" : "") + nf.format(v) + (unit || ""));
}
async function loadData(name) {
  const r = await fetch("data/" + name + ".json", {cache: "no-cache"});
  if (!r.ok) throw new Error(name + ": HTTP " + r.status);
  return r.json();
}

/* ---------- Gestaltung umschalten ---------- */
const THEMES = {
  classic: {label: "Classic", next: "futuristic",
    icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 13V5l6-3 6 3v8"/><path d="M2 13h12M6 13V9h4v4"/></svg>'},
  futuristic: {label: "Futuristic", next: "classic",
    icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="2"/><path d="M8 1v3M8 12v3M1 8h3M12 8h3M3.2 3.2l2.1 2.1M10.7 10.7l2.1 2.1M12.8 3.2l-2.1 2.1M5.3 10.7l-2.1 2.1"/></svg>'},
};
function applyTheme(name) {
  document.documentElement.dataset.theme = name;
  // Design-Schalter (17.11.2026): die gewählte Fassung ist gedrückt
  document.querySelectorAll(".design-wahl button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.design === name)));
  document.dispatchEvent(new CustomEvent("themechange", {detail: name}));
}
function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("k259-theme"); } catch (e) { /* Speicher gesperrt */ }
  applyTheme(THEMES[saved] ? saved : "classic");
}
function setTheme(name) {
  if (!THEMES[name] || document.documentElement.dataset.theme === name) return;
  try { localStorage.setItem("k259-theme", name); } catch (e) { /* Speicher gesperrt */ }
  applyTheme(name);
}

/* ---------- Zusatzfunktionen (Angriffsplaner) ----------
   Dennis 10.11.2026: einfache Passwortsperre nur im Browser, kein Schutz gegen Leser des Repos (der Planer liegt lesbar
   in angriff-core.js und angriff-seite.js). zusatz.json enthält Salz, Runden und einen Prüfwert (AES-GCM über
   ZUSATZ_PRUEF, Schlüssel per PBKDF2-SHA-256 aus dem Passwort, neues Passwort mit tools/zusatz_passwort.js). Nach dem
   Freischalten liegt nur der abgeleitete Schlüssel im localStorage dieses Browsers, nie das Passwort. Der Reiter
   erscheint erst danach. */
const ZUSATZ_SPEICHER = "k259-zusatz", ZUSATZ_PRUEF = "Karte259";
const b64zuBytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const bytesZuB64 = buf => { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); };
function zusatzSchluessel() {
  try { const z = JSON.parse(localStorage.getItem(ZUSATZ_SPEICHER) || "null"); return z && z.k && z.salt ? z : null; }
  catch (e) { return null; }
}
const zusatzFrei = () => !!zusatzSchluessel();
function zusatzSperren() { try { localStorage.removeItem(ZUSATZ_SPEICHER); } catch (e) { /* nichts gespeichert */ } }
async function zusatzDatei() {
  const r = await fetch("zusatz.json", {cache: "no-cache"});
  if (!r.ok) throw new Error("zusatz.json: HTTP " + r.status);
  return r.json();
}
async function zusatzEntschluesseln(k, teil) {
  const key = await crypto.subtle.importKey("raw", b64zuBytes(k), "AES-GCM", false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({name: "AES-GCM", iv: b64zuBytes(teil.iv)}, key, b64zuBytes(teil.ct));
  return new TextDecoder().decode(pt);
}
/** true, wenn das Passwort passt; dann ist der Schlüssel gespeichert. */
async function zusatzFreischalten(pw) {
  const z = await zusatzDatei();
  const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt: b64zuBytes(z.salt), iterations: z.iter}, basis, 256);
  const k = bytesZuB64(bits);
  let t = null;
  try { t = await zusatzEntschluesseln(k, z.pruef); } catch (e) { t = null; }
  if (t !== ZUSATZ_PRUEF) return false;
  try { localStorage.setItem(ZUSATZ_SPEICHER, JSON.stringify({k, salt: z.salt})); } catch (e) { throw new Error("Browser-Speicher gesperrt"); }
  return true;
}
/* ---------- Eigenes Passwort nur für Dorfnamen (Dennis 20.12.2026 04:07, Option 1b) ----------
   Wie die Zusatzfunktionen, aber mit eigener Datei privat.json, eigenem Prüfwert und eigenem Speicherplatz: das
   Zusatz-Passwort schaltet Dorfnamen nicht frei. Nur eine Sperre im Browser, die Namensliste bleibt im Repo lesbar. */
const PRIVAT_SPEICHER = "k259-privat", PRIVAT_PRUEF = "Karte259-privat", PRIVAT_ITER = 600000;
function privatSchluessel() {
  try { const z = JSON.parse(localStorage.getItem(PRIVAT_SPEICHER) || "null"); return z && z.k && z.salt ? z : null; }
  catch (e) { return null; }
}
const privatFrei = () => !!privatSchluessel();
function privatSperren() { try { localStorage.removeItem(PRIVAT_SPEICHER); } catch (e) { /* nichts gespeichert */ } }
/** privat.json oder null, wenn noch kein Passwort festgelegt ist. */
async function privatDatei() {
  const r = await fetch("privat.json", {cache: "no-cache"});
  return r.ok ? r.json() : null;
}
async function privatAbleiten(pw, salt, iter) {
  const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  return bytesZuB64(await crypto.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt: b64zuBytes(salt), iterations: iter}, basis, 256));
}
/** true, wenn das Passwort passt; dann ist der abgeleitete Schlüssel gespeichert (nie das Passwort). */
async function privatFreischalten(pw) {
  const z = await privatDatei();
  if (!z) return false;
  const k = await privatAbleiten(pw, z.salt, z.iter);
  let t = null;
  try { t = await zusatzEntschluesseln(k, z.pruef); } catch (e) { t = null; }
  if (t !== PRIVAT_PRUEF) return false;
  try { localStorage.setItem(PRIVAT_SPEICHER, JSON.stringify({k, salt: z.salt})); } catch (e) { throw new Error("Browser-Speicher gesperrt"); }
  return true;
}
/** Gilt der gespeicherte Schlüssel noch für das aktuelle privat.json? */
async function privatGueltig() {
  const z = privatSchluessel();
  if (!z) return false;
  try { const d = await privatDatei(); return !!d && d.salt === z.salt && await zusatzEntschluesseln(z.k, d.pruef) === PRIVAT_PRUEF; }
  catch (e) { return false; }
}
/** Inhalt für privat.json aus einem neuen Passwort (enthält nur Salz, Runden und Prüfwert, nie das Passwort). */
async function privatEinrichten(pw) {
  const salt = bytesZuB64(crypto.getRandomValues(new Uint8Array(16)));
  const k = await privatAbleiten(pw, salt, PRIVAT_ITER), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", b64zuBytes(k), "AES-GCM", false, ["encrypt"]);
  const ct = await crypto.subtle.encrypt({name: "AES-GCM", iv}, key, new TextEncoder().encode(PRIVAT_PRUEF));
  return JSON.stringify({v: 1, salt, iter: PRIVAT_ITER, pruef: {iv: bytesZuB64(iv), ct: bytesZuB64(ct)}});
}

/** Kleines Feld unter der Kopfzeile: Passwort eingeben, freischalten, danach zum Angriffsplaner. */
function zusatzDialog(bar) {
  let box = $("zusatz-box");
  if (box) { box.remove(); return; }
  box = el("form", "zusatz-box"); box.id = "zusatz-box";
  const inp = el("input"); inp.type = "password"; inp.autocomplete = "current-password"; inp.placeholder = "Passwort";
  inp.setAttribute("aria-label", "Passwort für die Zusatzfunktionen");
  const ok = el("button", "tw", "Freischalten"); ok.type = "submit";
  const ab = el("button", "tw", "Abbrechen"); ab.type = "button"; ab.addEventListener("click", () => box.remove());
  const msg = el("span", "zusatz-msg", "");
  box.append(inp, ok, ab, msg);
  box.addEventListener("submit", async e => {
    e.preventDefault();
    ok.disabled = true; msg.textContent = "prüfe …";
    try {
      if (await zusatzFreischalten(inp.value)) { location.href = "angriff.html"; return; }
      msg.textContent = "Passwort falsch.";
    } catch (err) { msg.textContent = "Freischalten nicht möglich (" + err.message + ")."; }
    ok.disabled = false; inp.select();
  });
  bar.after(box);
  inp.focus();
}

/* ---------- Kopfzeile ---------- */
const PAGES = [["./", "Punkteübersicht", "index"], ["praegen.html", "Prägerechner", "praegen"],
               ["dashboard.html", "Dashboard", "dashboard"], ["karte.html", "Karte", "karte"], ["moral.html", "Moral", "moral"],
               ["sortieren.html", "Dörfer sortieren", "sortieren"], ["namen.html", "Dorfnamen", "namen", "privat"],
               ["angriff.html", "Angriffsplaner", "angriff", true],
               ["aufstocken.html", "DS Ultimate Config", "aufstocken", true],
               ["booster.html", "DS Ultimate Boosteranpasser", "booster", true], ["deff.html", "Deffplaner", "deff", true], ["ag.html", "AG-Planer", "ag", true],
               ["liefer.html", "AG-Lieferungen", "liefer", true],
               ["pakete.html", "Deffpakete", "pakete", true]];
function buildAppbar(current, title) {
  const bar = $("appbar");
  if (!bar) return;
  const w = el("div", "wrap");
  const h = el("h1", null, title);
  const world = el("span", "world", "Welt 259");
  const nav = el("nav");
  const frei = zusatzFrei();
  PAGES.forEach(([href, label, id, zusatz]) => {
    if (zusatz === "privat" ? !privatFrei() && id !== current : zusatz && !frei && id !== current) return;   // Dorfnamen nur mit eigenem Passwort
    const a = el("a", id === current ? "on" : null, label);
    a.href = href;
    if (id === current) a.setAttribute("aria-current", "page");
    nav.appendChild(a);
  });
  if (!frei) {
    const z = el("button", "zusatz-btn", "Zusatzfunktionen freischalten");
    z.type = "button";
    z.addEventListener("click", () => zusatzDialog(bar));
    nav.appendChild(z);
  }
  /* Design (Wunsch Dennis 17.11.2026 03:02: der Knopf sah aus wie ein weiterer Reiter): eigener Schalter oben rechts in
     der Ecke (Dennis 03:12), getrennt von den Reitern darunter, rund statt eckig, mit Beschriftung „Design“ und beiden Fassungen zur Wahl */
  const dz = el("div", "design-wahl");
  dz.setAttribute("role", "group");
  dz.setAttribute("aria-label", "Design der Seite");
  dz.appendChild(el("span", "lbl", "Design"));
  Object.entries(THEMES).forEach(([name, t]) => {
    const b = el("button");
    b.type = "button";
    b.dataset.design = name;
    b.innerHTML = t.icon + "<span>" + t.label + "</span>";
    b.title = "Design " + t.label;
    b.addEventListener("click", () => setTheme(name));
    dz.appendChild(b);
  });
  w.append(h, world, dz, nav);                            // erste Zeile Titel und Schalter, darunter die Reiter
  bar.replaceChildren(w);
  initTheme();
}

/* ---------- Tabellen ----------
   Spalten: [Beschriftung, Klasse, sortierbar]. Sortiert wird nur, wo eine Ordnung sinnvoll ist,
   also bei Zahlen und Zeitpunkten, nicht bei Namen. */
function table(cols, rows, opts) {
  opts = opts || {};
  const t = el("table"), thead = el("thead");
  if (opts.groups) {
    const g = el("tr", "group");
    opts.groups.forEach(([label, span]) => { const c = el("th", null, label); c.colSpan = span; g.appendChild(c); });
    thead.appendChild(g);
  }
  const hr = el("tr");
  cols.forEach(([label, cls, sortable], i) => {
    const c = el("th", (cls || "") + (sortable ? " sortable" : ""), label);
    if (sortable === "text") c.dataset.sort = "text";     // Text sortieren, erster Klick A bis Z (Dennis 12.11.2026)
    if (sortable) {
      c.tabIndex = 0;
      c.addEventListener("click", () => sortTable(t, i));
      c.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sortTable(t, i); } });
    }
    hr.appendChild(c);
  });
  thead.appendChild(hr);
  t.appendChild(thead);
  const tb = el("tbody");
  rows.forEach(cells => {
    const tr = el("tr");
    cells.forEach(([content, cls, sv, tip]) => {
      const td = el("td", cls || null);
      if (content instanceof Node) td.appendChild(content); else td.textContent = content;
      if (sv != null) td.dataset.v = sv;
      if (tip) td.title = tip;                       // Quickinfo, z. B. Datum eines Bestwerts
      tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  t.appendChild(tb);
  // opts.counter: Spalte mit laufender Nummer 1, 2, 3 … in der angezeigten Reihenfolge, wird nach jedem
  // Sortieren neu gezählt und ist selbst nicht sortierbar (Wunsch Dennis 28.10.2026)
  if (opts.counter != null) t.dataset.counter = opts.counter;
  if (opts.sort != null) sortTable(t, opts.sort, opts.dir || "desc");
  else renumber(t);
  return t;
}
function renumber(t) {
  if (t.dataset.counter == null) return;
  const c = +t.dataset.counter;
  [...t.tBodies[0].rows].forEach((tr, n) => { if (tr.cells[c]) tr.cells[c].textContent = String(n + 1); });
}
function sortTable(t, col, force) {
  const hr = t.tHead.rows[t.tHead.rows.length - 1];
  const ths = [...hr.cells];
  const text = ths[col].dataset.sort === "text";
  const cur = ths[col].getAttribute("aria-sort");
  const dir = force || (cur === "descending" ? "asc" : cur === "ascending" ? "desc" : text ? "asc" : "desc");
  ths.forEach(c => c.removeAttribute("aria-sort"));
  ths[col].setAttribute("aria-sort", dir === "asc" ? "ascending" : "descending");
  const val = tr => {
    const td = tr.cells[col];
    const raw = td.dataset.v != null ? td.dataset.v : td.textContent;
    if (text) { const s = String(raw).trim(); return s ? s : null; }
    const n = parseFloat(String(raw).replace(/\./g, "").replace(",", ".").replace(/[^\d,.\-]/g, ""));
    return isNaN(n) ? null : n;
  };
  const vgl = text ? new Intl.Collator("de", {numeric: true, sensitivity: "base"}).compare : (x, y) => x - y;
  [...t.tBodies[0].rows].sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;              // Zeilen ohne Wert immer ans Ende
    if (y == null) return -1;
    return dir === "asc" ? vgl(x, y) : vgl(y, x);
  }).forEach(r => t.tBodies[0].appendChild(r));
  renumber(t);
}
