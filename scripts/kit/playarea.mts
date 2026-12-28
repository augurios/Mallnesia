// The printed art of Atrium A's floor (play_* and kiosk_isla_* in ./pieces.mts): SVG documents, rendered to JPEG at
// build time (scripts/build-props.mts, `images`). From the photos stairs_southern-tower-and-elevators-from-ground and
// atrium_upper-floors-from-center-1/2: a children's play area (turf, foam blocks, a ball pit and a bounce house behind
// belt stanchions) between a big jewellery island with a dark green script fascia and a white tech kiosk under a
// yellow lightbox header. Every name and line here is invented (CLAUDE.md, content guidelines), in Costa Rican Spanish
// (colones). Keep the canvases small: each picture is a texture in its piece's file.

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const ROUND = "Arial Rounded MT Bold, Helvetica Neue, Arial, sans-serif";
const SCRIPT = "Snell Roundhand, Brush Script MT, Apple Chancery, cursive";

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** The play area's name, as a block of letters in the foam blocks' colours. */
export const PLAY_NAME = "BRINCOLANDIA";
const BLOCK_COLORS = ["#d8322c", "#2a62c4", "#e9b81f", "#3c9a3a", "#7c3cb0"];

/** The A-frame board at the play area's gap (both faces): the name, the rules, the price and the hours. */
export const PLAY_SIGN_PX: [number, number] = [360, 560];
export const playSignSvg = () => {
  const [W, H] = PLAY_SIGN_PX;
  const letters = [...PLAY_NAME].map((c, k) => {
    const x = 26 + k * 25.6;
    const y = 74 + (k % 2 ? 6 : -4);
    return `<rect x="${x - 2}" y="${y - 30}" width="25" height="34" rx="5" fill="${BLOCK_COLORS[k % BLOCK_COLORS.length]}"/><text x="${x + 10.5}" y="${y - 3}" font-family="${ROUND}" font-size="26" font-weight="900" fill="#ffffff" text-anchor="middle">${c}</text>`;
  });
  const rules = ["Niños y niñas de 2 a 10 años", "Sin zapatos · medias obligatorias", "Un adulto responsable debe", "permanecer junto al área", "No se permite comida ni bebida", "Máximo 15 niños a la vez"];
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#f4f0e4"/>
    <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="18" fill="none" stroke="#2a62c4" stroke-width="6"/>
    ${letters.join("")}
    <text x="${W / 2}" y="118" font-family="${SANS}" font-size="20" font-weight="800" fill="#2a62c4" text-anchor="middle" letter-spacing="3">ZONA INFANTIL</text>
    <rect x="30" y="140" width="${W - 60}" height="4" fill="#e9b81f"/>
    ${rules.map((l, k) => `<text x="${k === 3 ? 50 : 34}" y="${184 + k * 34}" font-family="${SANS}" font-size="18" font-weight="${k === 3 ? 600 : 700}" fill="#2b2b2b">${k === 3 ? "" : "• "}${l}</text>`).join("")}
    <rect x="30" y="392" width="${W - 60}" height="74" rx="12" fill="#d8322c"/>
    <text x="${W / 2}" y="428" font-family="${ROUND}" font-size="34" font-weight="900" fill="#ffffff" text-anchor="middle">₡2 500</text>
    <text x="${W / 2}" y="454" font-family="${SANS}" font-size="17" font-weight="700" fill="#ffe2d6" text-anchor="middle">los 30 minutos · ₡4 000 la hora</text>
    <text x="${W / 2}" y="500" font-family="${SANS}" font-size="16" font-weight="700" fill="#2b2b2b" text-anchor="middle">Lunes a domingo · 10 a. m. a 8 p. m.</text>
    <text x="${W / 2}" y="530" font-family="${SANS}" font-size="13" font-weight="500" fill="#555555" text-anchor="middle">Si un niño o una niña se pierde, avise al personal.</text>`);
};

/** The laminated card hung on the belt across the gap: closed. */
export const CLOSED_PX: [number, number] = [240, 150];
export const closedCardSvg = () => {
  const [W, H] = CLOSED_PX;
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#f6f3ea"/>
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="10" fill="none" stroke="#d8322c" stroke-width="5"/>
    <text x="${W / 2}" y="72" font-family="${ROUND}" font-size="46" font-weight="900" fill="#d8322c" text-anchor="middle">CERRADO</text>
    <text x="${W / 2}" y="104" font-family="${SANS}" font-size="16" font-weight="700" fill="#2b2b2b" text-anchor="middle">Volvemos mañana</text>
    <text x="${W / 2}" y="128" font-family="${SANS}" font-size="13" font-weight="500" fill="#555555" text-anchor="middle">a las 10 a. m. · ¡Gracias!</text>`);
};

