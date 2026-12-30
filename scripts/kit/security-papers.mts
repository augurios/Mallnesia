// The printed and handwritten things in the guard's office (the security office's kit pieces in ./pieces.mts: the
// corkboard, the calendar, the key cabinet, the lockers, the recorder): SVG documents rendered to JPEG textures at build
// time (scripts/build-props.mts, `images`). Each piece carries one picture; a piece with several papers carries them as
// an atlas, and its quads take their own sub-rectangle (ATLAS below).
//
// The words are drafts in Costa Rican Spanish for Augusto to rewrite. No real names: the mall is "el centro comercial",
// the people are fictional, the only real number is 911. The calendar is a hardware store's giveaway (a fictional one)
// with a photo of a coffee field under a volcano: the land was a coffee plantation before the mall (CLAUDE.md, backstory).

import { es } from "../../src/strings/es-CR.ts";
import { LOG_PAPER } from "../../src/engine/security.ts";

const HAND = "Bradley Hand, Noteworthy, Marker Felt, Chalkboard, Comic Sans MS, cursive";
const SANS = "Arial, Helvetica, sans-serif";
const MONO = "Courier New, Courier, monospace";
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const text = (x: number, y: number, size: number, t: string, o: { font?: string; weight?: number; fill?: string; anchor?: string; rotate?: number } = {}) =>
  `<text x="${x}" y="${y}" font-family="${o.font ?? SANS}" font-size="${size}" font-weight="${o.weight ?? 400}" fill="${o.fill ?? "#1d1d1f"}" text-anchor="${o.anchor ?? "start"}"${o.rotate ? ` transform="rotate(${o.rotate} ${x} ${y})"` : ""}>${esc(t)}</text>`;
