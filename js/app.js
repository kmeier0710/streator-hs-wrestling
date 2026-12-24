import { seal, openSeal, makeKey } from "./crypto.js";
import { loadText, putContents } from "./github.js";
import { tally, pcOf, pcTxt, fmtD, ord, MNAME, bline, matchesForGender } from "./stats.js";

const RED = "#e5232a";
const BG = "#0a0a0a";
const CARD = "#1a1a1a";
const CARD2 = "#131313";
const LINE = "#2b2b2b";
const TXT = "#f4f4f4";
const MUT = "#9b9b9b";
const DISP = "'Oswald','Bebas Neue','Arial Narrow','Helvetica Neue',Arial,sans-serif";
const STORE_KEY = "streator-hs-edit-key";
const SHARE = "https://kmeier0710.github.io/streator-hs-wrestling/#k=";
const LOGM = [
  ["FALL", "Pin"],
  ["TECH", "Tech Fall"],
  ["MAJOR", "Major Decision"],
  ["DEC", "Decision"],
  ["SV", "SV (sudden victory)"],
  ["FORFEIT", "Forfeit"],
  ["BYE", "Bye"],
  ["INJ", "Injury Default"],
  ["MFF", "Medical Forfeit"],
  ["NC", "No Contest"],
];
const GRADES = ["", "Fr.", "So.", "Jr.", "Sr."];
const LEVELS = ["", "Varsity", "JV", "Varsity · JV"];

const state = {
  stats: null,
  blob: { sealed: false },
  loadError: "",
  team: "B",
  tab: "board",
  prof: "",
  sortk: "wins",
  rs: { k: "wt", dir: 1 },
  selT: { B: "b7", G: "g7" },
  selP: { B: "b7", G: "g7" },
  panel: "",
  lg: blankLog(null, null),
  wr: blankWr(),
  formError: "",
  last: "",
  confirmDelete: "",
  wide: true,
  roomy: true,
  token: "",
  unlocked: false,
  checkingKey: false,
  keyFailed: false,
  status: "",
  saveDetail: "",
  setup: false,
  setupMsg: "",
  setupLink: "",
  setupBusy: false,
  copyMsg: "",
};

let seq = 0;
let writing = false;
let pending = false;
let statusTimer = 0;

function blankLog(wrestler, event) {
  return {
    r: "W",
    m: "FALL",
    det: "",
    opp: "",
    sch: "",
    rnd: "",
    wt: wrestler && wrestler.wt ? wrestler.wt : "",
    lvl: "",
    event: event ? event.id : "",
    date: event ? event.date : "",
    wrestler: wrestler ? wrestler.id : "",
  };
}

function blankWr(wrestler) {
  return {
    name: wrestler ? wrestler.name : "",
    gr: wrestler ? wrestler.gr : "",
    wt: wrestler ? wrestler.wt : "",
    lvl: wrestler ? wrestler.lvl : "",
  };
}

function nid(prefix) {
  seq += 1;
  return prefix + Date.now().toString(36) + seq.toString(36);
}

function h(tag, attrs, kids) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key === "style") {
        for (const [prop, style] of Object.entries(value)) {
          if (style != null && style !== false) node.style[prop] = style;
        }
      } else if (key.startsWith("on") && typeof value === "function") {
        node.addEventListener(key.slice(2), value);
      } else if (key === "disabled") {
        node.disabled = Boolean(value);
      } else if (key === "readonly") {
        node.readOnly = true;
      } else if (key === "value") {
        node.value = String(value);
      } else {
        node.setAttribute(key, value === true ? "" : String(value));
      }
    }
  }
  append(node, kids);
  return node;
}

function append(node, kids) {
  if (kids == null || kids === false) return;
  if (Array.isArray(kids)) {
    for (const kid of kids) append(node, kid);
    return;
  }
  node.append(kids.nodeType ? kids : document.createTextNode(String(kids)));
}

function ico(d) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

function disp(extra) {
  return Object.assign({
    fontFamily: DISP,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: "0.4px",
    fontStretch: "condensed",
  }, extra || {});
}

function lab(extra) {
  return Object.assign({
    fontSize: "10px",
    letterSpacing: "1.3px",
    textTransform: "uppercase",
    color: MUT,
    fontWeight: "600",
  }, extra || {});
}

const inp = {
  boxSizing: "border-box",
  background: "#0e0e0e",
  color: TXT,
  border: "1px solid " + LINE,
  borderRadius: "8px",
  padding: "9px 10px",
  fontSize: "16px",
  minWidth: "0",
  fontFamily: "inherit",
  width: "100%",
};

function render() {
  const root = document.getElementById("app");
  const active = document.activeElement;
  let focus = null;
  if (active && active.id && root.contains(active)) {
    focus = { id: active.id, start: active.selectionStart, end: active.selectionEnd };
  }
  root.replaceChildren(view());
  if (!focus) return;
  const el = document.getElementById(focus.id);
  if (!el) return;
  el.focus();
  if (typeof focus.start === "number" && el.setSelectionRange) {
    try { el.setSelectionRange(focus.start, focus.end); } catch (err) { /* select */ }
  }
}

function view() {
  if (state.loadError) return notePage(state.loadError);
  if (!state.stats) return notePage("Loading...");
  return page();
}

function notePage(text) {
  return h("div", { style: { background: BG, color: TXT, padding: "24px 12px", fontSize: "16px" } }, [text]);
}

function wrestlers() {
  return state.stats.wrestlers.filter((wrestler) => wrestler.g === state.team);
}

function events() {
  return state.stats.events.filter((event) => event.g === state.team);
}

function byW(id) {
  return state.stats.wrestlers.find((wrestler) => wrestler.id === id) || null;
}

function byE(id) {
  return state.stats.events.find((event) => event.id === id) || null;
}

function teamMatches() {
  return matchesForGender(state.stats, state.team);
}

function stOf(wid, eid) {
  return tally(teamMatches().filter((match) => match.w === wid && (!eid || match.e === eid)));
}

function teamOf(eid) {
  return tally(teamMatches().filter((match) => !eid || match.e === eid));
}

function plOf(wid, eid) {
  const found = state.stats.placements.find((place) => place.w === wid && place.e === eid);
  return found ? found.place : 0;
}

function evWith(eid) {
  const ids = [];
  for (const match of teamMatches()) {
    if (match.e === eid && ids.indexOf(match.w) < 0) ids.push(match.w);
  }
  for (const row of state.stats.pending) {
    if (row.e === eid && ids.indexOf(row.w) < 0) ids.push(row.w);
  }
  return ids;
}

function today() {
  return state.stats.today || "2026-12-17";
}

function readHash() {
  const raw = location.hash.startsWith("#") ? location.hash.slice(1) : location.hash;
  if (raw === "setup") return { setup: true, key: "" };
  return { setup: false, key: new URLSearchParams(raw).get("k") || "" };
}

function readStored() {
  try { return localStorage.getItem(STORE_KEY) || ""; } catch (err) { return ""; }
}

function writeStored(key) {
  try { localStorage.setItem(STORE_KEY, key); } catch (err) { /* keep going */ }
}

function errText(err) {
  return String((err && err.message) || err || "Save failed").slice(0, 180);
}

function scheduleClear() {
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    if (state.status === "Saved") {
      state.status = "";
      render();
    }
  }, 4000);
}

async function persist() {
  if (!state.unlocked || !state.token) {
    state.status = "Not saved";
    state.saveDetail = "Open with the coach edit link to make changes.";
    render();
    return;
  }
  pending = true;
  state.status = "Saving...";
  state.saveDetail = "";
  render();
  if (writing) return;
  writing = true;
  try {
    while (pending) {
      pending = false;
      const text = JSON.stringify(state.stats, null, 2) + "\n";
      try {
        await putContents({
          token: state.token,
          path: "data/stats.json",
          text,
          message: "Update wrestling stats",
        });
      } catch (err) {
        if (!pending) {
          state.status = "Not saved";
          state.saveDetail = errText(err);
          return;
        }
      }
    }
    state.status = "Saved";
    state.saveDetail = "";
    scheduleClear();
  } finally {
    writing = false;
    render();
  }
}