/** The jeweller's fascia, a whole face of the band between its wood bead and crown: the name in gilt script on the dark
 *  green lacquer. Long faces 6.0 by 0.335 m (with the line under the name), short faces 3.0 by 0.335 m. */
export const JEWEL_NAME = "Joyería Destellos";
export const JEWEL_PX = { long: [1536, 86] as [number, number], short: [768, 86] as [number, number] };
export const jewelFasciaSvg = (long: boolean) => {
  const [W, H] = long ? JEWEL_PX.long : JEWEL_PX.short;
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#1a2621"/>
    <text x="${W / 2}" y="${long ? 52 : 60}" font-family="${SCRIPT}" font-size="${long ? 52 : 50}" font-weight="700" fill="#d2bd82" text-anchor="middle">${JEWEL_NAME}</text>
    ${long ? `<text x="${W / 2}" y="73" font-family="${SANS}" font-size="11" font-weight="600" fill="#9c8a5a" text-anchor="middle" letter-spacing="7">ORO · PLATA · RELOJES · DESDE 1996</text>` : ""}`);
};

/** A small card in the jeweller's glass: "2x1 en anteojos"-style promotion from the photo, reworded. */
export const JEWEL_CARD_PX: [number, number] = [160, 200];
export const jewelCardSvg = () => {
  const [W, H] = JEWEL_CARD_PX;
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#ffffff"/>
    <rect x="0" y="0" width="${W}" height="70" fill="#c4202a"/>
    <text x="${W / 2}" y="54" font-family="${ROUND}" font-size="48" font-weight="900" fill="#ffffff" text-anchor="middle">-30%</text>
    <text x="${W / 2}" y="104" font-family="${SANS}" font-size="20" font-weight="800" fill="#c4202a" text-anchor="middle">EN RELOJES</text>
    <text x="${W / 2}" y="134" font-family="${SANS}" font-size="15" font-weight="600" fill="#2b2b2b" text-anchor="middle">Grabado gratis</text>
    <text x="${W / 2}" y="158" font-family="${SANS}" font-size="15" font-weight="600" fill="#2b2b2b" text-anchor="middle">en aros y cadenas</text>
    <text x="${W / 2}" y="186" font-family="${SANS}" font-size="11" font-weight="500" fill="#777777" text-anchor="middle">Aplican restricciones</text>`);
};

/** The tech kiosk's lightbox header, the whole face of the box: the name on yellow, its trades and a wifi mark on the
 *  long faces (4.8 by 0.5 m), the name alone on the short ones (2.4 by 0.5 m). */
export const TECH_NAME = "Tiquitec";
export const TECH_PX = { long: [1024, 107] as [number, number], short: [512, 107] as [number, number] };
export const techHeaderSvg = (long: boolean) => {
  const [W, H] = long ? TECH_PX.long : TECH_PX.short;
  const wifi = (x: number, y: number, s: number) => [0.9, 0.62, 0.34].map((r) => `<path d="M ${x - r * s} ${y - r * s * 0.15} A ${r * s} ${r * s} 0 0 1 ${x + r * s} ${y - r * s * 0.15}" fill="none" stroke="#1d2a6b" stroke-width="${s * 0.13}" stroke-linecap="round"/>`).join("") + `<circle cx="${x}" cy="${y + s * 0.02}" r="${s * 0.1}" fill="#1d2a6b"/>`;
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#f0c51e"/>
    <rect x="0" y="${H - 8}" width="${W}" height="8" fill="#1d2a6b"/>
    <text x="${long ? W * 0.4 : W / 2}" y="${long ? 58 : 72}" font-family="${ROUND}" font-size="${long ? 54 : 58}" font-weight="900" fill="#1d2a6b" text-anchor="middle">${TECH_NAME}</text>
    ${long ? `<text x="${W * 0.4}" y="86" font-family="${SANS}" font-size="17" font-weight="700" fill="#1d2a6b" text-anchor="middle">Tecnología, Gaming, Accesorios, Reparaciones</text>${wifi(W * 0.86, 66, 42)}` : ""}`);
};

/** The red lightbox inside the tech kiosk's glass: "repairs while you wait". */
export const REPAIR_PX: [number, number] = [400, 80];
export const repairSignSvg = () => {
  const [W, H] = REPAIR_PX;
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#c11d24"/>
    <rect x="5" y="5" width="${W - 10}" height="${H - 10}" fill="none" stroke="#f0c51e" stroke-width="3"/>
    <text x="${W / 2}" y="${H * 0.66}" font-family="${ROUND}" font-size="36" font-weight="900" fill="#f0c51e" text-anchor="middle" font-style="italic">Reparaciones al instante</text>`);
};
