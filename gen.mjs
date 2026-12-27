// Builds the profile cards (cards/*.svg) from live GitHub data.
// Run: node gen.mjs  (needs the gh CLI, signed in or GH_TOKEN set)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const LOGIN = 'inmsuvo';
const W = 840;
const A = JSON.parse(readFileSync(new URL('avatar.json', import.meta.url), 'utf8'));
const DEFAULT_THEME = {
  bg: '#0C1024',
  line: '#1E2747',
  text: '#E6EDFF',
  dim: '#8C97B8',
  blue: '#5D80F2',
  ink: '#3D5FD6',
  b300: '#98B2FA',
  b200: '#BED0FE',
  b100: '#D6E2FF',
  b700: '#273C8D',
  empty: '#161D3A',
  ramp: ['#22357F', '#2C47A8', '#3D5FD6', '#5D80F2', '#7E9BF6', '#98B2FA', '#BED0FE', '#E6EDFF'],
};
const C = { ...DEFAULT_THEME, ...(A.theme || {}) };
const FONT = `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
const PINS = ['your-friend', 'PlayTube', 'apk-fortify', 'LocalLLM', 'chitralipi', 'PrismRec'];

// Fallback descriptions when a repo doesn't have a GitHub description set yet.
const DESC = {
  'your-friend': 'Personal AI agent app for Android with a live animated character',
  PlayTube: 'Android app built with Kotlin and Jetpack Compose, with a liquid glass UI',
  'apk-fortify': 'On-device Android APK protector, converter toolkit & REPACK studio',
  LocalLLM: 'Run an open-source LLM on-device inside an Android background service',
  chitralipi: 'Open-source image-to-text-string format and library, C++ core',
  PrismRec: '1080p60 Android screen recorder with C++ NDK physics & Compose UI',
  FreeDeepsek: 'Exposes DeepSeek web as a local OpenAI-compatible API',
  FreeGemini: 'Exposes Gemini web as a local OpenAI-compatible API with round-robin accounts',
  unshield: 'On-device APK analysis, RePack, PVM & local MITM suite',
};

// Newest first; edit these lines to tell your story.
const LOG = [
  ['2026-12-19', 'feat: unshield, on-device APK analysis & local MITM suite'],
  ['2026-12-14', 'feat: PrismRec, 1080p60 recorder with C++ cursor physics'],
  ['2026-12-03', 'feat: apk-fortify, native C++ APK protector & REPACK studio'],
  ['2026-11-30', 'feat: PlayTube, Kotlin & Compose app with liquid glass UI'],
  ['2026-11-04', 'feat: FreeGemini, local OpenAI-compatible Gemini web API'],
  ['2026-10-31', 'feat: chitralipi, image-to-text format & C++ core library'],
  ['2026-10-30', 'feat: FreeDeepsek, local OpenAI-compatible DeepSeek API'],
  ['2026-10-23', 'feat: your-friend, Android AI agent with animated character'],
  ['2026-10-22', 'feat: LocalLLM, on-device LLM in an Android background service'],
  ['2025-05-19', 'init: joined GitHub, building from my phone, India'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const svg = (h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" font-family="${FONT}">
<style>
.t{fill:${C.text}}.d{fill:${C.dim}}.b{fill:${C.blue}}.l{fill:${C.b300}}
.in{opacity:0;animation:in .5s ease forwards}@keyframes in{to{opacity:1}}
.sl{opacity:0;animation:sl .5s ease forwards}@keyframes sl{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
.pop{opacity:0;transform-box:fill-box;transform-origin:center;animation:pop .5s cubic-bezier(.3,1.6,.5,1) forwards}@keyframes pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
.cur{animation:blink 1s steps(1) infinite}@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.in,.sl,.pop,.cur,.grow{animation:none!important;opacity:1!important;transform:none!important}}
</style>
<rect x=".5" y=".5" width="${W - 1}" height="${h - 1}" rx="12" fill="${C.bg}" stroke="${C.line}"/>
${body}</svg>`;
const head = (y, label, cmd) => `<rect x="28" y="${y - 10}" width="10" height="10" fill="${C.blue}"/><text x="46" y="${y}" font-size="15" font-weight="700" class="t">${label}</text><text x="${54 + label.length * 9.2}" y="${y}" font-size="13" class="d">${esc(cmd)}</text>`;

