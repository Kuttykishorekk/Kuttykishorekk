import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const configPath = path.join(__dirname, "config.json");
const dataPath = path.join(__dirname, "data", "github.json");
const avatarPath = path.join(__dirname, "avatar.jpg");
const cardsDir = path.join(__dirname, "cards");
const readmePath = path.join(repoRoot, "README.md");

const font400Path = path.join(
  repoRoot,
  "node_modules",
  "@fontsource",
  "jetbrains-mono",
  "files",
  "jetbrains-mono-latin-400-normal.woff2"
);
const font700Path = path.join(
  repoRoot,
  "node_modules",
  "@fontsource",
  "jetbrains-mono",
  "files",
  "jetbrains-mono-latin-700-normal.woff2"
);

const config = JSON.parse(await fs.readFile(configPath, "utf8"));
const font400Raw = await fs.readFile(font400Path);
const font700Raw = await fs.readFile(font700Path);

// Fallback sample data (never invented as real — always labeled "Sample data")
function buildSampleData() {
  const days = [];
  const today = new Date("2026-12-15T00:00:00Z");
  let rng = 421337;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  for (let i = 364; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const r = rand();
    const inSampleStreak = i >= 120 && i <= 141;
    let count = 0;
    let level = 0;
    if (inSampleStreak) {
      count = 2 + Math.floor(rand() * 8);
      level = count >= 8 ? 4 : count >= 5 ? 3 : count >= 3 ? 2 : 1;
    } else if (i <= 5) {
      count = 1 + Math.floor(rand() * 5);
      level = count >= 4 ? 3 : 2;
    } else if (r > 0.38) {
      count = 1 + Math.floor(rand() * 9);
      level = count >= 8 ? 4 : count >= 5 ? 3 : count >= 3 ? 2 : 1;
    }
    days.push({ date: iso, count, level });
  }
  const total = days.reduce((s, d) => s + d.count, 0);
  return { isSample: true, calendar: { total, days } };
}

let ghData;
try {
  ghData = JSON.parse(await fs.readFile(dataPath, "utf8"));
  ghData.isSample = false;
  console.log("Loaded live GitHub data from profile/data/github.json");
} catch {
  ghData = buildSampleData();
  console.log("No profile/data/github.json — rendering with labeled sample data.");
}

// ---------- Helpers ----------

