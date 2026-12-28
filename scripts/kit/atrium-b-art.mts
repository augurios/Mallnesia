// The printed art of Atrium B's floor and bridge (the pieces in ./atrium-b.mts): SVG documents, rendered to JPEG at
// build time (scripts/build-props.mts, `images`). From the photos atrium_upper-floors-from-ground (the walk-in watch
// kiosk under the bridge, the donut kiosk on it), stairs_center-curved-from-third-floor (the violet showcase island at
// the foot of the center stair) and atrium_third-floor-looking-down (the donut kiosk and the cafe tables on the
// bridge). Every name and line here is invented (CLAUDE.md, content guidelines): no real brands, in Costa Rican
// Spanish (colones). Keep the canvases small: each picture is a texture in its piece's file.

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const ROUND = "Arial Rounded MT Bold, Helvetica Neue, Arial, sans-serif";
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// ---- the walk-in watch kiosk ("Pulso") ------------------------------------------------------------------------

export const PULSO_NAME = "PULSO";
/** A smartwatch drawn flat: strap, case, screen with the time. */
const watch = (x: number, y: number, s: number, strap: string, time: string, round = false) => `
  <rect x="${x - s * 0.22}" y="${y - s * 0.95}" width="${s * 0.44}" height="${s * 1.9}" rx="${s * 0.2}" fill="${strap}"/>
  ${[-0.75, -0.6, 0.6, 0.75].map((k) => `<rect x="${x - s * 0.06}" y="${y + k * s - s * 0.025}" width="${s * 0.12}" height="${s * 0.05}" rx="${s * 0.02}" fill="#00000055"/>`).join("")}
  ${round ? `<circle cx="${x}" cy="${y}" r="${s * 0.42}" fill="#2a2c30"/><circle cx="${x}" cy="${y}" r="${s * 0.34}" fill="#0b0d10"/>` : `<rect x="${x - s * 0.36}" y="${y - s * 0.44}" width="${s * 0.72}" height="${s * 0.88}" rx="${s * 0.14}" fill="#2a2c30"/><rect x="${x - s * 0.29}" y="${y - s * 0.36}" width="${s * 0.58}" height="${s * 0.72}" rx="${s * 0.08}" fill="#0b0d10"/>`}
  <text x="${x}" y="${y + s * 0.07}" font-family="${SANS}" font-size="${s * 0.26}" font-weight="700" fill="#e8eef4" text-anchor="middle">${time}</text>
  <rect x="${x - s * 0.2}" y="${y + s * 0.13}" width="${s * 0.4}" height="${s * 0.035}" fill="${strap}"/>`;
/** The logo: a pulse line through a rounded square, then the name. */
const pulsoLogo = (x: number, y: number, s: number) => `
  <rect x="${x}" y="${y - s * 0.8}" width="${s}" height="${s}" rx="${s * 0.16}" fill="none" stroke="#1d8fd6" stroke-width="${s * 0.1}"/>
  <path d="M ${x + s * 0.12} ${y - s * 0.3} L ${x + s * 0.36} ${y - s * 0.3} L ${x + s * 0.46} ${y - s * 0.58} L ${x + s * 0.58} ${y - s * 0.04} L ${x + s * 0.68} ${y - s * 0.3} L ${x + s * 0.88} ${y - s * 0.3}" fill="none" stroke="#1d8fd6" stroke-width="${s * 0.09}" stroke-linejoin="round" stroke-linecap="round"/>
  <text x="${x + s * 1.18}" y="${y}" font-family="${SANS}" font-size="${s * 0.98}" font-weight="900" fill="#3a3d44" letter-spacing="${s * 0.06}">${PULSO_NAME}</text>`;
/** The sign band over the kiosk, a whole face: long faces 4.4 by 0.5 m (watches either side of the logo, the trades
 *  and a row of feature icons), short faces 2.6 by 0.5 m (the logo). Printed on white with a faint pattern. */