// A number that counts up from 0: one <text> per frame, each shown for its moment with SMIL <set>.
const countUp = (v, begin, dur, attrs, fmt = (n) => n.toLocaleString('en')) => {
  const F = 14, vals = [...new Set(Array.from({ length: F + 1 }, (_, k) => Math.round(v * (1 - (1 - k / F) ** 3))))], step = dur / (vals.length - 1 || 1);
  return vals.map((n, k) => `<text ${attrs} opacity="0">${fmt(n)}<set attributeName="opacity" to="1" begin="${(begin + k * step).toFixed(2)}s"/>${k < vals.length - 1 ? `<set attributeName="opacity" to="0" begin="${(begin + (k + 1) * step).toFixed(2)}s"/>` : ''}</text>`).join('');
};

mkdirSync(new URL('cards', import.meta.url), { recursive: true });
const save = (name, s) => writeFileSync(new URL(`cards/${name}.svg`, import.meta.url), s);

// 5x7 pixel font
const GLYPH = {
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
};
const pixelWord = (word, x0, y0, cell) => {
  let out = '', i = 0;
  for (const [n, ch] of [...word].entries())
    GLYPH[ch].forEach((row, r) => [...row].forEach((on, c) => {
      if (on === '1') out += `<rect class="in" style="animation-delay:${(0.15 + (i++) * 0.015).toFixed(3)}s" x="${x0 + (n * 6 + c) * cell}" y="${y0 + r * cell}" width="${cell - 2}" height="${cell - 2}" fill="${C.blue}"/>`;
    }));
  return out;
};

const q = `query($login:String!){user(login:$login){name bio location createdAt
  pullRequests{totalCount} issues{totalCount}
  contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}
  repositories(first:100,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){totalCount nodes{name description url stargazerCount primaryLanguage{name}
    languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}}`;
const u = JSON.parse(execFileSync('gh', ['api', 'graphql', '-f', `query=${q}`, '-F', `login=${LOGIN}`], { encoding: 'utf8' })).data.user;
const repos = u.repositories.nodes;

// 1. Header: photo redrawn as small themed pixels from avatar.json
const cell = 210 / A.n, dot = (cell - 0.45).toFixed(2), paths = Array(A.levels).fill('');
A.rows.forEach((row, y) => [...row].forEach((v, x) => { if (v !== '0') paths[v - 1] += `M${(28 + x * cell).toFixed(2)} ${(28 + y * cell).toFixed(2)}h${dot}v${dot}h-${dot}z`; }));
const ramp = C.ramp || DEFAULT_THEME.ramp;
const photo = paths.map((d, i) => d ? `<path class="in" style="animation-delay:${(0.1 + i * 0.08).toFixed(2)}s" fill="${ramp[Math.round((i * (ramp.length - 1)) / (A.levels - 1))]}" d="${d}"/>` : '').join('');
save('header', svg(266, `
${photo}
${pixelWord('SUVO', 272, 36, 16)}
<text x="272" y="182" font-size="16" class="t in" style="animation-delay:.9s">${esc(u.name || LOGIN)} · building Android &amp; AI apps from my phone</text>
<text x="272" y="210" font-size="13" class="d in" style="animation-delay:1.1s"><tspan fill="${C.blue}">■</tspan> ${esc(u.location || 'India')}   <tspan fill="${C.blue}">■</tspan> t.me/inmsuvo   <tspan fill="${C.blue}">■</tspan> on GitHub since ${u.createdAt.slice(0, 4)}</text>
<text x="272" y="238" font-size="13" class="l in" style="animation-delay:1.3s">$ whoami<tspan class="cur" fill="${C.blue}"> ▌</tspan></text>`));

// 2. About as a git log
const rows = LOG.map(([date, msg], i) => {
  const y = 72 + i * 26, hash = createHash('sha1').update(msg).digest('hex').slice(0, 7);
  const tag = i === 0 ? `<tspan fill="${C.b300}">(HEAD → main) </tspan>` : '';
  return `<g class="sl" style="animation-delay:${(0.2 + i * 0.12).toFixed(2)}s"><circle cx="44" cy="${y - 4}" r="5" fill="${i === 0 ? C.blue : C.bg}" stroke="${C.blue}" stroke-width="2"/>
<text x="62" y="${y}" font-size="13"><tspan fill="${C.blue}">${hash}</tspan>  ${tag}<tspan class="t">${esc(msg)}</tspan></text><text x="${W - 28}" y="${y}" font-size="12" text-anchor="end" class="d">${date}</text></g>`;
}).join('\n');
save('about', svg(72 + LOG.length * 26 + 6, `${head(38, 'about', 'git log --graph --oneline')}
<path d="M44 68V${72 + (LOG.length - 1) * 26 - 4}" stroke="${C.b700}" stroke-width="2"/>${rows}`));