function esc(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function formatDateShort(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

const fontCache = new Map();
async function fontFaceCss(text, { includeBold = true } = {}) {
  const uniq = [...new Set(text + " 0123456789.-+->/()[]%:,&@#•·")].sort().join("");
  const key = `${includeBold ? "B" : "R"}:${uniq}`;
  if (fontCache.has(key)) return fontCache.get(key);

  const sub400 = await subsetFont(font400Raw, uniq, { targetFormat: "woff2" });
  let css = `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${sub400.toString("base64")}) format('woff2');}`;
  if (includeBold) {
    const sub700 = await subsetFont(font700Raw, uniq, { targetFormat: "woff2" });
    css += `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:700;src:url(data:font/woff2;base64,${sub700.toString("base64")}) format('woff2');}`;
  }
  fontCache.set(key, css);
  return css;
}

function renderIconSvg(slug, x, y, size, color) {
  const scale = (size / 24).toFixed(4);
  if (slug === "globe") {
    return `<g transform="translate(${x},${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></g>`;
  }
  if (slug === "linkedin") {
    return `<g transform="translate(${x},${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 10v7M8 7v.01M12 17v-4a2.5 2.5 0 0 1 5 0v4M12 10v7"/></g>`;
  }
  if (slug === "mail") {
    return `<g transform="translate(${x},${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></g>`;
  }
  const key = "si" + slug[0].toUpperCase() + slug.slice(1);
  const siPath = simpleIcons[key]?.path;
  if (siPath) {
    return `<g transform="translate(${x},${y}) scale(${scale})"><path d="${siPath}" fill="${color}"/></g>`;
  }
  return "";
}

// ---------- 5x7 Pixel Font ----------
const FONT_5X7 = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

// ---------- Avatar Grid (40x40) with Dual-Background Flood Fill ----------
// Cleanly removes both the warm amber left wall and cool grey right wall
// from the split portrait while keeping hair, face, and neckline sharp.
async function loadAvatarGrid(size = 40) {
  const { data } = await sharp(avatarPath)
    .resize(size, size, { fit: "cover", position: "attention" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgb = (x, y) => {
    const i = (y * size + x) * 3;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

  // Sample average color from left edge (warm wall) and right edge (cool grey wall)
  const avg = (pts) => [
    pts.reduce((s, p) => s + p[0], 0) / pts.length,
    pts.reduce((s, p) => s + p[1], 0) / pts.length,
    pts.reduce((s, p) => s + p[2], 0) / pts.length,
  ];
  const leftSamples = [];
  const rightSamples = [];
  for (let y = 0; y < Math.floor(size * 0.8); y++) {
    leftSamples.push(rgb(0, y), rgb(1, y));
    rightSamples.push(rgb(size - 1, y), rgb(size - 2, y));
  }
  const leftBg = avg(leftSamples);
  const rightBg = avg(rightSamples);

  const isBg = new Uint8Array(size * size);
  const visited = new Uint8Array(size * size);
  const queue = [];

  // Flood-fill from left side matching warm amber wall
  for (let y = 0; y < Math.floor(size * 0.88); y++) queue.push([0, y, "L"]);
  for (let x = 0; x < Math.floor(size * 0.45); x++) queue.push([x, 0, "L"]);

  // Flood-fill from right side matching cool grey wall
  for (let y = 0; y < Math.floor(size * 0.88); y++) queue.push([size - 1, y, "R"]);
  for (let x = Math.floor(size * 0.6); x < size; x++) queue.push([x, 0, "R"]);

  while (queue.length) {
    const [x, y, side] = queue.shift();
    if (x < 0 || x >= size || y < 0 || y >= size) continue;
    const idx = y * size + x;
    if (visited[idx]) continue;
    const [r, g, b] = rgb(x, y);
    const ref = side === "L" ? leftBg : rightBg;
    const dist = Math.hypot(r - ref[0], g - ref[1], b - ref[2]);
    const l = luma(r, g, b);

    // Exclude face center, dark hair, and bright white t-shirt near the bottom
    const inFaceZone = x >= 11 && x <= 29 && y >= 10 && y <= 31;
    const matchesLeft = side === "L" && !inFaceZone && dist < 30 && r > g && g > b && l > 110 && l < 210 && y < size * 0.9;
    const matchesRight = side === "R" && !inFaceZone && dist < 36 && Math.abs(r - b) < 16 && l > 85 && l < 195 && y < size * 0.9;

    if (!matchesLeft && !matchesRight) continue;
    visited[idx] = 1;
    isBg[idx] = 1;
    queue.push([x + 1, y, side], [x - 1, y, side], [x, y + 1, side], [x, y - 1, side]);
  }

  // Percentile contrast stretch on foreground pixels
  const fgLumas = [];
  const rawLuma = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const [r, g, b] = rgb(x, y);
      const l = luma(r, g, b);
      rawLuma[idx] = l;
      if (!isBg[idx]) fgLumas.push(l);
    }
  }
  fgLumas.sort((a, b) => a - b);
  const pLow = fgLumas[Math.floor(fgLumas.length * 0.04)] ?? 0;
  const pHigh = fgLumas[Math.floor(fgLumas.length * 0.95)] ?? 255;
  const span = Math.max(1, pHigh - pLow);

  const grid = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      if (isBg[idx]) {
        row.push(-1);
      } else {
        const norm = Math.max(0, Math.min(1, (rawLuma[idx] - pLow) / span));
        row.push(Math.min(6, Math.floor(Math.pow(norm, 0.88) * 7)));
      }
    }
    grid.push(row);
  }
  return { size, grid };
}

const avatar = await loadAvatarGrid(40);

// ---------- Streak Computation ----------
function computeStreaks(days) {
  let longest = 0;
  let longestStart = "";
  let longestEnd = "";
  let cur = 0;
  let curStart = "";
  for (const d of days) {
    if (d.count > 0) {
      if (cur === 0) curStart = d.date;
      cur++;
      if (cur > longest) {
        longest = cur;
        longestStart = curStart;
        longestEnd = d.date;
      }
    } else {
      cur = 0;
    }
  }
  let current = 0;
  let currentEnd = "";
  let currentStart = "";
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  while (i >= 0 && days[i].count > 0) {
    if (current === 0) currentEnd = days[i].date;
    currentStart = days[i].date;
    current++;
    i--;
  }
  return { longest, longestStart, longestEnd, current, currentStart, currentEnd };
}

function sampleBadge(x, y, theme) {
  if (!ghData.isSample) return "";
  return `<g>
    <rect x="${x}" y="${y}" width="86" height="22" rx="6" fill="${theme.squares[1]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="${x + 43}" y="${y + 14.5}" text-anchor="middle" font-size="10" font-weight="700" fill="${theme.muted}">Sample data</text>
  </g>`;
}

function svgShell({ width, height, title, fontCss, theme, extraCss, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>
${fontCss}
* { box-sizing: border-box; }
text { font-family: 'JetBrains Mono', monospace; }
@media (prefers-reduced-motion: reduce) {
  * { animation: none !important; opacity: 1 !important; transform: none !important; }
}
${extraCss}
</style>
<rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="18" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
${body}
</svg>
`;
}

function shortHash(text) {
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 7);
}

// ---------- Card 1: Minimal Header (1280x420) ----------
async function renderHeader(mode) {
  const theme = config.colors[mode];
  const W = 1280;
  const H = 420;
  const name = config.headerName.toUpperCase();
  const subtitle = config.role;
  const fontCss = await fontFaceCss(`${name} @${config.username} ${subtitle} ${config.location}`);

  const avCell = 8;
  const avGap = 1;
  const avStep = avCell + avGap;
  const avX0 = 36;
  const avY0 = 30;
  const avatarRects = [];
  for (let y = 0; y < avatar.size; y++) {
    for (let x = 0; x < avatar.size; x++) {
      const lvl = avatar.grid[y][x];
      const rx = avX0 + x * avStep;
      const ry = avY0 + y * avStep;
      if (lvl === -1) {
        avatarRects.push(`<rect x="${rx}" y="${ry}" width="${avCell}" height="${avCell}" rx="2" fill="${theme.squares[0]}" opacity="0.55"/>`);
      } else {
        const shadeIdx = mode === "light" ? 6 - lvl : Math.min(6, Math.max(1, lvl));
        const fill = theme.avatarShades[shadeIdx];
        const delay = ((x + y) * 0.018).toFixed(2);
        avatarRects.push(
          `<rect class="av" x="${rx}" y="${ry}" width="${avCell}" height="${avCell}" rx="2" fill="${fill}" style="animation-delay:${delay}s"/>`
        );
      }
    }
  }

  const cols = 48;
  const rows = 9;
  const cell = 14;
  const gap = 3;
  const step = cell + gap;
  const gridX0 = 434;
  const gridY0 = 114;
  const charWidth = 5;
  const charGap = 1;
  const totalNameCols = name.length * (charWidth + charGap) - charGap;
  const startCol = Math.floor((cols - totalNameCols) / 2);

  const lit = new Set();
  for (let ci = 0; ci < name.length; ci++) {
    const ch = FONT_5X7[name[ci]] ?? FONT_5X7[" "];
    const baseC = startCol + ci * (charWidth + charGap);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (ch[r][c] === "1") lit.add(`${baseC + c},${r + 1}`);
      }
    }
  }

  const rand = seededRandom(1337);
  const nameRects = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = gridX0 + c * step;
      const gy = gridY0 + r * step;
      const isLit = lit.has(`${c},${r}`);
      const bgLevel = rand() > 0.62 ? (rand() > 0.72 ? 2 : 1) : 0;
      const bgColor = theme.squares[bgLevel];
      if (isLit) {
        const delay = (0.35 + c * 0.045).toFixed(2);
        const sweepDelay = (2.6 + c * 0.025).toFixed(2);
        const mainColor = mode === "dark" ? theme.squares[4] : theme.squares[3];
        const peakColor = mode === "dark" ? "#FFFFFF" : theme.squares[4];
        nameRects.push(
          `<rect x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="3" fill="${bgColor}"/>` +
            `<rect class="nm" x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="3" fill="${mainColor}" style="animation-delay:${delay}s"/>` +
            `<rect class="sw" x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="3" fill="${peakColor}" style="animation-delay:${sweepDelay}s"/>`
        );
      } else {
        nameRects.push(
          `<rect x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="3" fill="${bgColor}" opacity="${bgLevel === 0 ? "0.7" : "0.55"}"/>`
        );
      }
    }
  }

  const extraCss = `
@keyframes popAv {
  0%, 100% { opacity: 1; transform: scale(1); }
  5% { opacity: 0.08; transform: scale(0.45); }
  16% { opacity: 1; transform: scale(1); }
  88% { opacity: 1; transform: scale(1); }
  95% { opacity: 0.1; transform: scale(0.5); }
}
@keyframes popName {
  0% { opacity: 1; }
  4% { opacity: 0; }
  14% { opacity: 1; }
  86% { opacity: 1; }
  94% { opacity: 0; }
  100% { opacity: 1; }
}
@keyframes sweep {
  0%, 24%, 100% { opacity: 0; }
  30% { opacity: 0.72; }
  38% { opacity: 0; }
}
.av { transform-box: fill-box; transform-origin: center; animation: popAv 12s ease-in-out infinite; }
.nm { animation: popName 12s ease-in-out infinite; }
.sw { animation: sweep 12s ease-in-out infinite; }
`;

  const body = `
<rect x="28" y="22" width="376" height="376" rx="14" fill="none" stroke="${theme.border}" stroke-width="1"/>
${avatarRects.join("\n")}

<g>
  <rect x="434" y="54" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
  <text x="454" y="64.5" font-size="13" font-weight="700" fill="${theme.muted}">@${esc(config.username)}</text>
</g>

${nameRects.join("\n")}

<line x1="434" y1="300" x2="1244" y2="300" stroke="${theme.border}" stroke-width="1"/>
<text x="434" y="346" font-size="20" font-weight="700" fill="${theme.text}">${esc(subtitle)}</text>
<text x="1244" y="345" text-anchor="end" font-size="14" fill="${theme.muted}">${esc(config.location)}</text>
`;

  return svgShell({ width: W, height: H, title: `${name} — ${subtitle}`, fontCss, theme, extraCss, body });
}

// ---------- Card 2: About (git log --graph) ----------
async function renderAbout(mode) {
  const theme = config.colors[mode];
  const W = 1280;
  const commits = config.about || [];
  const lineH = 44;
  const startY = 98;
  const H = startY + commits.length * lineH + 18;
  const rowsText = commits
    .map((c) => `${shortHash(c.message)} ${c.message} ${c.date} ${c.branch || ""}`)
    .join(" ");
  const fontCss = await fontFaceCss(`about git log --graph → ${rowsText}`);

  const graphX = 48;
  const accent = theme.squares[mode === "dark" ? 4 : 3];
  const branchLineColor = theme.squares[3];

  const extraCss = `
@keyframes drawLine {
  0% { stroke-dashoffset: 0; }
  6% { stroke-dashoffset: 260; }
  28% { stroke-dashoffset: 0; }
  88% { stroke-dashoffset: 0; }
  96% { stroke-dashoffset: 260; }
  100% { stroke-dashoffset: 0; }
}
@keyframes fadeRow {
  0% { opacity: 1; transform: translateX(0); }
  5% { opacity: 0; transform: translateX(-8px); }
  16% { opacity: 1; transform: translateX(0); }
  88% { opacity: 1; transform: translateX(0); }
  95% { opacity: 0; transform: translateX(-8px); }
  100% { opacity: 1; transform: translateX(0); }
}
.branch { stroke-dasharray: 260; animation: drawLine 12s ease-in-out infinite; }
.crow { animation: fadeRow 12s ease-in-out infinite; }
`;

  const rowSvg = commits
    .map((c, i) => {
      const y = startY + i * lineH;
      const hash = shortHash(c.message);
      const delay = (i * 0.2).toFixed(2);
      const node =
        i === 0
          ? `<rect x="${graphX - 6.5}" y="${y - 6.5}" width="13" height="13" rx="3" fill="${theme.card}" stroke="${accent}" stroke-width="2.5"/>`
          : `<rect x="${graphX - 6.5}" y="${y - 6.5}" width="13" height="13" rx="3" fill="${accent}"/>`;
      const branchText = c.branch
        ? `<text x="164" y="${y + 5}" font-size="14.5" font-weight="700" fill="${accent}">(${esc(c.branch)})</text>`
        : "";
      const msgX = c.branch ? 302 : 164;
      return `<g class="crow" style="animation-delay:${delay}s">
        ${node}
        <text x="80" y="${y + 5}" font-size="14" fill="${theme.muted}">${hash}</text>
        ${branchText}
        <text x="${msgX}" y="${y + 5}" font-size="15" font-weight="700" fill="${theme.text}">${esc(c.message)}</text>
        <text x="1240" y="${y + 5}" text-anchor="end" font-size="13.5" fill="${theme.muted}">${esc(c.date)}</text>
      </g>`;
    })
    .join("\n");

  const body = `
<rect x="36" y="34" width="12" height="12" rx="3" fill="${accent}"/>
<text x="60" y="45.5" font-size="17" font-weight="700" fill="${theme.text}">about</text>
<text x="124" y="45" font-size="13.5" fill="${theme.muted}">git log --graph</text>
<line class="branch" x1="${graphX}" y1="${startY}" x2="${graphX}" y2="${startY + (commits.length - 1) * lineH}" stroke="${branchLineColor}" stroke-width="2.5" stroke-linecap="round"/>
${rowSvg}
`;

  return svgShell({ width: W, height: H, title: "about — git log --graph", fontCss, theme, extraCss, body });
}

// ---------- Card 2: Streak (1280x280) ----------
async function renderStreak(mode) {
  const theme = config.colors[mode];
  const W = 1280;
  const H = 280;
  const days = ghData.calendar.days;
  const st = computeStreaks(days);
  const longestRange = st.longest ? `${formatDateShort(st.longestStart)} – ${formatDateShort(st.longestEnd)}` : "—";
  const currentRange = st.current ? `${formatDateShort(st.currentStart)} – ${formatDateShort(st.currentEnd)}` : "—";

  const textUsed = `Contributions Sample data TOTAL CURRENT LONGEST days last 12 months ${ghData.calendar.total} ${st.current}d ${st.longest} ${longestRange} ${currentRange}`;
  const fontCss = await fontFaceCss(textUsed);

  const padded = [...days];
  if (padded.length > 0) {
    const firstDow = new Date(padded[0].date + "T00:00:00Z").getUTCDay();
    for (let p = 0; p < firstDow; p++) padded.unshift({ date: "", count: 0, level: -1 });
  }
  const cell = 13;
  const gap = 3;
  const step = cell + gap;
  const gx0 = 36;
  const gy0 = 96;

  const extraCss = `
@keyframes streakHit {
  0%, 100% { opacity: 1; }
  8% { opacity: 0.25; }
  18% { opacity: 1; stroke-width: 1.5; }
  84% { opacity: 1; }
  94% { opacity: 0.35; }
}
.stk { animation: streakHit 12s ease-in-out infinite; }
`;

  let streakOrder = 0;
  const rects = padded
    .map((d, idx) => {
      if (d.level === -1) return "";
      const col = Math.floor(idx / 7);
      const row = idx % 7;
      if (col >= 53) return "";
      const x = gx0 + col * step;
      const y = gy0 + row * step;
      const inLongest = st.longest > 0 && d.date >= st.longestStart && d.date <= st.longestEnd;
      if (inLongest) {
        const delay = (streakOrder * 0.08).toFixed(2);
        streakOrder++;
        return `<rect class="stk" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[4]}" stroke="${mode === "dark" ? "#FFFFFF" : theme.text}" stroke-width="0.6" style="animation-delay:${delay}s"/>`;
      }
      return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[Math.min(4, d.level)]}"/>`;
    })
    .join("\n");

  const body = `
<text x="36" y="42" font-size="14" font-weight="700" fill="${theme.muted}">Contributions</text>
${sampleBadge(1158, 25, theme)}
<line x1="36" y1="58" x2="1244" y2="58" stroke="${theme.border}" stroke-width="1"/>
${rects}

<line x1="908" y1="84" x2="908" y2="232" stroke="${theme.border}" stroke-width="1"/>

<g transform="translate(938, 102)">
  <text x="0" y="0" font-size="12" fill="${theme.muted}">TOTAL</text>
  <text x="0" y="30" font-size="28" font-weight="700" fill="${theme.text}">${ghData.calendar.total}</text>
  <text x="0" y="48" font-size="11" fill="${theme.muted}">last 12 months</text>
</g>
<g transform="translate(1110, 102)">
  <text x="0" y="0" font-size="12" fill="${theme.muted}">CURRENT</text>
  <text x="0" y="30" font-size="28" font-weight="700" fill="${theme.squares[mode === "dark" ? 4 : 3]}">${st.current}d</text>
  <text x="0" y="48" font-size="11" fill="${theme.muted}">${esc(currentRange)}</text>
</g>
<g transform="translate(938, 188)">
  <text x="0" y="0" font-size="12" fill="${theme.muted}">LONGEST STREAK</text>
  <text x="0" y="30" font-size="26" font-weight="700" fill="${theme.squares[mode === "dark" ? 4 : 3]}">${st.longest} days</text>
  <text x="160" y="29" font-size="12" fill="${theme.muted}">${esc(longestRange)}</text>
</g>
`;

  return svgShell({ width: W, height: H, title: "Contribution Streak", fontCss, theme, extraCss, body });
}

