// The night cleaner's log on its clipboard in the cleaning storeroom (closet_room, ./closet.mts): a printed form of the
// cleaning staff's ("BITÁCORA DE ASEO · TURNO DE NOCHE", no company named), filled in by hand with the words of the
// `limpieza` note (src/strings/es-CR.ts), so what the player reads with E is what the page shows. An SVG rendered to a
// JPEG at build time (scripts/build-props.mts, `images`). Draft look for Augusto to review.

import { es } from "../../src/strings/es-CR.ts";

const HAND = "Bradley Hand, Noteworthy, Marker Felt, Chalkboard, Comic Sans MS, cursive";
const SANS = "Arial, Helvetica, sans-serif";
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The page's pixels: a letter-size sheet's shape (0.205 x 0.27 m on the board). */
export const CLOSET_LOG_PX = { w: 620, h: 816 };

function wrap(line: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of line.split(" ")) {
    if (cur && (cur + " " + word).length > max) {
      out.push(cur);
      cur = word;
    } else cur = cur ? cur + " " + word : word;
  }
  if (cur) out.push(cur);
  return out;
}

export function closetLogSvg(): string {
  const { w: W, h: H } = CLOSET_LOG_PX;
  const note = es.notes.limpieza;
  let b = `<rect width="${W}" height="${H}" fill="#e9e5d8"/>`;
  // damp: a tide mark along the foot, a wet ring, grey thumb smudges at the edge
  b += `<path d="M0 ${H - 70} q${W * 0.25} -26 ${W * 0.5} -6 t${W * 0.5} -10 V${H} H0z" fill="#b9ab84" fill-opacity="0.28"/>`;
  b += `<circle cx="${W - 130}" cy="${H - 210}" r="58" fill="none" stroke="#8f8466" stroke-opacity="0.3" stroke-width="8"/>`;
  for (const [x, y, r] of [[18, 300, 16], [24, 520, 13], [W - 20, 440, 15]]) b += `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.4}" fill="#6d6a62" fill-opacity="0.14"/>`;
  // the printed form: the company's box, the title, the columns
  const ink = "#2b3a5c";
  // (the clip's jaw covers the top 140 px or so: the form starts below it)
  b += `<rect x="24" y="150" width="${W - 48}" height="68" fill="none" stroke="#3d3d3d" stroke-width="2.5"/>`;
  b += `<text x="40" y="180" font-family="${SANS}" font-size="22" font-weight="700" fill="#2d2d2d">BITÁCORA DE ASEO · TURNO DE NOCHE</text>`;
  b += `<text x="40" y="206" font-family="${SANS}" font-size="15" fill="#3d3d3d">Personal de limpieza · Áreas: Comidas, baños, pasillos</text>`;
  const top = 252;
  const rule = 28;
  b += `<text x="30" y="${top - 10}" font-family="${SANS}" font-size="13" font-weight="700" fill="#3d3d3d">DÍA</text>`;
  b += `<text x="118" y="${top - 10}" font-family="${SANS}" font-size="13" font-weight="700" fill="#3d3d3d">OBSERVACIONES</text>`;
  for (let y = top; y < H - 40; y += rule) b += `<line x1="24" y1="${y}" x2="${W - 24}" y2="${y}" stroke="#8d9bb0" stroke-width="1.2"/>`;
  b += `<line x1="108" y1="${top - 28}" x2="108" y2="${H - 40}" stroke="#8d9bb0" stroke-width="1.4"/>`;
  b += `<rect x="24" y="${top - 28}" width="${W - 48}" height="${H - 40 - top + 28}" fill="none" stroke="#3d3d3d" stroke-width="2"/>`;
  // the entries: "Lunes." and the like go in the day column, the rest beside it; a line with no day runs across
  let y = top + rule - 8;
  let k = 0;
  note.body.forEach((line, li) => {
    const m = /^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo)\.\s*(.*)$/.exec(line);
    const day = m ? m[1] : "";
    const rest = m ? m[2] : line;
    const last = li === note.body.length - 1;
    if (day) b += `<text x="32" y="${y}" font-family="${HAND}" font-size="19" fill="${ink}">${esc(day)}</text>`;
    for (const t of wrap(rest, day ? 40 : 46)) {
      const x = (day ? 116 : 32) + ((k * 5) % 7);
      const tilt = Math.sin(k * 1.7) * 0.6;
      b += `<text x="${x}" y="${y}" transform="rotate(${tilt.toFixed(2)} ${x} ${y})" font-family="${HAND}" font-size="${last ? 20 : 19}" font-weight="${last ? 700 : 400}" fill="${ink}">${esc(t)}</text>`;
      y += rule;
      k++;
    }
    if (!last) y += 4;
  });
  // the last line gone over twice, as if written slowly
  b += `<path d="M118 ${y - rule + 8} q150 6 ${W - 170} -2" fill="none" stroke="${ink}" stroke-width="1.6" stroke-opacity="0.7"/>`;
  b += `<rect width="${W}" height="${H}" fill="none" stroke="#b9b29a" stroke-width="4"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${b}</svg>`;
}