export const PULSO_BAND_PX = { long: [1408, 160] as [number, number], short: [832, 160] as [number, number] };
export const pulsoBandSvg = (long: boolean) => {
  const [W, H] = long ? PULSO_BAND_PX.long : PULSO_BAND_PX.short;
  const pattern = Array.from({ length: Math.ceil(W / 40) * 4 }, (_, k) => `<rect x="${(k % Math.ceil(W / 40)) * 40 + (Math.floor(k / Math.ceil(W / 40)) % 2) * 20}" y="${Math.floor(k / Math.ceil(W / 40)) * 40 + 8}" width="14" height="14" rx="3" fill="none" stroke="#e3e6ea" stroke-width="2"/>`).join("");
  if (!long) return svg(W, H, `<rect width="${W}" height="${H}" fill="#f6f7f8"/>${pattern}
    <path d="M 0 ${H} L 0 ${H - 30} Q ${W * 0.25} ${H - 60} ${W * 0.5} ${H - 22} L ${W * 0.5} ${H} Z" fill="#1d8fd6" opacity="0.85"/>
    ${pulsoLogo(W / 2 - 220, 104, 76)}
    <text x="${W / 2}" y="${H - 12}" font-family="${SANS}" font-size="20" font-weight="600" fill="#5d6270" text-anchor="middle" letter-spacing="4">RELOJES · LENTES · ACCESORIOS</text>`);
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#f6f7f8"/>${pattern}
    <path d="M 0 0 L 300 0 Q 230 80 330 160 L 0 160 Z" fill="#1d8fd6"/>
    <path d="M 0 0 L 230 0 Q 160 80 250 160 L 0 160 Z" fill="#14649c"/>
    ${watch(70, 82, 74, "#3c4aa8", "09:58")}${watch(160, 82, 74, "#6e2c5c", "12:30")}${watch(250, 82, 74, "#2b2d33", "08:41")}
    ${pulsoLogo(420, 100, 70)}
    <text x="${424}" y="140" font-family="${SANS}" font-size="20" font-weight="600" fill="#5d6270" letter-spacing="3">SMARTWATCH · RELOJES · LENTES DE SOL</text>
    <path d="M ${W - 460} 160 Q ${W - 400} 20 ${W - 250} 40 Q ${W - 120} 0 ${W - 40} 70 L ${W - 40} 160 Z" fill="#ef8fb6" opacity="0.55"/>
    <path d="M ${W - 380} 160 Q ${W - 300} 60 ${W - 180} 90 L ${W - 90} 160 Z" fill="#7fc4ee" opacity="0.6"/>
    ${watch(W - 300, 84, 86, "#e86a9a", "08:56")}${watch(W - 190, 84, 86, "#4a9ee0", "10:45")}
    <text x="${W - 245}" y="150" font-family="${SANS}" font-size="17" font-weight="700" fill="#3a3d44" text-anchor="middle">Reloj infantil con GPS</text>
    ${["Llamadas", "Mensajes", "Ubicación", "Pasos", "Ritmo cardiaco"].map((l, k) => `<circle cx="${W - 22}" cy="${20 + k * 28}" r="9" fill="#1d8fd6"/><text x="${W - 36}" y="${26 + k * 28}" font-family="${SANS}" font-size="13" font-weight="600" fill="#3a3d44" text-anchor="end">${l}</text>`).join("")}`);
};

/** A full-height printed panel on the kiosk's side (0.95 by 1.95 m): a smartwatch, the logo, an offer. */
export const PULSO_POSTER_PX: [number, number] = [380, 780];
export const pulsoPosterSvg = (variant: number) => {
  const [W, H] = PULSO_POSTER_PX;
  const [bg, strap, offer, line] = [
    ["#1f2a44", "#d9336e", "2x1", "en correas de silicona"],
    ["#14649c", "#2b2d33", "-20%", "en relojes deportivos"],
    ["#2b2d33", "#4a9ee0", "₡19 900", "reloj inteligente básico"],
  ][variant % 3];
  return svg(W, H, `<rect width="${W}" height="${H}" fill="${bg}"/>
    <path d="M 0 ${H * 0.55} Q ${W * 0.5} ${H * 0.42} ${W} ${H * 0.6} L ${W} ${H} L 0 ${H} Z" fill="#ffffff" opacity="0.08"/>
    <circle cx="${W / 2}" cy="${H * 0.36}" r="${W * 0.38}" fill="#ffffff" opacity="0.06"/>
    ${watch(W / 2, H * 0.36, 240, strap, "10:08", variant === 2)}
    <rect x="30" y="${H * 0.66}" width="${W - 60}" height="4" fill="#1d8fd6"/>
    <text x="${W / 2}" y="${H * 0.77}" font-family="${ROUND}" font-size="86" font-weight="900" fill="#ffffff" text-anchor="middle">${offer}</text>
    <text x="${W / 2}" y="${H * 0.82}" font-family="${SANS}" font-size="24" font-weight="700" fill="#cfe6f6" text-anchor="middle">${line}</text>
    <rect x="${W / 2 - 120}" y="${H - 96}" width="240" height="64" rx="10" fill="#f6f7f8"/>
    <g transform="translate(${W / 2 - 108} 0)">${pulsoLogo(0, H - 46, 40)}</g>`);
};

/** The red strips down the sides of a sunglasses tower ("UV 400 protection"), 0.08 by 1.6 m. */
export const UV_STRIP_PX: [number, number] = [40, 800];
export const uvStripSvg = () => {
  const [W, H] = UV_STRIP_PX;
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#c51f2a"/>
    <text transform="translate(${W * 0.68} ${H / 2}) rotate(-90)" font-family="${SANS}" font-size="24" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="3">PROTECCIÓN UV400 · PROTECCIÓN UV400</text>`);
};