// ---------- Card 3: Link Buttons ----------
async function renderLinkCard(link, idx, mode) {
  const theme = config.colors[mode];
  const W = 304;
  const H = 104;
  const fontCss = await fontFaceCss(`${link.name} ${link.handle}`);
  const extraCss = `
@keyframes glowDot {
  0%, 100% { opacity: 1; }
  15% { opacity: 0.3; }
  30% { opacity: 1; }
}
.ldot { animation: glowDot 11s ease-in-out infinite; animation-delay: ${(idx * 0.4).toFixed(2)}s; }
`;
  const body = `
<rect x="20" y="28" width="48" height="48" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
${renderIconSvg(link.icon, 32, 40, 24, theme.text)}
<text x="82" y="48" font-size="16" font-weight="700" fill="${theme.text}">${esc(link.name)}</text>
<text x="82" y="69" font-size="11.5" fill="${theme.muted}">${esc(link.handle.length > 21 ? link.handle.slice(0, 20) + "…" : link.handle)}</text>
<rect class="ldot" x="278" y="18" width="8" height="8" rx="2" fill="${theme.squares[3]}"/>
`;
  return svgShell({ width: W, height: H, title: `${link.name} — ${link.handle}`, fontCss, theme, extraCss, body });
}

// ---------- Card 4: Footer (1280x96) ----------
async function renderFooter(mode) {
  const theme = config.colors[mode];
  const W = 1280;
  const H = 96;
  const fontCss = await fontFaceCss("$ git push origin main Everything up-to-date");
  const blocks = 30;
  const bw = 12;
  const bg = 4;
  const bx0 = 330;

  const extraCss = `
@keyframes fillBar {
  0%, 100% { opacity: 1; }
  4% { opacity: 0.14; }
  12% { opacity: 1; }
  88% { opacity: 1; }
  96% { opacity: 0.14; }
}
.fb { animation: fillBar 10s ease-in-out infinite; }
`;

  const bar = Array.from({ length: blocks }, (_, i) => {
    const shade = 1 + Math.floor((i / blocks) * 3.9);
    const delay = (i * 0.08).toFixed(2);
    return `<rect class="fb" x="${bx0 + i * (bw + bg)}" y="41" width="${bw}" height="14" rx="3" fill="${theme.squares[shade]}" style="animation-delay:${delay}s"/>`;
  }).join("\n");

  const body = `
<text x="36" y="53" font-size="15" font-weight="700" fill="${theme.text}">$ git push origin main</text>
${bar}
<text x="1244" y="53" text-anchor="end" font-size="14" fill="${theme.muted}">Everything up-to-date</text>
`;
  return svgShell({ width: W, height: H, title: "Footer — git push origin main", fontCss, theme, extraCss, body });
}

