// The bathrooms' printed artwork (pieces.mts, "the bathrooms"): the entry sign over each entry hall, the plaques beside
// the men's and women's doorways, the baby changer's label, the hand dryer's sticker and the wet-floor sign. SVGs,
// rendered to JPEGs by scripts/build-props.mts. In-world text in Costa Rican Spanish (CLAUDE.md, Language). Pictograms
// are the usual ones, drawn here (no fonts or files needed for them). Each carries a little of the grime overlay the
// restaurants' prints use, so nothing looks freshly printed.
import { grime } from "./restaurants.mts";

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** The standing figure of a toilet sign, `h` px tall from its feet at (x, y): a man, or a woman in a flared dress. */
export function figure(woman: boolean, x: number, y: number, h: number, fill: string): string {
  const u = h / 100;
  const P = (px: number, py: number) => `${(x + px * u).toFixed(1)} ${(y - py * u).toFixed(1)}`;
  let s = `<circle cx="${x}" cy="${(y - 89 * u).toFixed(1)}" r="${(10 * u).toFixed(1)}" fill="${fill}"/>`;
  const limb = (a: [number, number], b: [number, number], w: number) => `<path d="M${P(...a)} L${P(...b)}" stroke="${fill}" stroke-width="${(w * u).toFixed(1)}" stroke-linecap="round"/>`;
  if (woman) {
    s += `<path d="M${P(-11, 76)} Q${P(0, 79)} ${P(11, 76)} L${P(25, 30)} L${P(-25, 30)} Z" fill="${fill}"/>`;
    s += limb([-13, 73], [-21, 47], 7) + limb([13, 73], [21, 47], 7);
    s += limb([-7.5, 31], [-7.5, 3], 8.5) + limb([7.5, 31], [7.5, 3], 8.5);
  } else {
    s += `<rect x="${(x - 13 * u).toFixed(1)}" y="${(y - 77 * u).toFixed(1)}" width="${(26 * u).toFixed(1)}" height="${(38 * u).toFixed(1)}" rx="${(8 * u).toFixed(1)}" fill="${fill}"/>`;
    s += limb([-19, 70], [-20, 41], 7.5) + limb([19, 70], [20, 41], 7.5);
    s += limb([-6.5, 42], [-6.5, 3], 10) + limb([6.5, 42], [6.5, 3], 10);
  }
  return s;
}

/** The wheelchair symbol, `h` px tall, its top left at (x, y). */
function wheelchair(x: number, y: number, h: number, fill: string): string {
  const u = h / 100;
  const P = (px: number, py: number) => `${(x + px * u).toFixed(1)} ${(y + py * u).toFixed(1)}`;
  return `<circle cx="${(x + 38 * u).toFixed(1)}" cy="${(y + 10 * u).toFixed(1)}" r="${(9 * u).toFixed(1)}" fill="${fill}"/>` +
    `<path d="M${P(38, 22)} L${P(40, 52)} L${P(68, 52)} L${P(80, 84)}" stroke="${fill}" stroke-width="${(9 * u).toFixed(1)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M${P(40, 36)} L${P(60, 36)}" stroke="${fill}" stroke-width="${(8 * u).toFixed(1)}" stroke-linecap="round"/>` +
    `<path d="M${P(28, 44)} A ${(26 * u).toFixed(1)} ${(26 * u).toFixed(1)} 0 1 0 ${P(64, 76)}" stroke="${fill}" stroke-width="${(7 * u).toFixed(1)}" fill="none" stroke-linecap="round"/>`;
}

export const ENTRY_PX: [number, number] = [1300, 320];
/** Over each entry hall, both faces: "SERVICIOS SANITARIOS", the two figures and the wheelchair, white on navy. */
export function entrySvg(): string {
  const [w, h] = ENTRY_PX;
  let p = `<rect width="${w}" height="${h}" fill="#1c2a3c"/><rect x="14" y="14" width="${w - 28}" height="${h - 28}" rx="10" fill="none" stroke="#c9cfd6" stroke-width="5"/>`;
  p += figure(false, 120, 262, 200, "#e8ebee") + figure(true, 215, 262, 200, "#e8ebee");
  p += `<rect x="285" y="60" width="5" height="200" fill="#c9cfd6"/>`;
  p += `<text x="330" y="150" font-family="${SANS}" font-weight="800" font-size="92" letter-spacing="4" fill="#e8ebee" textLength="${w - 520}" lengthAdjust="spacingAndGlyphs">SERVICIOS</text>`;
  p += `<text x="330" y="258" font-family="${SANS}" font-weight="800" font-size="92" letter-spacing="4" fill="#e8ebee" textLength="${w - 520}" lengthAdjust="spacingAndGlyphs">SANITARIOS</text>`;
  p += `<rect x="${w - 170}" y="80" width="130" height="160" rx="10" fill="#2b5aa8"/>` + wheelchair(w - 160, 92, 135, "#ffffff");
  return svg(w, h, p + grime(w, h, "bathentry", 0.8));
}

export const PLAQUE_PX: [number, number] = [440, 600];
/** Beside a room's doorway: the figure on the room's colour (blue for the men, deep rose for the women), the word under
 *  it, and a row of braille dots. */