function buildMatch(id, wid) {
  const bye = state.lg.m === "BYE";
  const event = byE(state.lg.event);
  const match = {
    id,
    w: wid,
    e: state.lg.event,
    r: bye ? "W" : state.lg.r,
    m: state.lg.m,
    det: bye ? "" : state.lg.det.trim(),
    opp: bye ? "" : state.lg.opp.trim(),
    sch: bye ? "" : state.lg.sch.trim(),
    rnd: state.lg.rnd.trim(),
    wt: (state.lg.wt || "").trim(),
  };
  if (state.lg.lvl) match.lvl = state.lg.lvl;
  if (event && state.lg.date && state.lg.date !== event.date) match.date = state.lg.date;
  return match;
}

function saveLog(wid) {
  if (!state.lg.event) {
    state.formError = "Choose an event.";
    render();
    return;
  }
  const match = buildMatch(nid("x"), wid);
  state.stats.matches.push(match);
  state.last = match.id;
  state.panel = "";
  state.formError = "";
  persist();
}

function saveMatchEdit(id) {
  const index = state.stats.matches.findIndex((match) => match.id === id);
  if (index < 0 || !state.lg.wrestler || !state.lg.event) return;
  state.stats.matches[index] = buildMatch(id, state.lg.wrestler);
  state.panel = "";
  state.confirmDelete = "";
  persist();
}

function deleteMatch(id) {
  if (state.confirmDelete !== id) {
    state.confirmDelete = id;
    render();
    return;
  }
  state.stats.matches = state.stats.matches.filter((match) => match.id !== id);
  if (state.last === id) state.last = "";
  state.panel = "";
  state.confirmDelete = "";
  persist();
}

function undoLast() {
  if (!state.last) return;
  const id = state.last;
  state.stats.matches = state.stats.matches.filter((match) => match.id !== id);
  state.last = "";
  persist();
}

function saveWrestler(id) {
  const name = state.wr.name.trim();
  if (!name) {
    state.formError = "Enter a name.";
    render();
    return;
  }
  if (id) {
    const wrestler = byW(id);
    if (!wrestler) return;
    wrestler.name = name;
    wrestler.gr = state.wr.gr;
    wrestler.wt = state.wr.wt;
    wrestler.lvl = state.wr.lvl;
  } else {
    state.stats.wrestlers.push({
      id: nid(state.team === "B" ? "b" : "g"),
      name,
      g: state.team,
      wt: state.wr.wt,
      gr: state.wr.gr,
      lvl: state.wr.lvl,
    });
  }
  state.panel = "";
  state.formError = "";
  persist();
}

function changeTab(tab) {
  state.tab = tab;
  state.prof = "";
  state.panel = "";
  state.formError = "";
  render();
}

function changeTeam(team) {
  state.team = team;
  state.prof = "";
  state.panel = "";
  state.formError = "";
  render();
}

function openProf(id) {
  state.prof = id;
  state.panel = "";
  state.formError = "";
  render();
}

function onLog(eventId, wrestlerId, click) {
  click.stopPropagation();
  const key = eventId + ":" + wrestlerId;
  if (!state.unlocked) {
    state.panel = state.panel === "note:" + key ? "" : "note:" + key;
    render();
    return;
  }
  if (state.panel === "log:" + key) {
    state.panel = "";
    render();
    return;
  }
  state.lg = blankLog(byW(wrestlerId), byE(eventId));
  state.panel = "log:" + key;
  state.formError = "";
  render();
}

function startEditMatch(match) {
  const event = byE(match.e);
  state.lg = {
    r: match.r === "L" ? "L" : "W",
    m: match.m,
    det: match.det || "",
    opp: match.opp || "",
    sch: match.sch || "",
    rnd: match.rnd || "",
    wt: match.wt || "",
    lvl: match.lvl || "",
    event: match.e,
    date: match.date || (event ? event.date : ""),
    wrestler: match.w,
  };
  state.panel = "match:" + match.id;
  state.confirmDelete = "";
  state.formError = "";
  render();
}

function fieldLabel(text, control) {
  return h("label", { style: { display: "flex", flexDirection: "column", gap: "3px", minWidth: "0" } }, [
    h("span", { style: lab() }, [text]),
    control,
  ]);
}

function textInput(id, key) {
  return h("input", {
    id,
    value: state.lg[key],
    style: inp,
    oninput: (event) => { state.lg[key] = event.target.value; },
  });
}

function optionList(values, current, blank) {
  const list = values.slice();
  if (current && list.indexOf(current) < 0) list.push(current);
  return list.map((value) => h("option", { value }, [value || blank]));
}

function selectBox(id, value, values, blank, onchange) {
  const node = h("select", { id, style: inp, onchange }, optionList(values, value, blank));
  node.value = value || "";
  return node;
}

function chip(label, active, loss, onclick, fontSize) {
  return h("button", {
    type: "button",
    onclick,
    style: {
      minHeight: "44px",
      padding: "8px 6px",
      borderRadius: "10px",
      fontFamily: "inherit",
      fontWeight: "700",
      fontSize: fontSize || "14px",
      background: active ? (loss ? "#f1f1f1" : RED) : "transparent",
      color: active ? (loss ? "#111" : "#fff") : TXT,
      border: "1px solid " + (active ? (loss ? "#f1f1f1" : RED) : "#3a3a3a"),
    },
  }, [label]);
}

function ghostButton(label, onclick, extra) {
  return h("button", {
    type: "button",
    onclick,
    style: Object.assign({
      minHeight: "44px",
      padding: "0 14px",
      borderRadius: "8px",
      border: "1px solid #3a3a3a",
      background: "transparent",
      color: TXT,
      fontFamily: "inherit",
      fontWeight: "600",
      fontSize: "14px",
    }, extra || {}),
  }, [label]);
}

function redButton(label, onclick, disabled) {
  return h("button", {
    type: "button",
    onclick,
    disabled,
    style: {
      minHeight: "44px",
      padding: "0 18px",
      borderRadius: "8px",
      border: "1px solid " + RED,
      background: RED,
      color: "#fff",
      fontFamily: "inherit",
      fontWeight: "700",
      fontSize: "14px",
      opacity: disabled ? "0.6" : "1",
    },
  }, [label]);
}