// ---------- Clean & Generate Minimal Cards + README ----------
await fs.rm(cardsDir, { recursive: true, force: true });
await fs.mkdir(cardsDir, { recursive: true });

for (const mode of ["light", "dark"]) {
  await fs.writeFile(path.join(cardsDir, `header-${mode}.svg`), await renderHeader(mode));
  await fs.writeFile(path.join(cardsDir, `about-${mode}.svg`), await renderAbout(mode));
  await fs.writeFile(path.join(cardsDir, `streak-${mode}.svg`), await renderStreak(mode));
  for (let i = 0; i < config.links.length; i++) {
    await fs.writeFile(
      path.join(cardsDir, `link-${i}-${mode}.svg`),
      await renderLinkCard(config.links[i], i, mode)
    );
  }
  await fs.writeFile(path.join(cardsDir, `footer-${mode}.svg`), await renderFooter(mode));
}

function pic(name, alt, width, href = null) {
  const inner = `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${name}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/${name}-light.svg" />
  <img alt="${esc(alt)}" src="./profile/cards/${name}-dark.svg" width="${width}" />
</picture>`;
  return href ? `<a href="${esc(href)}">${inner}</a>` : inner;
}

const readme = `<div align="center">

${pic("header", `${config.headerName} — ${config.role}`, "100%")}

${pic("about", "about — git log --graph", "100%")}

${pic("streak", "Contribution streak", "100%")}

${config.links.map((l, i) => pic(`link-${i}`, `${l.name} — ${l.handle}`, "23%", l.url)).join("\n")}

${pic("footer", "git push origin main — Everything up-to-date", "100%")}

</div>
`;

await fs.writeFile(readmePath, readme);
console.log("Generated minimal light/dark SVG cards (14 files) and updated README.md");
