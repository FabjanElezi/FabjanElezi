// Builds the animated "squares" profile cards (dark + light) as SVG files.
// No dependencies. Run: node scripts/build.mjs
// With PROFILE_CARDS_TOKEN set it reads live numbers from the GitHub GraphQL API,
// otherwise it uses data/sample.json (for local previews).

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(readFileSync(join(ROOT, "profile.config.json"), "utf8"));
const OUT = join(ROOT, "cards");
mkdirSync(OUT, { recursive: true });

const W = 840;
const FONT = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

const THEMES = {
  dark: {
    bg: "#0b0b0d", border: "#24242a", text: "#e8e8ea", muted: "#8a8a94",
    red: "#ff2b2b", accent: "#ff5a5a",
    levels: ["#1b1416", "#4d1015", "#8c141b", "#cc1a22", "#ff2b2b"],
    shades: ["#ff2b2b", "#d01a22", "#9e1219", "#6e0d12", "#45090c", "#2a2a30"],
  },
  light: {
    bg: "#ffffff", border: "#e4e4e7", text: "#18181b", muted: "#6b6b74",
    red: "#d40f1b", accent: "#b0000b",
    levels: ["#f1eded", "#f8c3c6", "#ef8088", "#e0333d", "#b5000c"],
    shades: ["#d40f1b", "#e8434c", "#f07a81", "#f5a9ae", "#fad3d5", "#d4d4d8"],
  },
};

// ---------- helpers ----------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const d = (s) => `animation-delay:${s.toFixed(2)}s`;
const fmt = (n) => Number(n).toLocaleString("en-US");

function svg(h, t, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">
<style>
text{font-family:${FONT};fill:${t.text}}
.m{fill:${t.muted}}.r{fill:${t.red}}.b{font-weight:700}
.sq{opacity:0;animation:pop .4s cubic-bezier(.2,.8,.2,1.2) forwards;transform-box:fill-box;transform-origin:center}
.fd{opacity:0;animation:fd .6s ease-out forwards}
.cur{animation:blink 1s steps(1) infinite}
@keyframes pop{0%{opacity:0;transform:scale(.2)}100%{opacity:1;transform:scale(1)}}
@keyframes fd{to{opacity:1}}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.sq,.fd{animation:none;opacity:1}.cur{animation:none}}
</style>
<rect x=".5" y=".5" width="${W - 1}" height="${h - 1}" rx="10" fill="${t.bg}" stroke="${t.border}"/>
${body}
</svg>`;
}

function title(t, x, y, name, cmd, delay = 0) {
  return `<g class="fd" style="${d(delay)}"><rect x="${x}" y="${y - 11}" width="10" height="10" fill="${t.red}"/>