export function plaqueSvg(woman: boolean): string {
  const [w, h] = PLAQUE_PX;
  const bg = woman ? "#8e2346" : "#1f4f8f";
  let p = `<rect width="${w}" height="${h}" fill="${bg}"/><rect x="16" y="16" width="${w - 32}" height="${h - 32}" rx="18" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="4"/>`;
  p += figure(woman, w / 2, 400, 330, "#ffffff");
  p += `<text x="${w / 2}" y="490" text-anchor="middle" font-family="${SANS}" font-weight="800" font-size="${woman ? 78 : 60}" letter-spacing="3" fill="#ffffff">${woman ? "DAMAS" : "CABALLEROS"}</text>`;
  // braille: dots in cells of 2 x 3
  const cells = woman ? 5 : 10;
  const x0 = w / 2 - (cells * 26) / 2;
  for (let c = 0; c < cells; c++)
    for (let k = 0; k < 6; k++) if ((c * 7 + k * 3) % 5 < 3) p += `<circle cx="${x0 + c * 26 + (k % 2) * 10 + 3}" cy="${530 + Math.floor(k / 2) * 10}" r="3.4" fill="#ffffff" fill-opacity="0.85"/>`;
  return svg(w, h, p + grime(w, h, woman ? "plaquew" : "plaquem", 0.7));
}

export const CHANGER_PX: [number, number] = [640, 300];
/** The baby changer's front label: the changing pictogram and "CAMBIADOR DE BEBÉS", with the weight limit. */
export function changerSvg(): string {
  const [w, h] = CHANGER_PX;
  let p = `<rect width="${w}" height="${h}" fill="#d2cec3"/><rect x="20" y="20" width="${w - 40}" height="${h - 40}" rx="12" fill="#3d6f86"/>`;
  // an adult's figure leaning over a baby on a table
  p += `<rect x="60" y="190" width="200" height="14" rx="6" fill="#ffffff"/><rect x="70" y="204" width="10" height="50" fill="#ffffff"/><rect x="240" y="204" width="10" height="50" fill="#ffffff"/>`;
  p += `<circle cx="110" cy="170" r="14" fill="#ffffff"/><rect x="122" y="160" width="80" height="24" rx="12" fill="#ffffff"/>`;
  p += `<circle cx="230" cy="62" r="18" fill="#ffffff"/><path d="M228 82 Q250 120 214 160" stroke="#ffffff" stroke-width="24" stroke-linecap="round" fill="none"/>`;
  p += `<text x="290" y="125" font-family="${SANS}" font-weight="800" font-size="46" fill="#ffffff">CAMBIADOR</text>`;
  p += `<text x="290" y="180" font-family="${SANS}" font-weight="800" font-size="46" fill="#ffffff">DE BEBÉS</text>`;
  p += `<text x="290" y="232" font-family="${SANS}" font-weight="500" font-size="26" fill="#e2ecf0">Peso máximo 22 kg</text>`;
  return svg(w, h, p + grime(w, h, "changer", 1.1));
}

export const DRYER_PX: [number, number] = [300, 200];
/** The hand dryer's sticker: two hands under the nozzle and "COLOQUE LAS MANOS DEBAJO". */
export function dryerSvg(): string {
  const [w, h] = DRYER_PX;
  let p = `<rect width="${w}" height="${h}" fill="#232629"/>`;
  for (const x of [95, 150]) p += `<path d="M${x} 110 q-8 -38 4 -44 q8 -3 10 10 l2 -22 q4 -8 10 0 l2 22 l2 -16 q5 -7 10 0 l0 50 q-2 14 -20 14 z" fill="#e6e6e1"/>`;
  p += `<path d="M75 40 L225 40" stroke="#e6e6e1" stroke-width="6"/><path d="M150 46 l-10 14 h20 z" fill="#e6e6e1"/>`;
  p += `<text x="${w / 2}" y="160" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="22" fill="#e6e6e1">COLOQUE LAS MANOS</text>`;
  p += `<text x="${w / 2}" y="186" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="22" fill="#e6e6e1">DEBAJO</text>`;
  return svg(w, h, p + grime(w, h, "dryer", 0.9));
}

export const WET_PX: [number, number] = [300, 620];
/** One face of the yellow A-frame: "¡CUIDADO!", a figure slipping, "PISO MOJADO". */
export function wetFloorSvg(): string {
  const [w, h] = WET_PX;
  let p = `<rect width="${w}" height="${h}" fill="#e2b11f"/>`;
  p += `<rect x="20" y="40" width="${w - 40}" height="80" fill="#151515"/><text x="${w / 2}" y="98" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="50" fill="#e2b11f">¡CUIDADO!</text>`;
  // a warning triangle with the slipping figure
  p += `<path d="M150 160 L262 360 L38 360 Z" fill="none" stroke="#151515" stroke-width="16" stroke-linejoin="round"/>`;
  p += `<circle cx="168" cy="232" r="13" fill="#151515"/><path d="M160 248 L140 290 L170 318 M140 290 L104 312 M152 262 L188 256 M150 266 L122 250" stroke="#151515" stroke-width="12" stroke-linecap="round" fill="none"/>`;
  p += `<path d="M70 336 Q110 326 150 338 T230 336" stroke="#151515" stroke-width="6" fill="none"/>`;
  p += `<text x="${w / 2}" y="440" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="58" fill="#151515">PISO</text>`;
  p += `<text x="${w / 2}" y="505" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="54" fill="#151515" textLength="${w - 50}" lengthAdjust="spacingAndGlyphs">MOJADO</text>`;
  return svg(w, h, p + grime(w, h, "wetfloor", 1.3));
}