/** Aged paper: a tint, a darker border and a few stains, over a w x h rectangle at (x, y). */
const paper = (x: number, y: number, w: number, h: number, tint = "#e8e3d3", seed = 1) => {
  let b = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${tint}"/>`;
  const r = (k: number) => Math.abs(Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1;
  for (let k = 0; k < 3; k++) b += `<ellipse cx="${x + r(k) * w}" cy="${y + r(k + 9) * h}" rx="${10 + r(k + 3) * 30}" ry="${8 + r(k + 5) * 22}" fill="#a8946a" fill-opacity="${0.06 + r(k + 7) * 0.06}"/>`;
  b += `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="none" stroke="#b9ad8c" stroke-opacity="0.6" stroke-width="5"/>`;
  return b;
};

// ---- the corkboard: one atlas of five papers --------------------------------------------------------------------

/** Where each of the corkboard's papers is in its atlas (pixels), and the atlas's size. */
export const BOARD_ATLAS = { w: 2048, h: 1024 };
export const BOARD_PAPERS = {
  roster: { x: 0, y: 0, w: 724, h: 1024 },
  phones: { x: 724, y: 0, w: 512, h: 682 },
  plan: { x: 1236, y: 0, w: 812, h: 574 },
  notice: { x: 1236, y: 574, w: 812, h: 450 },
  sticky: { x: 724, y: 682, w: 342, h: 342 },
} as const;
export type BoardPaper = keyof typeof BOARD_PAPERS;

function roster(): string {
  const { x, y, w } = BOARD_PAPERS.roster;
  let b = paper(x, y, w, 1024, "#e9e6da", 3);
  b += text(x + w / 2, y + 80, 40, "ROL DE TURNOS", { weight: 700, anchor: "middle" });
  b += text(x + w / 2, y + 124, 26, "SEGURIDAD · DICIEMBRE", { anchor: "middle", fill: "#3a3a3c" });
  const cols = [x + 40, x + 260, x + 470];
  const head = ["OFICIAL", "DÍA 6:00-18:00", "NOCHE 18:00-6:00"];
  head.forEach((t, k) => (b += text(cols[k], y + 190, 22, t, { weight: 700 })));
  b += `<line x1="${x + 30}" y1="${y + 204}" x2="${x + w - 30}" y2="${y + 204}" stroke="#222" stroke-width="3"/>`;
  const rows: [string, string, string][] = [
    ["M. Solano", "lun mar mié", "—"],
    ["J. Rojas", "jue vie", "sáb dom"],
    ["L. Vargas", "sáb dom", "lun mar"],
    ["R. Mora", "—", "mié jue vie"],
    ["A. Quesada", "lun vie", "sáb"],
    ["E. Castro", "mar mié jue", "dom"],
  ];
  rows.forEach((r, k) => {
    const ry = y + 254 + k * 62;
    r.forEach((t, c) => (b += text(cols[c], ry, 24, t)));
    b += `<line x1="${x + 30}" y1="${ry + 18}" x2="${x + w - 30}" y2="${ry + 18}" stroke="#777" stroke-width="1.5"/>`;
  });
  // a name struck out and written over by hand, and a note at the foot
  b += `<line x1="${cols[0] - 4}" y1="${y + 436}" x2="${cols[0] + 140}" y2="${y + 430}" stroke="#1f2f6b" stroke-width="4"/>`;
  b += text(cols[0] + 4, y + 470, 26, "cubre: ¿?", { font: HAND, fill: "#1f2f6b", rotate: -3 });
  b += text(x + 40, y + 700, 22, "Cambios de turno SOLO con la jefatura.", { fill: "#3a3a3c" });
  b += text(x + 40, y + 736, 22, "Firmar la bitácora al entrar y al salir.", { fill: "#3a3a3c" });
  b += text(x + 60, y + 860, 30, "¿Quién cubre el turno de noche del 24?", { font: HAND, fill: "#1f2f6b", rotate: -2 });
  b += text(x + 60, y + 910, 30, "Nadie quiere.", { font: HAND, fill: "#1f2f6b", rotate: -1 });
  return b;
}

function phones(): string {
  const { x, y, w, h } = BOARD_PAPERS.phones;
  let b = paper(x, y, w, h, "#e6e4dc", 5);
  b += `<rect x="${x + 20}" y="${y + 24}" width="${w - 40}" height="78" fill="#b3261e"/>`;
  b += text(x + w / 2, y + 76, 34, "TELÉFONOS", { weight: 700, anchor: "middle", fill: "#f4efe6" });
  b += text(x + w / 2, y + 190, 96, "911", { weight: 700, anchor: "middle", fill: "#b3261e" });
  b += text(x + w / 2, y + 236, 24, "EMERGENCIAS", { anchor: "middle", weight: 700 });
  const ext: [string, string][] = [
    ["Administración", "101"],
    ["Mantenimiento", "140"],
    ["Parqueo", "155"],
    ["Cuarto eléctrico", "160"],
    ["Jefatura de turno", "170"],
  ];
  ext.forEach(([n, e], k) => {
    const ry = y + 310 + k * 58;
    b += text(x + 36, ry, 26, n);
    b += text(x + w - 36, ry, 26, `ext. ${e}`, { anchor: "end", weight: 700 });
    b += `<line x1="${x + 36}" y1="${ry + 14}" x2="${x + w - 36}" y2="${ry + 14}" stroke="#999" stroke-width="1.5" stroke-dasharray="4 6"/>`;
  });
  b += text(x + 40, y + h - 34, 28, "la 160 no contesta", { font: HAND, fill: "#1f2f6b", rotate: -4 });
  return b;
}

function plan(): string {
  const { x, y, w, h } = BOARD_PAPERS.plan;
  let b = paper(x, y, w, h, "#e3e6e2", 7);
  b += text(x + 30, y + 52, 30, "NIVEL 3 · RUTA DE EVACUACIÓN", { weight: 700 });
  // a schematic of the floor: the long block, the atrium's round void, the food court at the south end, the halls
  const ox = x + 60;
  const oy = y + 90;
  b += `<rect x="${ox}" y="${oy}" width="${w - 120}" height="${h - 160}" fill="none" stroke="#222" stroke-width="5"/>`;
  b += `<circle cx="${ox + 300}" cy="${oy + 200}" r="70" fill="#cfd5d6" stroke="#222" stroke-width="3"/>`;
  b += `<rect x="${ox + 520}" y="${oy + 20}" width="150" height="360" fill="#d9d2c0" stroke="#222" stroke-width="3"/>`;
  b += text(ox + 595, oy + 210, 20, "COMIDAS", { anchor: "middle", rotate: -90 });
  for (let k = 0; k < 5; k++) b += `<rect x="${ox + 30 + k * 90}" y="${oy + 20}" width="70" height="90" fill="none" stroke="#555" stroke-width="2"/>`;
  for (let k = 0; k < 5; k++) b += `<rect x="${ox + 30 + k * 90}" y="${oy + 290}" width="70" height="90" fill="none" stroke="#555" stroke-width="2"/>`;
  // the green route and the exits; "usted está aquí" in the top left block
  b += `<path d="M${ox + 64} ${oy + 140} L${ox + 64} ${oy + 250} L${ox + 470} ${oy + 250} L${ox + 470} ${oy + 395}" fill="none" stroke="#2b8a46" stroke-width="7" stroke-dasharray="18 10"/>`;
  b += `<path d="M${ox + 458} ${oy + 380} l12 22 l12 -22 z" fill="#2b8a46"/>`;
  b += text(ox + 470, oy + h - 172, 18, "SALIDA", { anchor: "middle", weight: 700, fill: "#2b8a46" });
  b += `<circle cx="${ox + 64}" cy="${oy + 64}" r="16" fill="#b3261e"/>`;
  b += text(ox + 90, oy + 72, 20, "USTED ESTÁ AQUÍ", { weight: 700, fill: "#b3261e" });
  // someone has drawn a second route in pen that goes nowhere: up to an edge of the paper with no exit
  b += `<path d="M${ox + 300} ${oy + 130} q40 -60 120 -80 t160 -20" fill="none" stroke="#1f2f6b" stroke-width="3"/>`;
  b += text(ox + 470, oy + 40, 24, "¿4?", { font: HAND, fill: "#1f2f6b" });
  return b;
}

function notice(): string {
  const { x, y, w, h } = BOARD_PAPERS.notice;
  let b = paper(x, y, w, h, "#ebe8dd", 11);
  b += text(x + w / 2, y + 70, 44, "AVISO AL PERSONAL", { weight: 700, anchor: "middle" });
  b += `<line x1="${x + 60}" y1="${y + 92}" x2="${x + w - 60}" y2="${y + 92}" stroke="#222" stroke-width="3"/>`;
  const lines = ["No abandonar el puesto sin reportarse por radio.", "Ronda completa cada dos horas.", "Las cámaras se revisan al inicio de cada turno.", "Toda novedad se anota en la bitácora."];
  lines.forEach((t, k) => (b += text(x + 60, y + 160 + k * 54, 28, `• ${t}`)));
  b += text(x + w - 60, y + h - 34, 24, "La Administración", { anchor: "end", fill: "#3a3a3c" });
  return b;
}

function sticky(): string {
  const { x, y, w, h } = BOARD_PAPERS.sticky;
  let b = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e9d76a"/>`;
  b += `<rect x="${x}" y="${y}" width="${w}" height="40" fill="#d8c457"/>`;
  b += text(x + 26, y + 120, 44, "Cám. 8", { font: HAND, fill: "#1f2f6b", rotate: -4 });
  b += text(x + 26, y + 190, 34, "sale gente", { font: HAND, fill: "#1f2f6b", rotate: -3 });
  b += text(x + 26, y + 246, 34, "donde no hay", { font: HAND, fill: "#1f2f6b", rotate: -2 });
  b += text(x + 26, y + 302, 34, "nadie", { font: HAND, fill: "#1f2f6b", rotate: -2 });
  return b;
}

export const BOARD_SVG = svg(BOARD_ATLAS.w, BOARD_ATLAS.h, `<rect width="${BOARD_ATLAS.w}" height="${BOARD_ATLAS.h}" fill="#777"/>${roster()}${phones()}${plan()}${notice()}${sticky()}`);
/** A paper's sub-rectangle of the atlas as uv (u0, v0, u1, v1; 0,0 the top left). */
export const boardUv = (p: BoardPaper): [number, number, number, number] => {
  const r = BOARD_PAPERS[p];
  return [r.x / BOARD_ATLAS.w, r.y / BOARD_ATLAS.h, (r.x + r.w) / BOARD_ATLAS.w, (r.y + r.h) / BOARD_ATLAS.h];
};

// ---- the calendar -----------------------------------------------------------------------------------------------

/** The calendar's page: a photo of a coffee field under a volcano above the month's grid, the store's name below. */
export function calendarSvg(): string {
  const W = 680;
  const H = 1000;
  let b = `<rect width="${W}" height="${H}" fill="#ece8dc"/>`;
  // the photo: sky, the volcano, rows of coffee on the hills, a shade tree
  b += `<defs><clipPath id="photo"><rect x="30" y="30" width="${W - 60}" height="440"/></clipPath><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fa6c8"/><stop offset="1" stop-color="#d6dfe0"/></linearGradient></defs>`;
  b += `<rect x="30" y="30" width="${W - 60}" height="440" fill="url(#sky)"/>`;
  b += `<g clip-path="url(#photo)">`;
  b += `<path d="M30 300 L210 150 Q250 120 290 128 L330 120 Q360 118 400 150 L650 300 L650 470 L30 470 Z" fill="#6f7d84"/>`;
  b += `<path d="M262 132 q20 -30 50 -16 q24 -20 46 4 q-20 8 -40 6 q-30 10 -56 6z" fill="#e8ecef" fill-opacity="0.85"/>`;
  b += `<path d="M30 330 Q200 270 360 320 T650 300 L650 470 L30 470 Z" fill="#4f7a3c"/>`;
  for (let k = 0; k < 9; k++) {
    const yy = 350 + k * 14;
    b += `<path d="M30 ${yy + 8} Q200 ${yy - 30} 360 ${yy + 6} T650 ${yy - 4}" fill="none" stroke="#2f5a26" stroke-width="7" stroke-dasharray="10 6"/>`;
  }
  b += `<path d="M500 470 L506 380 L512 470 Z" fill="#3b2a1a"/><ellipse cx="506" cy="370" rx="70" ry="32" fill="#35602c"/></g>`;
  b += `<rect x="30" y="30" width="${W - 60}" height="440" fill="none" stroke="#fff" stroke-width="6"/>`;
  b += text(W / 2, 540, 54, "DICIEMBRE", { weight: 700, anchor: "middle", fill: "#2d3a2a" });
  // the grid: a week from Monday, 31 days from a Tuesday; the days that have passed crossed out by hand up to the 26th
  const days = ["L", "K", "M", "J", "V", "S", "D"];
  const gx = 50;
  const gw = (W - 100) / 7;
  days.forEach((d, k) => (b += text(gx + gw * k + gw / 2, 590, 24, d, { anchor: "middle", weight: 700, fill: k === 6 ? "#b3261e" : "#2d3a2a" })));
  for (let d = 1; d <= 31; d++) {
    const c = (d + 0) % 7; // the 1st on a Tuesday (column 1)
    const r = Math.floor((d + 0) / 7);
    const cx = gx + gw * c + gw / 2;
    const cy = 640 + r * 52;
    b += text(cx, cy, 28, String(d), { anchor: "middle", fill: c === 6 ? "#b3261e" : "#2d3a2a" });
    if (d <= 26) b += `<path d="M${cx - 16} ${cy - 26} L${cx + 16} ${cy + 6} M${cx + 16} ${cy - 26} L${cx - 16} ${cy + 6}" stroke="#1f2f6b" stroke-width="3"/>`;
  }
  b += text(W / 2, 950, 28, "FERRETERÍA EL CAFETAL", { anchor: "middle", fill: "#5a4a35", weight: 700 });
  b += text(W / 2, 982, 20, "Feliz Navidad y próspero año", { anchor: "middle", fill: "#5a4a35" });
  return svg(W, H, b);
}

// ---- the key cabinet: the index taped inside its door ------------------------------------------------------------

export function keyIndexSvg(): string {
  const W = 420;
  const H = 520;
  let b = paper(0, 0, W, H, "#ebe7da", 13);
  b += text(W / 2, 48, 30, "LLAVES", { anchor: "middle", weight: 700 });
  const keys = ["Administración", "Cuarto eléctrico", "Bodega comidas", "Azotea", "Parqueo P2", "Gimnasio", "Pasillo de servicio", "Cines (salida)", "Ascensores", "Bombas de agua", "Basura", "Oficina 3-14"];
  keys.forEach((k, i) => {
    const y = 96 + i * 34;
    b += text(28, y, 20, `${String(i + 1).padStart(2, "0")}  ${k}`, { font: MONO });
  });
  // the thirteenth line by hand
  b += text(28, 96 + 12 * 34 + 4, 24, "13  ???  no está", { font: HAND, fill: "#1f2f6b", rotate: -2 });
  return svg(W, H, b);
}

// ---- the lockers' labels: a number plate and a strip of masking tape with a name, per door --------------------

export const LOCKER_NAMES = ["M. SOLANO", "J. ROJAS", "", "R. MORA"];
/** Four cells across: each a brass number plate above a strip of tape (the third locker has no name on it). */
export function lockerLabelsSvg(): string {
  const W = 1024;
  const H = 256;
  let b = `<rect width="${W}" height="${H}" fill="#777"/>`;
  for (let k = 0; k < 4; k++) {
    const x = k * 256;
    b += `<rect x="${x}" y="0" width="256" height="110" fill="#b39255"/><rect x="${x + 6}" y="6" width="244" height="98" fill="none" stroke="#7c6436" stroke-width="5"/>`;
    b += text(x + 128, 86, 76, String(k + 1), { anchor: "middle", weight: 700, fill: "#2a2418" });
    b += `<rect x="${x}" y="130" width="256" height="126" fill="#d8cfae"/>`;
    if (LOCKER_NAMES[k]) b += text(x + 128, 212, 42, LOCKER_NAMES[k], { anchor: "middle", font: HAND, fill: "#222", rotate: k % 2 ? -2 : 2 });
  }
  return svg(W, H, b);
}

// ---- the recorder's face -----------------------------------------------------------------------------------------

export function dvrFaceSvg(): string {
  // 0.4 x 0.044 m on the recorder's face
  const W = 860;
  const H = 95;
  let b = `<rect width="${W}" height="${H}" fill="#151618"/>`;
  b += text(40, 60, 36, "DVR", { weight: 700, fill: "#c9cbcf" });
  b += text(130, 60, 20, "8 CANALES · H.264", { fill: "#8e9196" });
  ["POWER", "HDD", "REC", "NET"].forEach((t, k) => (b += text(520 + k * 80, 84, 14, t, { anchor: "middle", fill: "#8e9196" })));
  return svg(W, H, b);
}

// ---- the guard's log, pinned on the corkboard (the `sombra` note) ---------------------------------------------------

/** The log page's pixels: LOG_PAPER's size at 3000 px a meter. */
export const LOG_PX = { w: Math.round(LOG_PAPER.w * 3000), h: Math.round(LOG_PAPER.h * 3000) };

/** Breaks a line into lines of at most `max` characters, at spaces. */
function wrap(line: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of line.split(" ")) {
    if (cur && `${cur} ${word}`.length > max) {
      out.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * A page torn out of the guard's spiral notebook, written in blue ballpoint: the words are the note's own
 * (src/strings/es-CR.ts, notes.sombra), so the paper and the note on screen always say the same. Torn holes along the
 * top, blue ruling and a red margin, the shift and date in the corner, a coffee ring, a fold, and the last line ("Esta
 * no.") gone over twice and underlined in red.
 */
export function logPageSvg(): string {
  const { w: W, h: H } = LOG_PX;
  const note = es.notes.sombra;
  const rule = 25;
  const top = 96;
  let b = `<rect width="${W}" height="${H}" fill="#ebe6d4"/>`;
  b += `<rect width="${W}" height="${H}" fill="#c8b98e" fill-opacity="0.08"/>`;
  for (let y = top; y < H - 10; y += rule) b += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#9db3c8" stroke-width="1.3"/>`;
  b += `<line x1="52" y1="0" x2="52" y2="${H}" stroke="#d39793" stroke-width="1.6"/>`;
  // the spiral's torn holes and the ragged strip along the top
  for (let x = 20; x < W - 10; x += 30) {
    b += `<ellipse cx="${x}" cy="15" rx="7" ry="9" fill="#7d5a3a"/>`;
    b += `<path d="M${x - 9} 4 l4 10 l5 -6 l5 7 l4 -11" fill="none" stroke="#cfc4a6" stroke-width="2"/>`;
  }
  b += `<path d="M0 30 ${Array.from({ length: 24 }, (_, k) => `L${(k + 1) * (W / 24)} ${28 + ((k * 7) % 5)}`).join(" ")}" fill="none" stroke="#bdb092" stroke-width="2"/>`;
  b += `<circle cx="${W - 120}" cy="${H - 150}" r="62" fill="none" stroke="#a8875a" stroke-opacity="0.35" stroke-width="9"/>`;
  b += `<circle cx="${W - 112}" cy="${H - 158}" r="54" fill="none" stroke="#a8875a" stroke-opacity="0.18" stroke-width="4"/>`;
  b += `<rect y="${Math.round(H * 0.46)}" width="${W}" height="3" fill="#d2c8ab"/>`;
  b += `<rect width="${W}" height="${H}" fill="none" stroke="#bcb08f" stroke-width="5"/>`;
  // the heading and the date, then the words, every line a touch crooked
  const ink = "#1f2f6b";
  b += `<text x="62" y="${top - 12}" font-family="${HAND}" font-size="25" font-weight="700" fill="${ink}">${esc(note.title.toUpperCase())}</text>`;
  b += `<path d="M62 ${top - 5} q120 5 250 -2" fill="none" stroke="${ink}" stroke-width="1.8"/>`;
  b += `<text x="${W - 18}" y="${top - 46}" font-family="${HAND}" font-size="17" fill="${ink}" text-anchor="end">26/12 · 23:40</text>`;
  let y = top + rule - 6;
  let k = 0;
  note.body.forEach((line, li) => {
    const last = li === note.body.length - 1;
    for (const t of wrap(line, 33)) {
      const tilt = Math.sin(k * 2.1) * 0.7;
      const x = 62 + ((k * 5) % 9);
      b += `<text x="${x}" y="${y}" transform="rotate(${tilt.toFixed(2)} ${x} ${y})" font-family="${HAND}" font-size="${last ? 20 : 18}" font-weight="${last ? 700 : 400}" fill="${ink}">${esc(t)}</text>`;
      y += rule;
      k++;
    }
    if (last) {
      // "Esta no." gone over again, and underlined twice in red
      const tail = "Esta no.";
      const at = 62 + ((k - 1) * 5) % 9 + Math.max(0, wrap(line, 33).slice(-1)[0].length - tail.length) * 9.6;
      b += `<path d="M${at - 4} ${y - rule + 7} q50 3 92 -1" fill="none" stroke="#b3261e" stroke-width="2.4"/>`;
      b += `<path d="M${at} ${y - rule + 12} q44 2 86 0" fill="none" stroke="#b3261e" stroke-width="1.8"/>`;
    }
  });
  return svg(W, H, b);
}

// ---- the security office's door and its key ------------------------------------------------------------------

/** The placard on the office's door (sec_door_leaf_a): engraved white letters on red, a shield. 720 x 280. */
export function doorPlacardSvg(): string {
  const W = 720;
  const H = 280;
  let b = `<rect width="${W}" height="${H}" fill="#9e1f1a"/>`;
  b += `<rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#e9e2d6" stroke-width="6"/>`;
  // a shield with a keyhole
  b += `<path d="M70 62 h110 v64 q0 62 -55 88 q-55 -26 -55 -88 z" fill="#e9e2d6"/>`;
  b += `<circle cx="125" cy="118" r="17" fill="#9e1f1a"/><path d="M117 128 h16 l6 44 h-28 z" fill="#9e1f1a"/>`;
  b += text(215, 132, 70, "SEGURIDAD", { weight: 700, fill: "#f2ece0" });
  b += text(217, 196, 30, "SOLO PERSONAL AUTORIZADO", { weight: 700, fill: "#f2ece0" });
  for (const [x, y] of [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]]) b += `<circle cx="${x}" cy="${y}" r="8" fill="#c9c3b6"/>`;
  return svg(W, H, b);
}

/** The cleaning storeroom's placard (closet_door_leaf, floor 1 beside the SE bathrooms): a blue enamel sign with a
 *  bucket-and-mop pictogram, "ASEO", "CUARTO DE LIMPIEZA · SOLO PERSONAL". 720 x 280, like the security door's. */
export function closetPlacardSvg(): string {
  const W = 720;
  const H = 280;
  let b = `<rect width="${W}" height="${H}" fill="#1f4f8a"/>`;
  b += `<rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#e9e2d6" stroke-width="6"/>`;
  // a bucket with a mop standing in it
  b += `<path d="M78 128 h96 l-12 92 h-72 z" fill="#e9e2d6"/><rect x="72" y="118" width="108" height="14" rx="4" fill="#e9e2d6"/>`;
  b += `<path d="M92 128 q34 -30 68 0" fill="none" stroke="#e9e2d6" stroke-width="6"/>`;
  b += `<path d="M146 150 L190 40" stroke="#e9e2d6" stroke-width="10" stroke-linecap="round"/>`;
  b += `<path d="M128 150 q10 -26 28 -10 q14 -16 18 12 z" fill="#1f4f8a" stroke="#e9e2d6" stroke-width="5"/>`;
  b += text(228, 136, 82, "ASEO", { weight: 700, fill: "#f2ece0" });
  b += text(230, 186, 28, "CUARTO DE LIMPIEZA", { weight: 700, fill: "#f2ece0" });
  b += text(230, 222, 24, "SOLO PERSONAL", { weight: 700, fill: "#f2ece0" });
  for (const [x, y] of [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]]) b += `<circle cx="${x}" cy="${y}" r="8" fill="#c9c3b6"/>`;
  return svg(W, H, b);
}

/** The key's tag (sec_key_ring): the 13th key of the office's cabinet ("13 ??? no está" on its index). 300 x 140. */
export function keyTagSvg(): string {
  const W = 300;
  const H = 140;
  let b = `<rect width="${W}" height="${H}" fill="#b52a1f"/>`;
  b += `<rect x="62" y="16" width="${W - 78}" height="${H - 32}" rx="10" fill="#eee6d2"/>`;
  b += `<circle cx="34" cy="${H / 2}" r="14" fill="#3a0d09"/>`;
  b += text(80, 78, 54, "13", { font: HAND, weight: 700, fill: "#1f2f6b" });
  b += text(150, 72, 28, "SEGURIDAD", { font: HAND, weight: 700, fill: "#1f2f6b" });
  b += text(152, 104, 22, "oficina N3", { font: HAND, fill: "#1f2f6b" });
  return svg(W, H, b);
}