// 3. Stack
const STACK = ['Java', 'Kotlin', 'C++', 'Android', 'Compose', 'Python', 'Node.js', 'HTML', 'JavaScript', 'C', 'Firebase', 'NDK'];
const tiles = STACK.map((s, i) => {
  const x = 28 + (i % 6) * 133, y = 60 + Math.floor(i / 6) * 58;
  const fs = s.length > 8 ? 11 : 13;
  return `<g class="pop" style="animation-delay:${(0.3 + i * 0.07).toFixed(2)}s"><rect x="${x}" y="${y}" width="122" height="46" rx="8" fill="${C.empty}" stroke="${C.line}"/><rect x="${x + 12}" y="${y + 14}" width="18" height="18" rx="4" fill="${C.blue}"/><text x="${x + 21}" y="${y + 27}" font-size="10" font-weight="700" text-anchor="middle" fill="${C.bg}">${esc(s.slice(0, 2))}</text><text x="${x + 38}" y="${y + 28}" font-size="${fs}" class="t">${esc(s)}</text></g>`;
}).join('');
save('stack', svg(186, `${head(38, 'stack', 'ls ~/stack | wc -l  → ' + STACK.length)}${tiles}`));

// 4. Stats + languages
const st = [
  ['commits', u.contributionsCollection.totalCommitContributions],
  ['PRs', u.pullRequests.totalCount],
  ['issues', u.issues.totalCount],
  ['stars', repos.reduce((a, r) => a + r.stargazerCount, 0)],
  ['repos', u.repositories.totalCount],
];
const max = Math.max(...st.map(([, v]) => Math.sqrt(v)), 1);
const bars = st.map(([k, v], i) => {
  const h = Math.max(6, (Math.sqrt(v) / max) * 150), x = 40 + i * 74, y = 230 - h;
  return `<rect x="${x}" y="${y}" width="50" height="${h}" rx="3" fill="${i ? C.ink : C.blue}"><animate attributeName="height" from="0" to="${h}" dur=".9s" begin="${0.1 + i * 0.1}s" fill="freeze"/><animate attributeName="y" from="230" to="${y}" dur=".9s" begin="${0.1 + i * 0.1}s" fill="freeze"/></rect>${countUp(v, 0.1 + i * 0.1, 0.9, `x="${x + 25}" y="${y - 8}" font-size="14" font-weight="700" text-anchor="middle" class="t"`)}<text x="${x + 25}" y="252" font-size="12" text-anchor="middle" class="d">${k}</text>`;
}).join('');
const lang = {};
for (const r of repos) for (const e of r.languages.edges) lang[e.node.name] = (lang[e.node.name] || 0) + e.size;
const tot = Object.values(lang).reduce((a, b) => a + b, 0) || 1;
const top = Object.entries(lang).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, s]) => [n, s / tot]);
const shades = [C.blue, C.ink, C.b300, C.b200, C.b700];
const counts = top.map(([, p]) => Math.round(p * 100));
counts.push(Math.max(0, 100 - counts.reduce((a, b) => a + b, 0)));
let cells = '', k = 0;
counts.forEach((n, li) => { for (let j = 0; j < n && k < 100; j++, k++) cells += `<rect class="in" style="animation-delay:${(0.4 + k * 0.014).toFixed(3)}s" x="${448 + (k % 10) * 17}" y="${72 + Math.floor(k / 10) * 17}" width="14" height="14" rx="2" fill="${shades[li] || C.empty}"/>`; });
const legend = top.map(([n, p], i) => `<g class="sl" style="animation-delay:${(0.6 + i * 0.15).toFixed(2)}s"><rect x="636" y="${84 + i * 24}" width="10" height="10" fill="${shades[i]}"/><text x="654" y="${93 + i * 24}" font-size="13" class="t">${esc(n)}</text><text x="${W - 28}" y="${93 + i * 24}" font-size="13" text-anchor="end" class="d">${(p * 100).toFixed(1)}%</text></g>`).join('');
save('stats', svg(276, `${head(38, 'stats', 'last 12 months')}${bars}
<text x="448" y="60" font-size="13" class="d">languages · public repos</text>${cells}${legend}`));