// ---- the violet showcase island ("Voltio") ----------------------------------------------------------------------

export const VOLTIO_NAME = "VOLTIO";
const bolt = (x: number, y: number, s: number, fill: string) => `<path d="M ${x + s * 0.2} ${y - s} L ${x - s * 0.35} ${y + s * 0.1} L ${x + s * 0.02} ${y + s * 0.1} L ${x - s * 0.2} ${y + s} L ${x + s * 0.38} ${y - s * 0.15} L ${x + s * 0.02} ${y - s * 0.15} Z" fill="${fill}"/>`;
/** The top band (0.22 m tall): the name with its bolt, white on violet, a thin rule under it. Faces 2.9 m (long),
 *  1.1 m (end) and 0.78 m (chamfer): `w` is the face's width in meters. */
export const voltioTopSvg = (w: number) => {
  const W = Math.round(w * 260);
  const H = 58;
  const name = w > 1 ? `<text x="${W / 2 - (w > 2 ? 30 : 16)}" y="44" font-family="${ROUND}" font-size="40" font-weight="900" fill="#e9ecf7" text-anchor="middle" letter-spacing="2" font-style="italic">VOLT</text>${bolt(W / 2 + (w > 2 ? 48 : 34), 29, 20, "#f2c230")}<text x="${W / 2 + (w > 2 ? 86 : 72)}" y="44" font-family="${ROUND}" font-size="40" font-weight="900" fill="#e9ecf7" text-anchor="middle" font-style="italic">O</text>` : bolt(W / 2, 29, 20, "#f2c230");
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#2f2a78"/>
    <rect x="0" y="${H - 5}" width="${W}" height="2" fill="#5b55b8"/>${name}`);
};
/** The plinth band (0.18 m): the trades in a row of small white words, as the photo's brand logos (none real). */
export const voltioBaseSvg = (w: number) => {
  const W = Math.round(w * 260);
  const H = 47;
  const words = ["audífonos", "parlantes", "cargadores", "cables", "controles", "fundas", "relojes", "cámaras", "consolas", "memorias"];
  const n = Math.max(1, Math.floor(w * 3.2));
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#2f2a78"/>
    ${Array.from({ length: n }, (_, k) => `<text x="${((k + 0.5) * W) / n}" y="${k % 2 ? 34 : 22}" font-family="${k % 3 ? SANS : ROUND}" font-size="${k % 2 ? 13 : 15}" font-weight="${k % 2 ? 600 : 900}" fill="#e9ecf7" text-anchor="middle" ${k % 3 === 2 ? 'font-style="italic"' : ""}>${words[k % words.length]}</text>`).join("")}`);
};

