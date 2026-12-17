export function emptySt() {
  return { W: 0, L: 0, pins: 0, techs: 0, byes: 0 };
}

export function addM(total, match) {
  if (match.m === "NC") return;
  if (match.m === "BYE") {
    total.W += 1;
    total.byes += 1;
    return;
  }
  if (match.r === "W") {
    total.W += 1;
    if (match.m === "FALL") total.pins += 1;
    if (match.m === "TECH") total.techs += 1;
  } else {
    total.L += 1;
  }
}

export function tally(list) {
  const total = emptySt();
  for (const match of list) addM(total, match);
  return total;
}

export function pcOf(wins, losses) {
  return wins + losses ? Math.round((wins / (wins + losses)) * 1000) / 10 : null;
}

export function pcTxt(wins, losses) {
  const pct = pcOf(wins, losses);
  if (pct === null) return "—";
  return (pct % 1 ? pct.toFixed(1) : String(pct)) + "%";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtD(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || "");
  return match ? MONTHS[+match[2] - 1] + " " + +match[3] + ", " + match[1] : date || "";
}

export function ord(n) {
  return n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : n + "th";
}

export const MNAME = {
  FALL: "Fall",
  TECH: "Tech Fall",
  MAJOR: "Major Dec.",
  DEC: "Decision",
  SV: "SV",
  FORFEIT: "Forfeit",
  BYE: "Bye",
  INJ: "Injury Default",
  MFF: "Medical Forfeit",
  NC: "No Contest",
};

export function bline(match) {
  const how = match.m === "BYE" ? "Bye" : (MNAME[match.m] || match.m) + (match.det ? " " + match.det : "");
  return how + (match.opp ? " · " + match.opp : "");
}

export function eventMap(stats) {
  return new Map(stats.events.map((event) => [event.id, event]));
}

export function matchesForGender(stats, gender) {
  const events = eventMap(stats);
  return stats.matches.filter((match) => {
    const event = events.get(match.e);
    return event && event.g === gender;
  });
}