<text x="${x + 18}" y="${y}" font-size="15" class="b">${esc(name)}</text>
<text x="${x + 18 + name.length * 9.4 + 12}" y="${y}" font-size="13" class="m">${esc(cmd)}</text></g>`;
}

// 5x7 pixel font
const GLYPHS = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01111 10000 10000 10000 10000 10000 01111", D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01111 10000 10000 10011 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001",
  I: "11111 00100 00100 00100 00100 00100 11111", J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 11001 10101 10011 10001 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110", P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110", V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 11011 10001", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
  " ": "00000 00000 00000 00000 00000 00000 00000",
};

// small deterministic random (same picture every build)
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

// ---------- data ----------
async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.PROFILE_CARDS_TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-cards" },
    body: JSON.stringify({ query, variables }),
  });
  const j = await res.json();
  if (j.errors || !j.data) throw new Error(`GitHub API error (${res.status}): ${JSON.stringify(j.errors || j.message)}`);
  return j.data;
}

async function loadData() {
  if (!process.env.PROFILE_CARDS_TOKEN) {
    return JSON.parse(readFileSync(join(ROOT, "data", "sample.json"), "utf8"));
  }
  const q = `query($login:String!){user(login:$login){
    followers{totalCount}
    repositories(ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false,first:100){totalCount nodes{stargazerCount languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}
    pinnedItems(first:6,types:REPOSITORY){nodes{... on Repository{name description url primaryLanguage{name} repositoryTopics(first:3){nodes{topic{name}}}}}}
    contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions restrictedContributionsCount
      contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;
  const u = (await gql(q, { login: cfg.login })).user;
  const langs = {};
  let stars = 0;
  for (const r of u.repositories.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) langs[e.node.name] = (langs[e.node.name] || 0) + e.size;
  }
  const LV = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const c = u.contributionsCollection;
  return {
    live: true,
    followers: u.followers.totalCount,
    repos: u.repositories.totalCount,
    stars,
    commits: c.totalCommitContributions,
    prs: c.totalPullRequestContributions,
    issues: c.totalIssueContributions,
    total: c.contributionCalendar.totalContributions + c.restrictedContributionsCount,
    weeks: c.contributionCalendar.weeks.map((w) => w.contributionDays.map((x) => ({ date: x.date, n: x.contributionCount, l: LV[x.contributionLevel] ?? 0 }))),
    languages: Object.entries(langs).map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
    pinned: u.pinnedItems.nodes.map((p) => ({
      name: p.name, desc: p.description || "", url: p.url, lang: p.primaryLanguage?.name || "",
      tags: p.repositoryTopics.nodes.map((n) => n.topic.name),
    })),
  };
}

function streaks(weeks) {
  const days = weeks.flat();
  let longest = 0, run = 0;
  for (const x of days) { run = x.n > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let i = days.length - 1;
  if (i >= 0 && days[i].n === 0) i--; // today may still be empty
  let current = 0;
  while (i >= 0 && days[i].n > 0) { current++; i--; }
  return { current, longest };
}

// ---------- cards ----------
function header(t) {
  const portrait = existsSync(join(ROOT, "data", "portrait.json")) ? JSON.parse(readFileSync(join(ROOT, "data", "portrait.json"), "utf8")) : null;
  let body = "", x0 = 32;
  if (portrait) {
    const n = portrait.length, cell = Math.floor(190 / n);
    const pr = rng(7);
    const stops = [[0, [18, 0, 3]], [0.55, [214, 20, 28]], [1, [255, 128, 128]]];
    const col = (v) => {
      let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++;
      const [a, ca] = stops[i], [b, cb] = stops[i + 1], k = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return "#" + ca.map((c, j) => Math.round(c + (cb[j] - c) * k).toString(16).padStart(2, "0")).join("");
    };
    portrait.forEach((row, y) => row.forEach((v, x) => {
      if (v <= 0) return;
      body += `<rect class="sq" style="${d(0.1 + (x + y) * 0.008 + pr() * 0.12)}" x="${28 + x * cell}" y="${18 + y * cell}" width="${cell - 1}" height="${cell - 1}" fill="${col(v)}"/>`;
    }));
    x0 = 28 + n * cell + 30;
  }
  const cell = 11, step = 13, name = cfg.displayName.toUpperCase();
  const r = rng(42);
  [...name].forEach((ch, ci) => {
    const g = (GLYPHS[ch] || GLYPHS[" "]).split(" ");
    g.forEach((row, y) => [...row].forEach((bit, x) => {
      if (bit !== "1") return;
      const col = ci * 6 + x;
      body += `<rect class="sq" style="${d(0.15 + col * 0.03 + r() * 0.12)}" x="${x0 + col * step}" y="${30 + y * step}" width="${cell}" height="${cell}" rx="1" fill="${t.red}"/>`;
    }));
  });
  const ty = 30 + 7 * step + 30;
  body += `<g class="fd" style="${d(1.4)}"><text x="${x0}" y="${ty}" font-size="15" class="b">${esc(cfg.tagline)}</text>
<text x="${x0}" y="${ty + 22}" font-size="13" class="m">${esc(cfg.subline)}</text></g>
<rect class="cur" x="${x0 + cfg.tagline.length * 9.1 + 6}" y="${ty - 13}" width="9" height="16" fill="${t.red}"/>`;
  return svg(Math.max(ty + 44, portrait ? 30 + portrait.length * Math.floor(190 / portrait.length) : 0), t, body);
}

function about(t) {
  const y0 = 66, lh = 28, n = cfg.about.length;
  let body = title(t, 28, 36, "about", "git log --graph");
  body += `<rect class="fd" style="${d(0.3)}" x="35" y="${y0 - 6}" width="2" height="${(n - 1) * lh}" fill="${t.red}" opacity=".5"/>`;
  cfg.about.forEach((e, i) => {
    const y = y0 + i * lh, hash = createHash("sha1").update(e.msg).digest("hex").slice(0, 7);
    const date = e.date ? new Date(e.date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : "";
    body += `<rect class="sq" style="${d(0.4 + i * 0.18)}" x="31" y="${y - 10}" width="10" height="10" fill="${t.red}"/>
<g class="fd" style="${d(0.5 + i * 0.18)}"><text x="58" y="${y}" font-size="13"><tspan class="m">${hash}</tspan>${e.head ? ` <tspan class="r b">(HEAD -&gt; main)</tspan>` : ""} ${esc(e.msg)}</text>
<text x="${W - 28}" y="${y}" font-size="12" class="m" text-anchor="end">${esc(date)}</text></g>`;
  });
  return svg(y0 + (n - 1) * lh + 30, t, body);
}

function stack(t) {
  const per = 6, cw = (W - 56) / per;
  let body = title(t, 28, 36, "stack", `ls ~/stack | wc -l   ${cfg.stack.length}`);
  cfg.stack.forEach((s, i) => {
    const cx = 28 + (i % per) * cw + cw / 2, y = 62 + Math.floor(i / per) * 86;
    body += `<g class="sq" style="${d(0.3 + i * 0.07)}"><rect x="${cx - 22}" y="${y}" width="44" height="44" rx="6" fill="${s.bg}" stroke="${t.border}"/>
<text x="${cx}" y="${y + 28}" font-size="${s.abbr.length > 2 ? 13 : 17}" text-anchor="middle" class="b" style="fill:${s.fg}">${esc(s.abbr)}</text>
<text x="${cx}" y="${y + 62}" font-size="11" text-anchor="middle" class="m">${esc(s.label)}</text></g>`;
  });
  return svg(62 + Math.ceil(cfg.stack.length / per) * 86 + 6, t, body);
}

function stats(t, D) {
  const items = [["commits", D.commits], ["PRs", D.prs], ["issues", D.issues], ["stars", D.stars], ["repos", D.repos]];
  const max = Math.max(1, ...items.map((x) => x[1])), H = 12, sq = 12, gap = 3, base = 78 + H * (sq + gap);
  let body = title(t, 28, 36, "stats", "gh api user");
  items.forEach(([label, v], i) => {
    const x = 40 + i * 76, n = v > 0 ? Math.max(1, Math.round(Math.sqrt(v / max) * H)) : 0;
    for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++)
      body += `<rect class="sq" style="${d(0.3 + i * 0.12 + k * 0.05)}" x="${x + c * (sq + gap)}" y="${base - (k + 1) * (sq + gap)}" width="${sq}" height="${sq}" fill="${t.levels[Math.min(4, 1 + Math.floor((k / H) * 4))]}"/>`;
    body += `<g class="fd" style="${d(0.6 + i * 0.12 + n * 0.05)}"><text x="${x + 21}" y="${base - n * (sq + gap) - 8}" font-size="14" text-anchor="middle" class="b">${fmt(v)}</text></g>
<text x="${x + 21}" y="${base + 18}" font-size="11" text-anchor="middle" class="m">${label}</text>`;
  });
  // languages: 10x10 grid
  const L = D.languages, tot = L.reduce((a, b) => a + b.size, 0) || 1;
  const top = L.slice(0, 5).map((l) => ({ name: l.name, p: l.size / tot }));
  const rest = 1 - top.reduce((a, b) => a + b.p, 0);
  if (rest > 0.005) top.push({ name: "Other", p: rest });
  const cells = [];
  top.forEach((l, i) => { for (let k = 0; k < Math.round(l.p * 100); k++) cells.push(i); });
  while (cells.length < 100) cells.push(top.length - 1);
  const gx = 470;
  body += title(t, gx, 36, "languages", "by bytes");
  cells.slice(0, 100).forEach((li, k) => {
    const x = k % 10, y = Math.floor(k / 10);
    body += `<rect class="sq" style="${d(0.4 + k * 0.012)}" x="${gx + x * 16}" y="${62 + y * 16}" width="13" height="13" fill="${t.shades[li]}"/>`;
  });
  top.forEach((l, i) => {
    body += `<g class="fd" style="${d(1.2 + i * 0.1)}"><rect x="${gx + 180}" y="${70 + i * 24}" width="11" height="11" fill="${t.shades[i]}"/>
<text x="${gx + 198}" y="${80 + i * 24}" font-size="12">${esc(l.name)}</text>
<text x="${W - 28}" y="${80 + i * 24}" font-size="12" text-anchor="end" class="m">${(l.p * 100).toFixed(1)}%</text></g>`;
  });
  return svg(base + 34, t, body);
}

function streak(t, D) {
  const s = streaks(D.weeks), sq = 10, st = 12, x0 = 64, y0 = 72;
  let body = title(t, 28, 36, "streak", "git log --since='1 year'");
  ["Mon", "Wed", "Fri"].forEach((n, i) => (body += `<text x="${x0 - 10}" y="${y0 + (1 + i * 2) * st + 9}" font-size="10" text-anchor="end" class="m">${n}</text>`));
  let lastM = -1;
  D.weeks.forEach((w, wi) => {
    const m = new Date(w[0].date + "T00:00:00Z").getUTCMonth();
    if (m !== lastM && wi < D.weeks.length - 2) {
      body += `<text x="${x0 + wi * st}" y="${y0 - 8}" font-size="10" class="m">${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m]}</text>`;
      lastM = m;
    }
    w.forEach((day) => {
      const dow = new Date(day.date + "T00:00:00Z").getUTCDay();
      body += `<rect class="sq" style="${d(0.2 + wi * 0.025)}" x="${x0 + wi * st}" y="${y0 + dow * st}" width="${sq}" height="${sq}" rx="1.5" fill="${t.levels[day.l]}"/>`;
    });
  });
  const rx = x0 + 53 * st + 22;
  const block = (y, big, small) => `<text x="${rx}" y="${y}" font-size="20" class="r b">${big}</text><text x="${rx}" y="${y + 16}" font-size="10" class="m">${small}</text>`;
  body += `<g class="fd" style="${d(1.6)}">${block(y0 + 14, fmt(D.total), "contributions")}${block(y0 + 50, s.current + " days", "current streak")}</g>`;
  body += `<g class="fd" style="${d(1.8)}">${block(y0 + 86, s.longest + " days", "longest streak")}</g>`;
  return svg(y0 + 7 * st + 46, t, body);
}

function wrap(text, n) {
  const out = [""];
  for (const w of text.split(" ")) {
    if ((out[out.length - 1] + " " + w).trim().length > n) out.push(w);
    else out[out.length - 1] = (out[out.length - 1] + " " + w).trim();
  }
  return out.slice(0, 2);
}

function project(t, p, i) {
  const PW = 412, PH = 150;
  const lines = wrap(p.desc, 50);
  const tags = (p.tags || []).slice(0, 3);
  let body = `<g class="sq" style="${d(0.1 + i * 0.1)}">
<rect x="18" y="22" width="12" height="15" rx="2" fill="none" stroke="${t.muted}" stroke-width="1.6"/><rect x="21" y="26" width="6" height="2" fill="${t.muted}"/></g>
<g class="fd" style="${d(0.2 + i * 0.1)}"><text x="40" y="35" font-size="16" class="r b">${esc(p.name)}</text>
<text x="${48 + p.name.length * 10}" y="34" font-size="10" class="m">Public</text>`;
  [0, 1, 2].forEach((k) => (body += `<rect x="${PW - 54 + k * 11}" y="25" width="8" height="8" fill="${t.red}" opacity="${1 - k * 0.3}"/>`));
  lines.forEach((l, k) => (body += `<text x="18" y="${68 + k * 19}" font-size="12.5">${esc(l)}</text>`));
  let tx = 18;
  if (p.lang) { body += `<rect x="${tx}" y="${PH - 30}" width="10" height="10" rx="5" fill="${t.red}"/><text x="${tx + 16}" y="${PH - 21}" font-size="11.5" class="b">${esc(p.lang)}</text>`; tx += 26 + p.lang.length * 7.5; }
  tags.forEach((g) => { body += `<text x="${tx}" y="${PH - 21}" font-size="11" class="m">${esc(g)}</text>`; tx += 16 + g.length * 7; });
  body += "</g>";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}">
<style>text{font-family:${FONT};fill:${t.text}}.m{fill:${t.muted}}.r{fill:${t.red}}.b{font-weight:700}
.sq{opacity:0;animation:pop .4s ease-out forwards;transform-box:fill-box;transform-origin:center}.fd{opacity:0;animation:fd .6s ease-out forwards}
@keyframes pop{0%{opacity:0;transform:scale(.2)}100%{opacity:1;transform:scale(1)}}@keyframes fd{to{opacity:1}}
@media (prefers-reduced-motion:reduce){.sq,.fd{animation:none;opacity:1}}</style>
<rect x=".5" y=".5" width="${PW - 1}" height="${PH - 1}" rx="10" fill="${t.bg}" stroke="${t.border}"/>${body}</svg>`;
}

function push(t, D) {
  const n = 48, objs = D.total || 0;
  let body = `<text x="28" y="34" font-size="13"><tspan class="r b">$</tspan> git push origin main</text>`;
  for (let k = 0; k < n; k++) body += `<rect class="sq" style="${d(0.3 + k * 0.035)}" x="${28 + k * 13}" y="48" width="10" height="10" fill="${t.red}"/>`;
  body += `<text class="fd" style="${d(0.3 + n * 0.035)}" x="${28 + n * 13 + 10}" y="58" font-size="11"><tspan class="m">100% (${fmt(objs)}/${fmt(objs)}), done.</tspan></text>`;
  return svg(78, t, body);
}

// ---------- main ----------
const D = await loadData();
D.languages = [...D.languages].sort((a, b) => b.size - a.size);
// show the pinned repos; texts from profile.config.json win over the GitHub ones
const fill = (p) => {
  const c = cfg.projects.find((x) => x.name === p.name) || {};
  return { ...p, desc: c.desc || p.desc || "", lang: c.lang || p.lang || "", tags: c.tags || p.tags || [] };
};
const projects = D.pinned && D.pinned.length ? D.pinned.map(fill) : cfg.projects;
for (const [mode, t] of Object.entries(THEMES)) {
  writeFileSync(join(OUT, `header-${mode}.svg`), header(t));
  writeFileSync(join(OUT, `about-${mode}.svg`), about(t));
  writeFileSync(join(OUT, `stack-${mode}.svg`), stack(t));
  writeFileSync(join(OUT, `stats-${mode}.svg`), stats(t, D));
  writeFileSync(join(OUT, `streak-${mode}.svg`), streak(t, D));
  writeFileSync(join(OUT, `push-${mode}.svg`), push(t, D));
  projects.slice(0, 4).forEach((p, i) => writeFileSync(join(OUT, `project-${i + 1}-${mode}.svg`), project(t, p, i)));
}
console.log(`cards written (${D.live ? "live GitHub data" : "sample data"}), projects: ${projects.slice(0, 4).map((p) => p.name).join(", ")}`);
