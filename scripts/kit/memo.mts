// The memo taped inside the cinema's food stand (cinema_counter_* in ./pieces.mts), as a picture: a sheet of lined
// paper written by hand in blue ballpoint, with two strips of tape across its top corners. The words are the note's
// own (src/strings/es-CR.ts, notes.dulceria), the one that opens the first time the player hides behind the counter
// (src/engine/notes.ts, HIDE_NOTES), so the paper and the note on screen always say the same. Rendered to a JPEG at
// build time (scripts/build-props.mts, `images`). Letter proportions, 21.6 x 27.9 cm, on a 432 x 558 canvas.
import { es } from "../../src/strings/es-CR.ts";

const W = 432;
const H = 558;
const HAND = "Bradley Hand, Noteworthy, Marker Felt, Chalkboard, Comic Sans MS, cursive";
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Breaks a line into lines of at most `max` characters, at spaces. */
function wrap(line: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of line.split(" ")) {
    if (cur && (cur + " " + word).length > max) {
      out.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) out.push(cur);
  return out;
}

function memo(): string {
  const note = es.notes.dulceria;
  const rule = 26; // the ruling's pitch
  const top = 92;
  // the ruled lines, a red margin, a coffee ring and a fold across the middle
  let body = `<rect width="${W}" height="${H}" fill="#e9e2cc"/>`;
  for (let y = top; y < H - 12; y += rule) body += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#9fb6c9" stroke-width="1.2"/>`;
  body += `<line x1="46" y1="0" x2="46" y2="${H}" stroke="#d29a96" stroke-width="1.5"/>`;
  body += `<circle cx="330" cy="470" r="46" fill="none" stroke="#b49a6a" stroke-opacity="0.45" stroke-width="6"/>`;
  body += `<rect y="${H / 2 - 2}" width="${W}" height="4" fill="#cfc6ad"/>`;
  body += `<rect width="${W}" height="${H}" fill="none" stroke="#b8ad8d" stroke-width="6"/>`;
  // the words, by hand: the heading underlined, every line a touch crooked
  const lines: { t: string; strong: boolean }[] = [];
  note.body.forEach((l, k) => wrap(l, k === 0 ? 30 : 38).forEach((t) => lines.push({ t, strong: k === 0 })));
  let y = top - 6;
  let k = 0;
  for (const { t, strong } of lines) {
    const tilt = Math.sin(k * 2.3) * 0.6;
    body += `<text x="56" y="${y}" transform="rotate(${tilt.toFixed(2)} 56 ${y})" font-family="${HAND}" font-size="${strong ? 19 : 17}" font-weight="${strong ? 700 : 400}" fill="#1f2f6b">${esc(t)}</text>`;
    if (strong && k === 0) body += `<path d="M56 ${y + 5} q90 4 330 -2" fill="none" stroke="#1f2f6b" stroke-width="1.6"/>`;
    y += rule;
    k++;
  }
  // tape across the top corners
  for (const [x, r] of [[34, -38], [W - 34, 38]] as const) body += `<rect x="${x - 46}" y="-6" width="92" height="30" transform="rotate(${r} ${x} 10)" fill="#f3ecd2" fill-opacity="0.85" stroke="#d8cfb0"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

export const MEMO = memo();
/** The paper's size in meters: US letter. */
export const MEMO_SIZE = [0.216, 0.279] as const;