// 5. Streak heatmap
const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const lvl = { NONE: C.empty, FIRST_QUARTILE: C.b700, SECOND_QUARTILE: C.ink, THIRD_QUARTILE: C.blue, FOURTH_QUARTILE: C.b300 };
let heat = '', longest = 0, run = 0;
u.contributionsCollection.contributionCalendar.weeks.forEach((w, wi) => w.contributionDays.forEach((d) => {
  heat += `<rect class="in" style="animation-delay:${(0.2 + wi * 0.045).toFixed(3)}s" x="${64 + wi * 14}" y="${70 + new Date(d.date).getUTCDay() * 14}" width="11" height="11" rx="2" fill="${lvl[d.contributionLevel]}"/>`;
}));
for (const d of days) { run = d.contributionCount ? run + 1 : 0; longest = Math.max(longest, run); }
let cur = 0;
const rev = [...days].reverse();
if (rev.length && !rev[0].contributionCount) rev.shift();
for (const d of rev) { if (!d.contributionCount) break; cur++; }
const total = u.contributionsCollection.contributionCalendar.totalContributions;
const dn = ['', 'Mon', '', 'Wed', '', 'Fri', ''].map((t, i) => t && `<text x="28" y="${80 + i * 14}" font-size="10" class="d">${t}</text>`).join('');
save('streak', svg(222, `${head(38, 'streak', 'git log --since="1 year ago" | wc -l')}${dn}${heat}
<text x="64" y="200" font-size="13" class="t in" style="animation-delay:2.7s"><tspan fill="${C.b300}" font-weight="700">${total.toLocaleString('en')}</tspan> contributions   <tspan fill="${C.b300}" font-weight="700">${cur}</tspan> day current streak   <tspan fill="${C.b300}" font-weight="700">${longest}</tspan> day longest</text>`));

// 6. Project cards (one SVG each so every card can link to its repo)
const wrap = (s, n) => {
  const out = []; let line = '';
  for (const w of s.split(' ')) {
    if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  out.push(line.trim());
  return out.slice(0, 3).map((l, i, a) => (i === 2 && a.length === 3 && s.length > 3 * n ? l.slice(0, n - 1) + '…' : l));
};
const byName = Object.fromEntries(repos.map((r) => [r.name, r]));
const pins = PINS.map((n) => byName[n]).filter(Boolean);
pins.forEach((r, i) => {
  const text = r.description || DESC[r.name] || '';
  const lines = wrap(text, 46).map((l, j) => `<text x="22" y="${66 + j * 19}" font-size="12.5" fill="${C.dim}">${esc(l)}</text>`).join('');
  writeFileSync(new URL(`cards/repo-${i + 1}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="410" height="150" viewBox="0 0 410 150" font-family="${FONT}">
<style>.pop{opacity:0;transform-box:fill-box;transform-origin:center;animation:pop .55s cubic-bezier(.3,1.6,.5,1) ${(0.2 + i * 0.18).toFixed(2)}s forwards}@keyframes pop{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.pop{animation:none;opacity:1}}</style><g class="pop">
<rect x=".5" y=".5" width="409" height="149" rx="12" fill="${C.bg}" stroke="${C.line}"/><rect x="22" y="22" width="4" height="18" fill="${C.blue}"/>
<text x="34" y="36" font-size="15" font-weight="700" fill="${C.text}">${esc(r.name)}</text>${lines}
<circle cx="27" cy="127" r="5" fill="${C.blue}"/><text x="38" y="131" font-size="12" fill="${C.b300}">${esc(r.primaryLanguage?.name || '')}</text><text x="388" y="131" font-size="12" text-anchor="end" fill="${C.dim}">★ ${r.stargazerCount}</text></g></svg>`);
});

// 7. Footer: git push progress bar
save('push', svg(96, `<text x="28" y="40" font-size="14" class="t"><tspan fill="${C.blue}">$</tspan> git push origin main</text>
<text x="28" y="66" font-size="13" class="d">Writing objects:</text>
${countUp(100, 0, 2.4, 'x="204" y="66" font-size="13" text-anchor="end" fill="' + C.b300 + '"', (n) => n + '%')}
<text x="214" y="66" font-size="13" class="d">(${u.repositories.totalCount}/${u.repositories.totalCount})</text><text x="290" y="66" font-size="13" fill="${C.blue}" class="in" style="animation-delay:2.5s">done.</text>
<rect x="420" y="55" width="392" height="12" rx="3" fill="${C.empty}"/><rect x="420" y="55" width="392" height="12" rx="3" fill="${C.blue}"><animate attributeName="width" from="0" to="392" dur="2.4s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".2 .7 .3 1"/></rect>`));

console.log('cards written:', pins.length, 'repos,', total, 'contributions');