function matchForm(mode, onSave) {
  const bye = state.lg.m === "BYE";
  const wide = state.wide;
  const weights = [""].concat(state.stats.weights[state.team] || []);
  const eventIds = events().map((event) => event.id);
  const names = new Map(events().map((event) => [event.id, event.name]));
  const wrestlerIds = wrestlers().map((wrestler) => wrestler.id);
  const wrestlerNames = new Map(wrestlers().map((wrestler) => [wrestler.id, wrestler.name]));
  const setM = (method) => { state.lg.m = method; render(); };
  return h("div", {
    onclick: (event) => event.stopPropagation(),
    style: {
      gridColumn: "1 / -1",
      background: "#0e0e0e",
      border: "1px solid " + RED,
      borderRadius: "10px",
      padding: "10px",
      marginTop: "8px",
    },
  }, [
    mode === "edit" ? fieldLabel("Wrestler", selectBox("edit-wrestler", state.lg.wrestler, wrestlerIds, "—", (event) => {
      state.lg.wrestler = event.target.value;
    })) : null,
    h("div", { style: Object.assign(lab(), { marginBottom: "4px", marginTop: mode === "edit" ? "10px" : "0" }) }, ["Result"]),
    h("div", { style: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "6px" } }, [
      chip("Win", !bye && state.lg.r === "W", false, () => { state.lg.r = "W"; if (bye) state.lg.m = "FALL"; render(); }),
      chip("Loss", !bye && state.lg.r === "L", true, () => { state.lg.r = "L"; if (bye) state.lg.m = "FALL"; render(); }),
      chip("Bye", bye, false, () => { state.lg.m = "BYE"; render(); }),
    ]),
    h("div", { style: Object.assign(lab(), { marginTop: "10px", marginBottom: "4px" }) }, ["How"]),
    h("div", { style: { display: "grid", gridTemplateColumns: wide ? "repeat(4, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: "6px" } },
      LOGM.map((item) => chip(item[1], state.lg.m === item[0], false, () => setM(item[0]), "13px"))),
    bye ? null : h("div", { style: { display: "grid", gridTemplateColumns: wide ? "repeat(4, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: "8px", marginTop: "10px" } }, [
      fieldLabel("Score / time", textInput("log-det", "det")),
      fieldLabel("Opponent", textInput("log-opp", "opp")),
      fieldLabel("School", textInput("log-sch", "sch")),
      fieldLabel("Round", textInput("log-rnd", "rnd")),
    ]),
    h("div", { style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px", marginTop: "10px" } }, [
      fieldLabel("Event", (() => {
        const node = h("select", {
          id: "log-event",
          style: inp,
          onchange: (event) => {
            state.lg.event = event.target.value;
            const picked = byE(state.lg.event);
            if (picked) state.lg.date = picked.date;
            render();
          },
        }, eventIds.map((id) => h("option", { value: id }, [names.get(id) || id])));
        node.value = state.lg.event;
        return node;
      })()),
    ]),
    h("div", { style: { display: "grid", gridTemplateColumns: wide ? "repeat(3, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: "8px", marginTop: "8px" } }, [
      fieldLabel("Date", h("input", {
        id: "log-date",
        type: "date",
        value: state.lg.date,
        style: inp,
        oninput: (event) => { state.lg.date = event.target.value; },
      })),
      fieldLabel("Weight", selectBox("log-wt", state.lg.wt, weights, "—", (event) => { state.lg.wt = event.target.value; })),
      fieldLabel("Level", selectBox("log-lvl", state.lg.lvl, ["", "Varsity", "JV"], "—", (event) => { state.lg.lvl = event.target.value; })),
    ]),
    state.formError ? h("div", { style: { color: RED, fontSize: "12px", marginTop: "8px" } }, [state.formError]) : null,
    h("div", { style: { display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" } }, [
      redButton("Save match", onSave),
      mode === "edit" ? ghostButton(state.confirmDelete === state.panel.slice(6) ? "Confirm delete" : "Delete", () => deleteMatch(state.panel.slice(6))) : null,
      ghostButton("Cancel", () => { state.panel = ""; state.formError = ""; state.confirmDelete = ""; render(); }),
    ]),
  ]);
}

function wrestlerForm(id) {
  const weights = [""].concat(state.stats.weights[state.team] || []);
  const grades = GRADES.slice();
  const levels = LEVELS.slice();
  if (state.wr.gr && grades.indexOf(state.wr.gr) < 0) grades.push(state.wr.gr);
  if (state.wr.wt && weights.indexOf(state.wr.wt) < 0) weights.push(state.wr.wt);
  if (state.wr.lvl && levels.indexOf(state.wr.lvl) < 0) levels.push(state.wr.lvl);
  const pick = (key) => (event) => { state.wr[key] = event.target.value; };
  return h("div", {
    style: { background: "#0e0e0e", border: "1px solid " + RED, borderRadius: "10px", padding: "10px", margin: "8px 0 12px" },
  }, [
    h("div", { style: { display: "grid", gridTemplateColumns: state.wide ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)", gap: "8px" } }, [
      fieldLabel("Name", h("input", {
        id: "wr-name",
        value: state.wr.name,
        style: inp,
        oninput: (event) => { state.wr.name = event.target.value; },
      })),
      fieldLabel("Grade", selectBox("wr-gr", state.wr.gr, grades, "—", pick("gr"))),
      fieldLabel("Weight class", selectBox("wr-wt", state.wr.wt, weights, "—", pick("wt"))),
      fieldLabel("Level", selectBox("wr-lvl", state.wr.lvl, levels, "—", pick("lvl"))),
    ]),
    state.formError ? h("div", { style: { color: RED, fontSize: "12px", marginTop: "8px" } }, [state.formError]) : null,
    h("div", { style: { display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" } }, [
      redButton("Save wrestler", () => saveWrestler(id)),
      ghostButton("Cancel", () => { state.panel = ""; state.formError = ""; render(); }),
    ]),
  ]);
}

function lockedNote() {
  let text = "Open with the coach edit link to make changes.";
  if (state.checkingKey) text = "One moment...";
  else if (state.keyFailed) text = "This edit link could not open editing.";
  return h("div", {
    onclick: (event) => event.stopPropagation(),
    style: { gridColumn: "1 / -1", fontSize: "12px", color: MUT, lineHeight: "1.45", marginTop: "8px" },
  }, [text]);
}

function page() {
  const kids = [];
  if (state.setup) kids.push(setupPanel());
  kids.push(header());
  kids.push(tabRow());
  kids.push(h("div", { "data-view": state.prof ? "profile" : state.tab, style: { padding: "16px 12px 0" } }, [
    state.prof ? profileView(state.prof) : bodyView(),
  ]));
  return h("div", { "data-unlocked": state.unlocked ? "true" : "false", style: { background: BG, color: TXT, width: "100%", paddingBottom: "24px", boxSizing: "border-box" } }, kids);
}

function setupPanel() {
  return h("div", { style: { padding: "16px 12px 0" } }, [
    h("div", { style: { background: CARD, border: "1px solid " + LINE, borderRadius: "12px", padding: "14px", maxWidth: "560px" } }, [
      h("h2", { style: disp({ fontSize: "28px", margin: "0 0 8px", color: TXT, lineHeight: "1.1" }) }, ["Setup"]),
      h("p", { style: { fontSize: "13px", color: MUT, lineHeight: "1.45", margin: "0 0 12px" } }, [
        "Paste a fine-grained token that can read and write files in kmeier0710/streator-hs-wrestling. The token is encrypted in this browser, then saved. Anyone with the coach link can edit. Anyone with the page address can view.",
      ]),
      fieldLabel("GitHub Fine-Grained Token", h("input", {
        id: "setup-token",
        type: "password",
        autocomplete: "off",
        spellcheck: "false",
        style: inp,
      })),
      h("div", { style: { marginTop: "12px" } }, [
        redButton(state.setupBusy ? "Sealing..." : "Generate Link & Seal", onSeal, state.setupBusy),
      ]),
      state.setupMsg ? h("div", { style: { marginTop: "12px", fontSize: "14px", fontWeight: "700", color: state.setupLink ? "#9dde8a" : TXT } }, [state.setupMsg]) : null,
      state.setupLink ? h("input", {
        id: "setup-link",
        readonly: true,
        value: state.setupLink,
        style: Object.assign({}, inp, { marginTop: "8px" }),
      }) : null,
      state.setupLink ? h("div", { style: { display: "flex", gap: "8px", alignItems: "center", marginTop: "8px" } }, [
        ghostButton("Copy link", copyLink),
        state.copyMsg ? h("span", { style: { fontSize: "12px", color: MUT } }, [state.copyMsg]) : null,
      ]) : null,
    ]),
  ]);
}

async function onSeal() {
  if (state.setupBusy) return;
  const input = document.getElementById("setup-token");
  const token = input ? input.value.trim() : "";
  if (!token) {
    state.setupMsg = "Enter the GitHub token.";
    state.setupLink = "";
    render();
    return;
  }
  state.setupBusy = true;
  state.setupMsg = "Sealing...";
  state.setupLink = "";
  state.copyMsg = "";
  render();
  try {
    const key = makeKey();
    if (key.length !== 24) throw new Error("Could not make the coach link.");
    const blob = await seal(token, key);
    const opened = await openSeal(blob, key);
    if (opened !== token) throw new Error("The sealed token did not open.");
    await putContents({
      token,
      path: "data/auth-blob.json",
      text: JSON.stringify(blob, null, 2) + "\n",
      message: "Seal edit access",
    });
    state.blob = blob;
    state.token = token;
    state.unlocked = true;
    state.keyFailed = false;
    writeStored(key);
    state.setupLink = SHARE + key;
    state.setupMsg = "Sealed and saved to GitHub!";
    if (input) input.value = "";
  } catch (err) {
    state.setupMsg = errText(err);
    state.setupLink = "";
  } finally {
    state.setupBusy = false;
    render();
  }
}

async function copyLink() {
  if (!state.setupLink) return;
  try {
    await navigator.clipboard.writeText(state.setupLink);
    state.copyMsg = "Copied";
  } catch (err) {
    state.copyMsg = "Select the link and copy it.";
  }
  render();
}

function header() {
  const total = teamOf();
  const info = state.stats.teams[state.team];
  const seg = (team, label) => h("button", {
    type: "button",
    "data-team": team,
    "aria-pressed": state.team === team ? "true" : "false",
    onclick: () => changeTeam(team),
    style: {
      minHeight: "36px",
      minWidth: "64px",
      padding: "0 12px",
      border: "none",
      fontFamily: "inherit",
      fontWeight: "800",
      fontSize: "13px",
      letterSpacing: "0.6px",
      background: state.team === team ? RED : "transparent",
      color: state.team === team ? "#fff" : RED,
    },
  }, [label]);
  return h("div", { style: { position: "relative", background: BG, borderBottom: "2px solid " + RED, overflow: "hidden" } }, [
    h("div", {
      style: {
        position: "absolute",
        inset: "0",
        backgroundImage: "repeating-linear-gradient(135deg, rgba(229,35,42,0.22) 0 7px, rgba(0,0,0,0) 7px 16px)",
        pointerEvents: "none",
      },
    }),
    h("div", { style: { position: "relative", padding: "18px 12px 14px" } }, [
      h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" } }, [
        h("div", { style: { display: "flex", gap: "12px", alignItems: "center", minWidth: "0" } }, [
          h("img", {
            src: "./img/logo.png",
            alt: "Streator Bulldogs logo",
            width: "277",
            height: "256",
            style: {
              display: "block",
              width: "96px",
              height: "auto",
              flex: "0 0 auto",
              filter: "drop-shadow(0 0 7px rgba(229,35,42,0.55)) drop-shadow(0 2px 3px rgba(0,0,0,0.6))",
            },
          }),
          h("div", { style: { minWidth: "0" } }, [
            h("div", { style: lab({ fontSize: "11px", letterSpacing: "2px" }) }, [info.label]),
            h("div", { style: { display: "flex", alignItems: "center", gap: state.roomy ? "10px" : "6px", flexWrap: "nowrap", whiteSpace: "nowrap" } }, [
              h("span", { style: disp({ fontSize: state.roomy ? "clamp(34px, 9.5vw, 52px)" : "28px", color: RED, lineHeight: "1" }) }, [total.W + "-" + total.L]),
              h("span", { style: disp({ fontSize: state.roomy ? "15px" : "12px", color: MUT, letterSpacing: state.roomy ? "1.5px" : "0.3px", lineHeight: "1" }) }, ["Team record"]),
            ]),
            h("div", { style: { fontSize: "11px", color: MUT, marginTop: "4px" } }, [info.sub]),
          ]),
        ]),
        h("div", { style: { display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-end" } }, [
          h("div", { style: { display: "flex", border: "1px solid " + RED, borderRadius: "8px", overflow: "hidden", background: "#120808" } }, [
            seg("B", "BOYS"),
            seg("G", "GIRLS"),
          ]),
          h("span", { style: { background: "#120808", color: RED, border: "1px solid " + RED, borderRadius: "8px", padding: "5px 10px", fontSize: "13px", fontWeight: "700" } }, [state.stats.season || "2026-27"]),
          statusRow(),
        ]),
      ]),
      h("div", { style: { display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", marginTop: "12px", borderTop: "2px solid " + RED, borderBottom: "2px solid " + RED, background: "rgba(10,10,10,0.7)" } }, [
        statCell(pcTxt(total.W, total.L), "Win %", false),
        statCell(String(total.pins), "Pins", true),
        statCell(String(total.techs), "Tech falls", true),
        statCell(String(total.byes), "Byes", true),
        statCell(String(wrestlers().length), "Wrestlers", true),
      ]),
    ]),
  ]);
}

function statCell(value, label, border) {
  return h("div", { style: { textAlign: "center", padding: "10px 2px", borderLeft: border ? "1px solid " + LINE : "none", minWidth: "0" } }, [
    h("div", { style: disp({ fontSize: "26px", color: RED, lineHeight: "1.1" }) }, [value]),
    h("div", { style: lab({ fontSize: "9px", letterSpacing: state.wide ? "1.3px" : "0.2px" }) }, [label]),
  ]);
}

function statusRow() {
  if (!state.status && !(state.unlocked && state.last)) return null;
  return h("div", { id: "save-status", style: { display: "flex", gap: "8px", alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap" } }, [
    state.status ? h("span", { style: { fontSize: "12px", fontWeight: "700", color: state.status === "Not saved" ? RED : MUT } }, [state.status]) : null,
    state.saveDetail ? h("span", { style: { fontSize: "11px", color: MUT, maxWidth: "220px", textAlign: "right" } }, [state.saveDetail]) : null,
    state.unlocked && state.last ? ghostButton("Undo", undoLast, { minHeight: "32px", padding: "0 12px", fontSize: "12px" }) : null,
    state.status === "Not saved" ? ghostButton("Retry", () => persist(), { minHeight: "32px", padding: "0 12px", fontSize: "12px" }) : null,
  ]);
}

function tabRow() {
  const tabs = [
    ["BOARD", "board", "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"],
    ["ROSTER", "roster", "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20v-1a5 5 0 0 1 10 0v1M17 11a2.5 2.5 0 1 0 0-5M21 20v-1a4 4 0 0 0-4-4"],
    ["WEIGHT CLASSES", "weights", "M6 7h12M4 7l2 10h12l2-10M12 3v4"],
    ["TOURNAMENTS", "tourn", "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"],
    ["PINS", "pins", "M13 2L4 14h7l-1 8 9-12h-7z"],
  ];
  return h("div", { style: { display: "flex", width: "100%", boxSizing: "border-box", minHeight: "52px", background: CARD2, borderBottom: "1px solid " + LINE, color: TXT } },
    tabs.map((tab) => {
      const active = !state.prof && state.tab === tab[1];
      return h("button", {
        type: "button",
        "data-tab": tab[1],
        onclick: () => changeTab(tab[1]),
        style: {
          flex: "1 1 0",
          minWidth: "0",
          minHeight: "52px",
          overflow: "hidden",
          background: "none",
          border: "none",
          color: active ? RED : MUT,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "3px",
          padding: "6px 1px",
          borderBottom: "2px solid " + (active ? RED : "transparent"),
          fontFamily: "inherit",
        },
      }, [
        ico(tab[2]),
        h("span", { style: { fontSize: "clamp(8px, 2.1vw, 10px)", letterSpacing: "0.2px", lineHeight: "11px", fontWeight: "700", textAlign: "center", display: "block", maxWidth: "100%" } }, [tab[0]]),
      ]);
    }));
}

function bodyView() {
  if (state.tab === "roster") return rosterView();
  if (state.tab === "weights") return weightsView();
  if (state.tab === "tourn") return tournView();
  if (state.tab === "pins") return pinsView();
  return boardView();
}

function card(kids, extra) {
  return h("div", { style: Object.assign({ background: CARD, border: "1px solid " + LINE, borderRadius: "12px" }, extra || {}) }, kids);
}

function muted(text) {
  return h("div", { style: { fontSize: "12px", color: MUT, lineHeight: "1.45", margin: "10px 2px" } }, [text]);
}

function sectionTitle(title, count, right) {
  return h("div", { style: { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", margin: "6px 0 12px" } }, [
    h("h2", { style: disp({ fontSize: "28px", margin: "0", color: TXT, lineHeight: "1.1" }) }, [
      title,
      count != null ? h("span", { style: { color: MUT, marginLeft: "8px" } }, [String(count)]) : null,
    ]),
    right ? h("span", { style: { fontSize: "11px", color: MUT } }, [right]) : null,
  ]);
}

function rec(total, size) {
  return h("div", {
    style: disp({
      fontVariantNumeric: "tabular-nums",
      display: "grid",
      gridTemplateColumns: "19px 7px 19px",
      justifyContent: "center",
      alignItems: "baseline",
      whiteSpace: "nowrap",
      fontSize: size + "px",
    }),
  }, [
    h("span", { style: { textAlign: "right" } }, [String(total.W)]),
    h("span", { style: { textAlign: "center" } }, ["-"]),
    h("span", { style: { textAlign: "left" } }, [String(total.L)]),
  ]);
}

function pill(n) {
  return h("span", {
    style: {
      display: "inline-block",
      boxSizing: "border-box",
      width: "26px",
      textAlign: "center",
      borderRadius: "999px",
      padding: "1px 0",
      fontWeight: "700",
      fontSize: "13px",
      fontVariantNumeric: "tabular-nums",
      border: "1px solid " + (n ? RED : "#2a2a2a"),
      color: n ? RED : TXT,
      background: n ? "transparent" : "#1d1d1d",
    },
  }, [String(n)]);
}

function badge(kind) {
  const win = kind === "W";
  const nc = kind === "N" || kind === "B";
  const label = kind === "B" ? "B" : nc ? "NC" : win ? "W" : "L";
  return h("span", {
    style: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      width: "26px",
      height: "26px",
      borderRadius: "999px",
      flex: "0 0 auto",
      background: nc ? "#333" : win ? RED : "#f1f1f1",
      color: nc ? TXT : win ? "#fff" : "#111",
      fontWeight: "800",
      fontSize: kind === "N" ? "9px" : "11px",
    },
  }, [label]);
}

function boardView() {
  const wide = state.wide;
  const showB = wide || state.roomy;
  const cols = wide ? "48px minmax(0,1fr) 72px 58px 50px 54px 54px" : "28px minmax(0,1fr) 48px 40px 30px 30px" + (showB ? " 30px" : "");
  const gap = wide ? "8px" : "3px";
  const pad = wide ? "10px 12px" : "10px 5px";
  const ids = wrestlers().map((wrestler) => wrestler.id).sort((a, b) => {
    const left = stOf(a);
    const right = stOf(b);
    if (state.sortk === "pct") return ((pcOf(right.W, right.L) || 0) - (pcOf(left.W, left.L) || 0)) || (right.W - left.W);
    if (state.sortk === "pins") return (right.pins - left.pins) || (right.W - left.W);
    if (state.sortk === "techs") return (right.techs - left.techs) || (right.W - left.W);
    if (state.sortk === "byes") return (right.byes - left.byes) || (right.W - left.W);
    return (right.W - left.W) || ((pcOf(right.W, right.L) || 0) - (pcOf(left.W, left.L) || 0)) || (right.pins - left.pins);
  });
  const hdr = (label, key) => h("div", { style: { textAlign: "center" } }, [
    h("button", {
      type: "button",
      onclick: () => { state.sortk = key; render(); },
      style: {
        display: "block",
        width: "100%",
        background: "none",
        border: "none",
        padding: "0",
        textAlign: "center",
        whiteSpace: "nowrap",
        color: state.sortk === key ? RED : MUT,
        fontSize: wide ? "10px" : "9px",
        letterSpacing: wide ? "1.1px" : "0.3px",
        textTransform: "uppercase",
        fontWeight: "700",
        fontFamily: "inherit",
      },
    }, [label]),
  ]);
  const rows = ids.map((id, index) => {
    const wrestler = byW(id);
    const total = stOf(id);
    return h("div", {
      onclick: () => openProf(id),
      style: { display: "grid", gridTemplateColumns: cols, gap, padding: pad, borderTop: "1px solid " + LINE, alignItems: "center", cursor: "pointer" },
    }, [
      h("div", { style: disp({ textAlign: "center", fontSize: "20px", color: index === 0 ? RED : MUT, lineHeight: "1", fontVariantNumeric: "tabular-nums" }) }, [String(index + 1)]),
      h("div", { style: { minWidth: "0" } }, [
        h("div", { style: { fontWeight: "700", fontSize: wide ? "15px" : "14px", overflowWrap: "break-word" } }, [wrestler.name]),
        h("div", { style: { fontSize: wide ? "11px" : "10px", lineHeight: "1.3", color: MUT, overflowWrap: "anywhere" } }, [[wrestler.wt ? wrestler.wt + " lbs" : "", wrestler.gr, wrestler.lvl].filter(Boolean).join(" · ")]),
      ]),
      rec(total, wide ? 20 : 19),
      h("div", { style: { textAlign: "center", fontSize: wide ? "13px" : "12px", color: MUT, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" } }, [pcTxt(total.W, total.L)]),
      h("div", { style: { display: "flex", justifyContent: "center" } }, [pill(total.pins)]),
      h("div", { style: { display: "flex", justifyContent: "center" } }, [pill(total.techs)]),
      showB ? h("div", { style: { textAlign: "center", fontSize: "12px", color: MUT, fontVariantNumeric: "tabular-nums" } }, [String(total.byes)]) : null,
    ]);
  });
  const tail = state.team === "G"
    ? " One no-contest (Henson, Munch 5th-place match) is shown but not counted."
    : " Peotone (Dec 10) bouts have no posted result and are not counted.";
  return h("div", {}, [
    card([
      h("div", { style: { display: "grid", gridTemplateColumns: cols, gap, padding: pad, borderBottom: "2px solid " + RED, background: "#0e0e0e", alignItems: "center" } }, [
        h("div", { style: lab({ fontSize: wide ? "10px" : "9px", letterSpacing: wide ? "1.3px" : "0.3px", textAlign: "center" }) }, ["#"]),
        h("div", { style: lab({ fontSize: wide ? "10px" : "9px" }) }, ["Wrestler"]),
        hdr("Record", "wins"),
        hdr("Win %", "pct"),
        hdr("Pins", "pins"),
        hdr("Techs", "techs"),
        showB ? hdr("Byes", "byes") : null,
      ]),
      rows,
    ], { overflow: "hidden" }),
    muted(wrestlers().length + " wrestlers · 2026-27 season · TrackWrestling bouts checked against FloWrestling (duplicates counted once). Byes are shown but not counted." + tail),
  ]);
}

function rosterView() {
  const wide = state.wide;
  const cols = wide ? "minmax(0,1fr) 66px 84px 78px 58px 88px" : "minmax(0,1fr) 44px 64px 38px 44px";
  const sortBy = (key) => {
    state.rs = state.rs.k === key ? { k: key, dir: state.rs.dir === 1 ? -1 : 1 } : { k: key, dir: key === "name" || key === "wt" ? 1 : -1 };
    render();
  };
  const keyOf = (wrestler) => {
    const total = stOf(wrestler.id);
    if (state.rs.k === "wt") return parseInt(wrestler.wt, 10) || 999;
    if (state.rs.k === "pct") return pcOf(total.W, total.L) || 0;
    if (state.rs.k === "pins") return total.pins;
    if (state.rs.k === "techs") return total.techs;
    return wrestler.name.toLowerCase();
  };
  const list = wrestlers().slice().sort((a, b) => {
    const left = keyOf(a);
    const right = keyOf(b);
    const cmp = (left < right ? -1 : left > right ? 1 : 0) * state.rs.dir;
    return cmp || a.name.localeCompare(b.name);
  });
  const th = (label, key, align) => {
    const active = state.rs.k === key;
    return h("button", {
      type: "button",
      onclick: () => sortBy(key),
      style: {
        background: "none",
        border: "none",
        padding: "0",
        textAlign: align || "left",
        color: active ? RED : "#cfcfcf",
        fontSize: wide ? "12px" : "11px",
        letterSpacing: wide ? "1.1px" : "0.4px",
        textTransform: "uppercase",
        fontWeight: "700",
        fontFamily: "inherit",
        whiteSpace: "nowrap",
      },
    }, [label + (active ? (state.rs.dir === 1 ? " ↑" : " ↓") : "")]);
  };
  return h("div", {}, [
    h("div", { style: { margin: "0 0 6px", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
      h("div", {}, [
        h("span", { style: disp({ fontSize: "22px" }) }, [state.team === "B" ? "Boys" : "Girls"]),
        h("span", { style: { fontSize: "13px", color: "#bdbdbd", marginLeft: "8px" } }, [list.length + " wrestlers"]),
      ]),
      state.unlocked ? ghostButton("Add wrestler", () => {
        state.panel = state.panel === "add-wrestler" ? "" : "add-wrestler";
        state.wr = blankWr();
        state.formError = "";
        render();
      }, { minHeight: "36px" }) : null,
    ]),
    state.panel === "add-wrestler" ? wrestlerForm("") : null,
    card([
      h("div", { style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "9px 12px", borderBottom: "2px solid " + RED, background: "#0e0e0e", alignItems: "center" } }, [
        th("Wrestler", "name"),
        th("Wt", "wt", "right"),
        th("Record", "pct", "right"),
        wide ? th("Win %", "pct", "right") : null,
        th("Pins", "pins", "right"),
        th(wide ? "Tech falls" : "Tech", "techs", "right"),
      ]),
      list.map((wrestler) => {
        const total = stOf(wrestler.id);
        return h("div", {
          onclick: () => openProf(wrestler.id),
          style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "14px 12px", borderTop: "1px solid " + LINE, alignItems: "center", cursor: "pointer" },
        }, [
          h("div", { style: { minWidth: "0" } }, [
            h("div", { style: { fontWeight: "700", fontSize: wide ? "17px" : "15px", lineHeight: "1.2", color: "#fff", overflowWrap: "anywhere" } }, [wrestler.name]),
            h("div", { style: { fontSize: "12px", marginTop: "2px", color: "#bdbdbd" } }, [[wrestler.gr, wrestler.lvl].filter(Boolean).join(" · ")]),
          ]),
          h("div", { style: disp({ fontSize: wide ? "20px" : "18px", textAlign: "right", color: "#fff" }) }, [wrestler.wt || "—"]),
          h("div", { style: { textAlign: "right" } }, [
            h("div", { style: disp({ fontSize: wide ? "20px" : "18px", color: "#fff", fontVariantNumeric: "tabular-nums" }) }, [total.W + "-" + total.L]),
            wide ? null : h("div", { style: { fontSize: "11px", color: "#cfcfcf" } }, [pcTxt(total.W, total.L)]),
          ]),
          wide ? h("div", { style: { textAlign: "right", fontSize: "15px", color: "#cfcfcf" } }, [pcTxt(total.W, total.L)]) : null,
          h("div", { style: disp({ fontSize: "19px", color: "#fff", textAlign: "right" }) }, [String(total.pins)]),
          h("div", { style: disp({ fontSize: "19px", color: "#fff", textAlign: "right" }) }, [String(total.techs)]),
        ]);
      }),
    ], { overflow: "hidden" }),
    muted("Names, grades and roster weights from TrackWrestling. Levels are shown only where TrackWrestling labels the bouts."),
  ]);
}

function weightsView() {
  const wide = state.wide;
  const cols = wide ? "72px minmax(0,1fr) 90px 80px 64px" : "48px minmax(0,1fr) 58px 52px";
  const classes = state.stats.weights[state.team] || [];
  const unplaced = wrestlers().filter((wrestler) => classes.indexOf(wrestler.wt) < 0);
  const row = (wt, group) => h("div", {
    style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "10px 12px", borderTop: "1px solid " + LINE, alignItems: "center" },
  }, [
    h("div", { style: disp({ fontSize: "20px", color: group.length ? RED : MUT }) }, [wt]),
    h("div", { style: { minWidth: "0" } }, group.length ? group.map((wrestler) => h("div", {
      onclick: () => openProf(wrestler.id),
      style: { fontWeight: "700", fontSize: "14px", cursor: "pointer", overflowWrap: "anywhere", lineHeight: "22px" },
    }, [wrestler.name])) : h("span", { style: { color: "#555" } }, ["—"])),
    h("div", { style: { textAlign: "right", fontSize: "12px", color: MUT } }, group.map((wrestler) => h("div", { style: { lineHeight: "22px" } }, [wrestler.gr || "—"]))),
    h("div", { style: { textAlign: "right" } }, group.map((wrestler) => {
      const total = stOf(wrestler.id);
      return h("div", { style: disp({ fontSize: "16px", fontVariantNumeric: "tabular-nums", lineHeight: "22px" }) }, [total.W + "-" + total.L]);
    })),
    wide ? h("div", { style: { textAlign: "right" } }, group.map((wrestler) => h("div", { style: disp({ fontSize: "16px", lineHeight: "22px" }) }, [String(stOf(wrestler.id).pins)]))) : null,
  ]);
  return h("div", {}, [
    sectionTitle((state.team === "B" ? "Boys" : "Girls") + " weight classes", null, "IHSA · 14 weights"),
    card([
      h("div", { style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "9px 12px", borderBottom: "2px solid " + RED, background: "#0e0e0e" } }, [
        h("div", { style: lab() }, ["Wt"]),
        h("div", { style: lab() }, ["Wrestler"]),
        h("div", { style: lab({ textAlign: "right" }) }, ["Grade"]),
        h("div", { style: lab({ textAlign: "right" }) }, ["Record"]),
        wide ? h("div", { style: lab({ textAlign: "right" }) }, ["Pins"]) : null,
      ]),
      classes.map((wt) => row(wt, wrestlers().filter((wrestler) => wrestler.wt === wt))),
      unplaced.length ? row("—", unplaced) : null,
    ], { overflow: "hidden" }),
    muted("Each wrestler sits at the weight on the TrackWrestling roster; \"—\" rows have no roster weight listed. Bout-by-bout weights are on each profile."),
  ]);
}

function tabSub(event) {
  if (teamMatches().some((match) => match.e === event.id)) {
    const total = teamOf(event.id);
    return fmtD(event.date) + " · " + total.W + "-" + total.L + " · " + pcTxt(total.W, total.L);
  }
  const day = today();
  return [event.dateTxt || fmtD(event.date), event.date === day ? "Today" : event.date > day ? "Upcoming" : ""].filter(Boolean).join(" · ");
}

function scroller(kids) {
  return h("div", {
    style: {
      display: "flex",
      gap: "8px",
      overflowX: "auto",
      paddingBottom: "8px",
      marginBottom: "6px",
      WebkitOverflowScrolling: "touch",
      overscrollBehaviorX: "contain",
    },
  }, kids);
}

function eventChip(event, active, onclick, sub, showSeries) {
  return h("button", {
    type: "button",
    onclick,
    style: {
      flex: "0 0 auto",
      textAlign: "left",
      fontFamily: "inherit",
      minWidth: "150px",
      maxWidth: "200px",
      background: active ? "#1a0a0a" : CARD2,
      color: active ? RED : TXT,
      border: "1px solid " + (active ? RED : LINE),
      borderRadius: "10px",
      padding: "9px 11px",
    },
  }, [
    h("div", { style: disp({ fontSize: "13px", letterSpacing: "0.3px" }) }, [event.name]),
    h("div", { style: { fontSize: "10px", color: active ? RED : MUT, marginTop: "2px" } }, [sub]),
    showSeries !== false && event.kind === "IHSA" ? h("div", { style: { marginTop: "4px" } }, [
      h("span", { style: { display: "inline-block", fontSize: "9px", fontWeight: "800", letterSpacing: "1px", color: RED, border: "1px solid " + RED, borderRadius: "4px", padding: "1px 5px" } }, ["IHSA STATE SERIES"]),
    ]) : null,
  ]);
}

function tournView() {
  const wide = state.wide;
  const list = events();
  const current = byE(state.selT[state.team]) || list[0];
  if (!current) return muted("No events yet.");
  const ids = evWith(current.id);
  const total = teamOf(current.id);
  const cols = wide ? "minmax(0,1fr) 70px 70px 76px 96px" : "minmax(0,1fr) 40px 50px 88px";
  const hasBouts = teamMatches().some((match) => match.e === current.id);
  return h("div", {}, [
    sectionTitle("Tournaments", list.length, "2026-27 · schedule + IHSA state series"),
    scroller(list.map((event) => eventChip(event, current.id === event.id, () => {
      state.selT[state.team] = event.id;
      state.panel = "";
      render();
    }, tabSub(event)))),
    card([
      h("div", { style: { padding: "12px 14px", background: "#1d1d1d", display: "flex", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
        h("div", { style: { minWidth: "0" } }, [
          h("div", { style: disp({ fontSize: "20px", overflowWrap: "anywhere" }) }, [current.name]),
          h("div", { style: { fontSize: "11px", color: MUT } }, [[current.dateTxt || fmtD(current.date), current.loc, current.kind === "IHSA" ? "" : current.kind].filter(Boolean).join(" · ")]),
        ]),
        current.team || hasBouts ? h("div", { style: { textAlign: "right" } }, [
          current.team ? h("div", { style: disp({ fontSize: "16px", color: RED }) }, [current.team]) : null,
          hasBouts ? h("div", { style: { fontSize: "11px", color: MUT } }, ["Bouts " + total.W + "-" + total.L + " · " + pcTxt(total.W, total.L) + " · " + total.pins + " pins · " + total.techs + " techs"]) : null,
        ]) : null,
      ]),
      ids.length ? h("div", {}, [
        h("div", { style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "9px 14px", borderTop: "1px solid " + LINE, borderBottom: "2px solid " + RED, background: "#0e0e0e" } }, [
          h("div", { style: lab() }, ["Wrestler"]),
          h("div", { style: lab({ textAlign: "right" }) }, ["Place"]),
          h("div", { style: lab({ textAlign: "right" }) }, ["Record"]),
          wide ? h("div", { style: lab({ textAlign: "right" }) }, ["Win %"]) : null,
          h("div"),
        ]),
        ids.map((wid) => wrestlerEventRow(current, wid, cols)),
      ]) : null,
      h("div", { style: { padding: "10px 14px", borderTop: "1px solid " + LINE } }, [
        current.note ? h("div", { style: { fontSize: "12px", color: "#cfcfcf", marginBottom: "6px", lineHeight: "1.45" } }, [current.note]) : null,
        srcLinks(current.src),
      ]),
    ], { overflow: "hidden" }),
  ]);
}

function wrestlerEventRow(event, wid, cols) {
  const wrestler = byW(wid);
  const total = stOf(wid, event.id);
  const place = plOf(wid, event.id);
  const key = event.id + ":" + wid;
  const bouts = teamMatches().filter((match) => match.w === wid && match.e === event.id);
  const pend = state.stats.pending.filter((row) => row.w === wid && row.e === event.id);
  const weights = [];
  for (const match of bouts) if (match.wt && weights.indexOf(match.wt) < 0) weights.push(match.wt);
  for (const row of pend) if (row.wt && weights.indexOf(row.wt) < 0) weights.push(row.wt);
  const logged = state.stats.matches.find((match) => match.id === state.last && match.w === wid && match.e === event.id);
  const open = state.panel === "log:" + key || state.panel === "note:" + key;
  const detail = (weights.length ? weights.join(" / ") + " lbs" : "") + (pend.length ? (weights.length ? " · " : "") + pend.length + " no result posted" : "");
  return h("div", {
    onclick: () => openProf(wid),
    style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "10px 14px", borderTop: "1px solid " + LINE, alignItems: "center", cursor: "pointer" },
  }, [
    h("div", { style: { minWidth: "0" } }, [
      h("div", { style: { fontWeight: "700", fontSize: "14px", overflowWrap: "anywhere" } }, [wrestler ? wrestler.name : wid]),
      h("div", { style: { fontSize: "10px", color: MUT } }, [detail]),
    ]),
    h("div", { style: disp({ fontSize: "17px", textAlign: "right", color: place === 1 ? RED : TXT }) }, [place ? ord(place) : "—"]),
    h("div", { style: disp({ fontSize: "17px", textAlign: "right", fontVariantNumeric: "tabular-nums" }) }, [total.W + "-" + total.L]),
    state.wide ? h("div", { style: { fontSize: "13px", textAlign: "right", color: MUT } }, [pcTxt(total.W, total.L)]) : null,
    h("div", { style: { display: "flex", justifyContent: "flex-end" } }, [
      h("button", {
        type: "button",
        "data-log": wid,
        "aria-label": "Log a match for " + (wrestler ? wrestler.name : "wrestler"),
        onclick: (click) => onLog(event.id, wid, click),
        style: {
          minHeight: "40px",
          width: "84px",
          padding: "0",
          borderRadius: "999px",
          fontFamily: "inherit",
          fontWeight: "800",
          fontSize: "13px",
          letterSpacing: "0.6px",
          background: open ? "#3a0f12" : "#141414",
          color: RED,
          border: "1.5px solid " + RED,
        },
      }, [open ? "CLOSE" : "LOG"]),
    ]),
    logged ? h("div", {
      onclick: (click) => click.stopPropagation(),
      style: { gridColumn: "1 / -1", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", fontSize: "12px", background: "#10200f", border: "1px solid #2d5a2a", borderRadius: "8px", padding: "6px 8px" },
    }, [
      h("span", { style: { fontWeight: "700", flex: "1 1 auto" } }, ["✓ Logged: " + (logged.m === "BYE" ? "Bye" : (logged.r === "W" ? "Win" : "Loss") + " · " + (MNAME[logged.m] || logged.m) + (logged.opp ? " vs " + logged.opp : ""))]),
      ghostButton("Undo", undoLast, { minHeight: "32px", padding: "4px 12px", fontSize: "12px" }),
      h("button", {
        type: "button",
        onclick: () => { state.last = ""; render(); },
        style: { minHeight: "32px", padding: "4px 8px", border: "none", background: "none", color: MUT, fontFamily: "inherit", fontSize: "12px" },
      }, ["OK"]),
    ]) : null,
    state.panel === "note:" + key ? lockedNote() : null,
    state.panel === "log:" + key ? matchForm("log", () => saveLog(wid)) : null,
  ]);
}

function pinsView() {
  const list = events().filter((event) => teamMatches().some((match) => match.e === event.id));
  const current = byE(state.selP[state.team]) || list[0];
  const rows = current ? evWith(current.id).map((wid) => ({ wid, total: stOf(wid, current.id) })).filter((row) => row.total.pins + row.total.techs + row.total.byes > 0).sort((a, b) => (b.total.pins - a.total.pins) || (b.total.techs - a.total.techs)) : [];
  const total = current ? teamOf(current.id) : null;
  const cols = "minmax(0,1fr) 50px 54px 54px";
  return h("div", {}, [
    sectionTitle("Pins by tournament", null, "2026-27 season"),
    scroller(list.map((event) => {
      const sum = teamOf(event.id);
      const active = current && current.id === event.id;
      return eventChip(event, active, () => { state.selP[state.team] = event.id; render(); }, [fmtD(event.date), sum.pins + (sum.pins === 1 ? " pin" : " pins"), sum.techs + (sum.techs === 1 ? " tech" : " techs")].join(" · "), false);
    })),
    current ? card([
      h("div", { style: { padding: "12px 14px", background: "#1d1d1d", display: "flex", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
        h("div", {}, [
          h("div", { style: disp({ fontSize: "20px" }) }, [current.name]),
          h("div", { style: { fontSize: "11px", color: MUT } }, [
            "Team: ",
            h("b", { style: { color: TXT } }, [total.pins + " pins"]),
            " · " + total.techs + " tech falls · " + total.byes + " byes",
          ]),
        ]),
        h("div", { style: { fontSize: "11px", color: MUT } }, [fmtD(current.date) + (current.loc ? " · " + current.loc : "")]),
      ]),
      h("div", { style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "9px 14px", borderTop: "1px solid " + LINE, borderBottom: "2px solid " + RED, background: "#0e0e0e" } }, [
        h("div", { style: lab() }, ["Wrestler"]),
        h("div", { style: lab({ textAlign: "right" }) }, ["Pins"]),
        h("div", { style: lab({ textAlign: "right" }) }, ["Techs"]),
        h("div", { style: lab({ textAlign: "right" }) }, ["Byes"]),
      ]),
      rows.map((row) => {
        const wrestler = byW(row.wid);
        return h("div", {
          onclick: () => openProf(row.wid),
          style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "10px 14px", borderTop: "1px solid " + LINE, alignItems: "center", cursor: "pointer" },
        }, [
          h("div", { style: { minWidth: "0" } }, [
            h("div", { style: { fontWeight: "700", fontSize: "14px", overflowWrap: "anywhere" } }, [wrestler ? wrestler.name : row.wid]),
            h("div", { style: { fontSize: "10px", color: MUT } }, [wrestler && wrestler.wt ? wrestler.wt + " lbs" : ""]),
          ]),
          h("div", { style: disp({ fontSize: "18px", textAlign: "right" }) }, [String(row.total.pins)]),
          h("div", { style: disp({ fontSize: "18px", textAlign: "right", color: row.total.techs ? TXT : MUT }) }, [String(row.total.techs)]),
          h("div", { style: { fontSize: "13px", textAlign: "right", color: MUT } }, [String(row.total.byes)]),
        ]);
      }),
      h("div", { style: { display: "grid", gridTemplateColumns: cols, gap: "6px", padding: "10px 14px", borderTop: "2px solid " + RED, background: "#0e0e0e" } }, [
        h("div", { style: { fontWeight: "700", fontSize: "13px" } }, ["Team totals"]),
        h("div", { style: disp({ fontSize: "18px", textAlign: "right" }) }, [String(total.pins)]),
        h("div", { style: disp({ fontSize: "18px", textAlign: "right" }) }, [String(total.techs)]),
        h("div", { style: { fontSize: "13px", textAlign: "right", color: MUT } }, [String(total.byes)]),
      ]),
    ], { overflow: "hidden" }) : null,
  ]);
}

function safeHref(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
  } catch (err) { /* skip */ }
  return "";
}

function srcLinks(keys) {
  const sources = state.stats.sources || {};
  return h("div", { style: { fontSize: "11px", color: MUT, display: "flex", flexWrap: "wrap", gap: "4px 12px" } }, [
    h("span", { style: lab() }, ["Sources"]),
    (keys || []).map((key) => {
      const source = sources[key];
      const href = source ? safeHref(source.url) : "";
      return source && href ? h("a", { href, target: "_blank", rel: "noreferrer", style: { color: "#cfcfcf", textDecoration: "underline", overflowWrap: "anywhere" } }, [source.label]) : null;
    }),
  ]);
}

function profileView(wid) {
  const wrestler = byW(wid);
  if (!wrestler) return muted("That wrestler is not on this roster.");
  const total = stOf(wid);
  const evs = events().filter((event) => teamMatches().some((match) => match.w === wid && match.e === event.id) || state.stats.pending.some((row) => row.w === wid && row.e === event.id)).sort((a, b) => b.date.localeCompare(a.date) || events().indexOf(b) - events().indexOf(a));
  const editing = state.panel === "edit-wrestler";
  return h("div", {}, [
    h("div", { style: { display: "flex", gap: "8px", alignItems: "center", marginBottom: "8px", flexWrap: "wrap" } }, [
      h("button", {
        type: "button",
        onclick: () => { state.prof = ""; state.panel = ""; render(); },
        style: { background: "none", border: "none", color: RED, fontFamily: "inherit", fontWeight: "700", fontSize: "13px", padding: "4px 0" },
      }, ["← Back"]),
      state.unlocked ? ghostButton(editing ? "Close" : "Edit", () => {
        state.panel = editing ? "" : "edit-wrestler";
        state.wr = blankWr(wrestler);
        state.formError = "";
        render();
      }, { minHeight: "32px", fontSize: "13px" }) : null,
    ]),
    editing ? wrestlerForm(wid) : null,
    card([
      h("div", { style: disp({ fontSize: "30px", lineHeight: "1.05", overflowWrap: "anywhere" }) }, [wrestler.name]),
      h("div", { style: { fontSize: "12px", color: MUT, marginTop: "2px" } }, [[wrestler.g === "G" ? "Girls" : "Boys", wrestler.wt ? wrestler.wt + " lbs" : "", wrestler.gr, wrestler.lvl].filter(Boolean).join(" · ")]),
      h("div", { style: { display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", marginTop: "12px", borderTop: "2px solid " + RED, borderBottom: "2px solid " + RED } }, [
        statCell(total.W + "-" + total.L, "Record", false),
        statCell(pcTxt(total.W, total.L), "Win %", true),
        statCell(String(total.pins), "Pins", true),
        statCell(String(total.techs), "Techs", true),
        statCell(String(total.byes), "Byes", true),
      ].map((cell, index) => {
        cell.style.padding = "8px 2px";
        const value = cell.firstChild;
        if (value) value.style.fontSize = "22px";
        if (index === 0) cell.style.borderLeft = "none";
        return cell;
      })),
    ], { padding: "14px", marginBottom: "12px" }),
    evs.length ? null : muted("TrackWrestling lists no bouts for " + wrestler.name + " yet."),
    evs.map((event) => {
      const place = plOf(wid, event.id);
      const bouts = teamMatches().filter((match) => match.w === wid && match.e === event.id);
      const pend = state.stats.pending.filter((row) => row.w === wid && row.e === event.id);
      return card([
        h("div", { style: { padding: "10px 14px", background: "#1d1d1d", display: "flex", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
          h("div", { style: disp({ fontSize: "16px", minWidth: "0", overflowWrap: "anywhere" }) }, [event.name]),
          h("div", { style: { fontSize: "11px", color: MUT } }, [
            fmtD(event.date),
            place ? " · " : "",
            place ? h("b", { style: { color: RED } }, [ord(place) + " place"]) : null,
          ]),
        ]),
        bouts.map((match) => boutRow(match)),
        pend.map((row, index) => h("div", { style: { display: "flex", gap: "10px", alignItems: "center", padding: "10px 14px", borderTop: "1px solid " + LINE } }, [
          h("span", { style: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "26px", height: "26px", borderRadius: "999px", border: "1px dashed #555", color: MUT, fontSize: "11px", fontWeight: "800", flex: "0 0 auto" } }, ["?"]),
          h("div", { style: { minWidth: "0" } }, [
            h("div", { style: { fontWeight: "700", fontSize: "14px", color: "#cfcfcf" } }, ["No result posted" + (row.opp ? " · vs. " + row.opp : "")]),
            h("div", { style: { fontSize: "11px", color: MUT } }, [[row.wt ? row.wt + " lbs" : "", row.sch].filter(Boolean).join(" · ")]),
          ]),
        ])),
        h("div", { style: { padding: "8px 14px", borderTop: "1px solid " + LINE } }, [srcLinks(event.src)]),
      ], { overflow: "hidden", marginBottom: "10px" });
    }),
  ]);
}

function boutRow(match) {
  const kind = match.m === "BYE" ? "B" : match.m === "NC" ? "N" : match.r;
  const meta = [match.wt ? match.wt + " lbs" : "", match.lvl || "", match.rnd, match.sch && match.rnd.indexOf(match.sch) < 0 ? match.sch : ""].filter(Boolean).join(" · ");
  const editing = state.panel === "match:" + match.id;
  return h("div", {}, [
    h("div", { style: { display: "flex", gap: "10px", alignItems: "center", padding: "10px 14px", borderTop: "1px solid " + LINE } }, [
      badge(kind),
      h("div", { style: { minWidth: "0", flex: "1 1 auto" } }, [
        h("div", { style: { fontWeight: "700", fontSize: "14px", overflowWrap: "anywhere" } }, [bline(match)]),
        h("div", { style: { fontSize: "11px", color: MUT, overflowWrap: "anywhere" } }, [meta]),
      ]),
      state.unlocked ? h("div", { style: { display: "flex", gap: "6px", flex: "0 0 auto" } }, [
        ghostButton("Edit", () => startEditMatch(match), { minHeight: "32px", padding: "0 10px", fontSize: "12px" }),
        ghostButton(state.confirmDelete === match.id && !editing ? "Confirm delete" : "Delete", () => deleteMatch(match.id), { minHeight: "32px", padding: "0 10px", fontSize: "12px" }),
      ]) : null,
    ]),
    editing ? h("div", { style: { padding: "0 10px 10px" } }, [matchForm("edit", () => saveMatchEdit(match.id))]) : null,
  ]);
}

async function unlock() {
  state.setup = readHash().setup;
  if (!state.blob || state.blob.sealed !== true) {
    state.unlocked = false;
    state.token = "";
    state.checkingKey = false;
    state.keyFailed = false;
    render();
    return;
  }
  const hashKey = readHash().key;
  const stored = readStored();
  const keys = [];
  if (hashKey) keys.push(hashKey);
  if (stored && stored !== hashKey) keys.push(stored);
  if (!keys.length) {
    state.unlocked = false;
    state.token = "";
    state.checkingKey = false;
    state.keyFailed = false;
    render();
    return;
  }
  state.checkingKey = true;
  render();
  for (const key of keys) {
    try {
      const token = await openSeal(state.blob, key);
      state.token = token;
      state.unlocked = true;
      state.keyFailed = false;
      state.checkingKey = false;
      writeStored(key);
      render();
      return;
    } catch (err) { /* next key */ }
  }
  state.token = "";
  state.unlocked = false;
  state.checkingKey = false;
  state.keyFailed = true;
  render();
}

function readMQ() {
  state.wide = window.matchMedia("(min-width: 700px)").matches;
  state.roomy = window.matchMedia("(min-width: 360px)").matches;
}

async function boot() {
  state.setup = readHash().setup;
  render();
  try {
    const [statsText, blobText] = await Promise.all([
      loadText("data/stats.json", "./data/stats.json"),
      loadText("data/auth-blob.json", "./data/auth-blob.json"),
    ]);
    const stats = JSON.parse(statsText);
    const blob = JSON.parse(blobText);
    if (!stats || !Array.isArray(stats.wrestlers) || !Array.isArray(stats.matches) || !Array.isArray(stats.events)) {
      throw new Error("incomplete");
    }
    state.stats = stats;
    state.blob = blob && typeof blob === "object" ? blob : { sealed: false };
    state.loadError = "";
  } catch (err) {
    state.loadError = "Stats could not be loaded.";
    render();
    return;
  }
  readMQ();
  window.matchMedia("(min-width: 700px)").addEventListener("change", () => { readMQ(); render(); });
  window.matchMedia("(min-width: 360px)").addEventListener("change", () => { readMQ(); render(); });
  window.addEventListener("hashchange", () => { unlock(); });
  await unlock();
}

boot();