// ---- the donut kiosk on the bridge ("Donas Locas") ---------------------------------------------------------------

export const DONAS_NAME = "Donas Locas";
/** A donut seen from above: the dough ring, the icing with a wavy edge, sprinkles. */
export const donutSvgShape = (x: number, y: number, r: number, icing: string, seed = 1) => {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const wave = Array.from({ length: 24 }, (_, k) => {
    const a = (k / 24) * Math.PI * 2;
    const rr = r * (0.86 + 0.06 * Math.sin(k * 2.3 + seed));
    return `${k ? "L" : "M"} ${x + Math.cos(a) * rr} ${y + Math.sin(a) * rr}`;
  }).join(" ");
  const colors = ["#e8463c", "#3d8ee0", "#f2c230", "#5cc25a", "#ffffff", "#c255d9"];
  const sprinkles = Array.from({ length: 22 }, (_, k) => {
    const a = rnd() * Math.PI * 2;
    const d = r * (0.48 + rnd() * 0.32);
    return `<rect x="${x + Math.cos(a) * d - r * 0.05}" y="${y + Math.sin(a) * d - r * 0.015}" width="${r * 0.1}" height="${r * 0.03}" rx="${r * 0.015}" fill="${colors[k % colors.length]}" transform="rotate(${rnd() * 180} ${x + Math.cos(a) * d} ${y + Math.sin(a) * d})"/>`;
  }).join("");
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#d9a35c"/><path d="${wave} Z" fill="${icing}"/>${sprinkles}<circle cx="${x}" cy="${y}" r="${r * 0.36}" fill="#d9a35c"/><circle cx="${x}" cy="${y}" r="${r * 0.28}" fill="#00000000" stroke="#b07a3a" stroke-width="${r * 0.04}"/>`;
};
const donasLogo = (x: number, y: number, s: number) => `
  <text x="${x}" y="${y - s * 0.55}" font-family="${ROUND}" font-size="${s * 0.62}" font-weight="900" fill="#c4202a" text-anchor="middle">donas</text>
  <text x="${x}" y="${y + s * 0.2}" font-family="${ROUND}" font-size="${s * 0.86}" font-weight="900" fill="#f0b81c" stroke="#7a3a10" stroke-width="${s * 0.03}" text-anchor="middle" letter-spacing="${s * 0.02}">l<tspan fill="#f0b81c">o</tspan>cas</text>`;
/** The canopy's straight faces (0.55 m tall): long ones 3.0 m (the logo, a little pixel mark, the trades), short ones
 *  1.2 m (the logo alone). White, as in the photo. */
export const DONAS_BAND_PX = { long: [1092, 200] as [number, number], short: [436, 200] as [number, number] };
export const donasBandSvg = (long: boolean) => {
  const [W, H] = long ? DONAS_BAND_PX.long : DONAS_BAND_PX.short;
  const pix = (x: number, y: number) => [[0, 0, "#c4202a"], [1, 0, "#f0b81c"], [2, 0, "#e8743c"], [0, 1, "#f0b81c"], [0, 2, "#c4202a"], [1, 2, "#e8743c"], [0, 3, "#f0b81c"]].map(([i, j, c]) => `<rect x="${x + (i as number) * 18}" y="${y + (j as number) * 18}" width="16" height="16" fill="${c}"/>`).join("");
  if (!long) return svg(W, H, `<rect width="${W}" height="${H}" fill="#f4f1ea"/>${donasLogo(W / 2, 128, 96)}`);
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#f4f1ea"/>
    ${pix(70, 52)}${donasLogo(W / 2 - 40, 128, 104)}${donutSvgShape(W / 2 + 160, 92, 46, "#5a2a18", 3)}
    <text x="${W - 60}" y="80" font-family="${SANS}" font-size="22" font-weight="800" fill="#c4202a" text-anchor="end">DONAS GOURMET</text>
    <text x="${W - 60}" y="110" font-family="${SANS}" font-size="22" font-weight="800" fill="#c4202a" text-anchor="end">CAFÉ · BEBIDAS</text>
    <text x="${W - 60}" y="140" font-family="${SANS}" font-size="22" font-weight="800" fill="#c4202a" text-anchor="end">PASTELITOS</text>`);
};
/** The menu boards hung under the canopy (0.34 m tall, `w` m wide): red capitals on white in a thin frame. */
export const DONAS_MENU = [
  ["DONAS", "GOURMET"],
  ["CAFÉ Y BEBIDAS"],
  ["DONAS PERSONALIZADAS", "Y EVENTOS ESPECIALES"],
  ["PASTELITOS DE", "JAMÓN Y QUESO"],
  ["BATIDOS Y", "CAFÉ FRÍO"],
  ["COMBO DONA", "+ CAFÉ ₡1 800"],
];
export const donasMenuSvg = (k: number, w: number) => {
  const W = Math.round(w * 300);
  const H = 102;
  const lines = DONAS_MENU[k % DONAS_MENU.length];
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#f7f5f0"/>
    <rect x="4" y="4" width="${W - 8}" height="${H - 8}" fill="none" stroke="#d9d3c6" stroke-width="3"/>
    ${lines.map((l, j) => `<text x="${W / 2}" y="${(lines.length === 1 ? 64 : 46 + j * 32)}" font-family="${SANS}" font-size="${lines.length === 1 ? 30 : 26}" font-weight="900" fill="#c4202a" text-anchor="middle">${l}</text>`).join("")}`);
};
/** The pastry counter's printed front (0.9 m tall, `w` m wide): "3x2" donuts under a pink drip. */
export const donasCounterSvg = (w: number) => {
  const W = Math.round(w * 220);
  const H = 198;
  const drip = Array.from({ length: Math.ceil(W / 46) }, (_, k) => `<path d="M ${k * 46} 0 L ${k * 46 + 46} 0 L ${k * 46 + 46} 20 Q ${k * 46 + 34} ${26 + (k % 3) * 14} ${k * 46 + 26} 22 Q ${k * 46 + 18} ${44 + (k % 2) * 16} ${k * 46 + 10} 24 Q ${k * 46 + 4} 20 ${k * 46} 22 Z" fill="#e5719b"/>`).join("");
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#8b857a"/>
    ${Array.from({ length: 12 }, (_, k) => `<rect x="0" y="${k * 17}" width="${W}" height="1" fill="#00000022"/>`).join("")}
    ${drip}
    <rect x="${W * 0.12}" y="76" width="${W * 0.36}" height="96" rx="10" fill="#f7f5f0"/>
    <text x="${W * 0.3}" y="114" font-family="${SANS}" font-size="26" font-weight="900" fill="#2b2b2b" text-anchor="middle">DONAS</text>
    <text x="${W * 0.3}" y="160" font-family="${ROUND}" font-size="44" font-weight="900" fill="#c4202a" text-anchor="middle">3x2</text>
    ${donutSvgShape(W * 0.68, 122, 52, "#e5719b", 7)}${donutSvgShape(W * 0.86, 140, 36, "#5a2a18", 9)}`);
};
