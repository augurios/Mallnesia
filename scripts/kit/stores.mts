// The mall's stores (store_* in ./pieces.mts): the brands and their printed artwork, as SVG documents rendered to JPEG
// at build time (scripts/build-props.mts, `images`), like the restaurants (./restaurants.mts).
//
// Every brand is invented (CLAUDE.md, content guidelines: no real names). They are *inspired* by what the halls of the
// real mall sell (reference/photos/hall_*: phone accessories everywhere, small clothing boutiques, kids' clothes, shoes,
// opticians, jewellers, toys and plush, perfume, phone repair, bags), but use no real shop's name, logo or lettering.
// In-world text is Costa Rican Spanish, prices in colones. Names are proposals for Augusto to change: everything a
// player reads is here.
//
// Each brand gives one picture: its fascia, the 4.5 m band over the shop front, with the sign drawn on it. A "box"
// sign is a lightbox standing off the band (the middle of the picture, drawn again on the box's face). All of it
// carries baked grime: night, an old mall, lights off.
import { grime } from "./restaurants.mts";

/** What a store sells: which fit-out stands inside it (scripts/kit/pieces.mts builds one per trade). */
export type Trade = "celulares" | "ropa" | "infantil" | "zapatos" | "optica" | "joyeria" | "juguetes" | "perfumeria" | "servicio" | "bolsos";
/** The shop front: aluminium and glass, a 90s dark wood front, or the roller shutter down for the night. */
export type StoreFront = "glass" | "wood" | "shutter";

export interface StoreBrand {
  id: string;
  name: string; // on the sign
  tag: string; // the line under it ("" for none)
  trade: Trade;
  front: StoreFront;
  /** How the sign is drawn: the whole band printed in the brand's colour, a lightbox on a plain band, letters on a
   *  plain band, or a lightbox with a script name. */
  sign: "band" | "box" | "letters" | "script";
  main: string; // the band (band) or the box (box, script)
  ink: string; // the lettering
  accent: string; // a stripe, the tag
  /** Lettering: heavy sans, wide sans, serif, script. */
  type: "bold" | "wide" | "serif" | "script";
  /** A poster on the glass, one of PROMOS (left out behind a shutter). */
  promo?: string;
}

const B = (id: string, name: string, tag: string, trade: Trade, front: StoreFront, sign: StoreBrand["sign"], main: string, ink: string, accent: string, type: StoreBrand["type"], promo?: string): StoreBrand => ({ id, name, tag, trade, front, sign, main, ink, accent, type, promo });

export const STORE_BRANDS: StoreBrand[] = [
  // phone accessories: most of the halls (hall_kiosks-first-floor, hall_kiosks-second-floor)
  B("celumania", "CELUMANÍA", "ACCESORIOS PARA TU CELULAR", "celulares", "glass", "band", "#1b1b1d", "#f4f4f0", "#e4202a", "bold", "temperados"),
  B("mundocel", "MUNDO CELULAR", "TODO LO QUE NECESITÁS", "celulares", "glass", "band", "#0f3f8c", "#ffffff", "#f6c21a", "wide", "credito"),
  B("fundas", "Fundas y Más", "ACCESORIOS", "celulares", "shutter", "box", "#e5498f", "#ffffff", "#ffd1e4", "script"),
  B("tecnopunto", "TECNOPUNTO", "CARGADORES · AUDÍFONOS · CABLES", "celulares", "glass", "letters", "#e8e6e0", "#183c7a", "#2aa1d8", "wide"),
  B("zonamovil", "ZONA MÓVIL", "", "celulares", "shutter", "band", "#d81f26", "#ffffff", "#1b1b1d", "bold"),
  B("celuexpress", "CELU EXPRESS", "ENTREGA INMEDIATA", "celulares", "glass", "box", "#1a1a1a", "#5be0ff", "#ff3fb4", "bold", "credito"),
  B("sabana", "ACCESORIOS LA SABANA", "", "celulares", "wood", "letters", "#ece8de", "#2c2a27", "#a1281f", "serif"),
  B("megacel", "MEGACEL", "LIBERAMOS TU TELÉFONO", "celulares", "glass", "band", "#f2b51a", "#1b1b1d", "#1b1b1d", "bold", "temperados"),
  B("digitalcenter", "DIGITAL CENTER", "", "celulares", "shutter", "box", "#2a2f8f", "#ffffff", "#7fd0ff", "wide"),
  B("pixel", "PIXEL CR", "GAMER · CELULARES · TABLETS", "celulares", "glass", "band", "#151515", "#40ff9a", "#40ff9a", "wide"),
  // clothing (hall_storefronts-and-led-screens, hall_kiosks-second-floor: mannequins in the glass)
  B("aleli", "Alelí", "BOUTIQUE", "ropa", "glass", "script", "#f3eee6", "#5a3b52", "#c9a24b", "script", "coleccion"),
  B("urbana", "MODA URBANA", "", "ropa", "glass", "band", "#202020", "#ffffff", "#c9c9c9", "wide", "liquidacion"),
  B("vistete", "VÍSTETE", "DAMA · CABALLERO", "ropa", "shutter", "letters", "#e6e2da", "#1f1f1f", "#b23a48", "serif"),
  B("percha", "LA PERCHA", "ROPA AMERICANA", "ropa", "glass", "box", "#b8322e", "#fff4e0", "#fff4e0", "bold", "liquidacion"),
  B("denim", "DENIM 506", "JEANS", "ropa", "wood", "band", "#1f3a5f", "#e9e2d0", "#c98a3a", "bold"),
  B("trapitos", "Trapitos", "ROPA DE MODA", "ropa", "glass", "script", "#ffe2ea", "#c2185b", "#7a1a3a", "script", "coleccion"),
  B("chic", "ESTILO CHIC", "", "ropa", "shutter", "letters", "#f0ede6", "#8a6a2f", "#2a2a2a", "serif"),
  B("marea", "MAREA", "TRAJES DE BAÑO · PLAYA", "ropa", "glass", "band", "#0f8fa8", "#ffffff", "#ffd36a", "wide", "liquidacion"),
  // kids' clothes (hall_storefronts-and-led-screens: a pink lightbox over a glass front, a pram in the window)
  B("angelito", "Pequeño Ángel", "ROPA PARA NIÑOS", "infantil", "glass", "script", "#e9a6c4", "#ffffff", "#9a5a2a", "script", "coleccion"),
  B("mundobebe", "MUNDO BEBÉ", "", "infantil", "shutter", "box", "#7ec6e8", "#ffffff", "#fff17a", "bold"),
  B("colorin", "COLORÍN", "MODA INFANTIL", "infantil", "glass", "letters", "#f4f1e9", "#e0472b", "#2a9a4a", "bold"),
  // shoes
  B("pasofirme", "PASO FIRME", "CALZADO", "zapatos", "glass", "band", "#3a2416", "#f0d9b5", "#c98a3a", "serif", "dosporuno"),
  B("lafama", "CALZADO LA FAMA", "DESDE 1987", "zapatos", "wood", "letters", "#e8e3d8", "#6b1f1a", "#2a2a2a", "serif"),
  B("tenis360", "TENIS 360", "", "zapatos", "glass", "band", "#e8e8e8", "#111111", "#ff5a1f", "wide", "liquidacion"),
  B("pisadas", "PISADAS", "", "zapatos", "shutter", "box", "#6a3f8f", "#ffffff", "#ffd36a", "bold"),
  B("lucia", "Zapatería Lucía", "", "zapatos", "glass", "script", "#f6efe6", "#7a2a3a", "#c9a24b", "script", "dosporuno"),
  // opticians (hall_entrance-to-atrium-east: a blue box sign, a glass front, posters in the glass)
  B("vistaclara", "ÓPTICA VISTA CLARA", "LENTES PARA TODA LA FAMILIA", "optica", "glass", "band", "#1550a8", "#ffffff", "#9fd2ff", "wide", "examen"),
  B("opfamiliar", "ÓPTICA FAMILIAR", "", "optica", "glass", "letters", "#eeeeea", "#0f5a6a", "#0f5a6a", "bold", "examen"),
  B("lentes", "LENTES Y MÁS", "ARMAZONES · LENTES DE CONTACTO", "optica", "shutter", "box", "#0c6b5a", "#ffffff", "#bff0e0", "bold"),
  B("mirada", "ÓPTICA LA MIRADA", "", "optica", "wood", "letters", "#e9e5dc", "#1f2a44", "#c9a24b", "serif", "examen"),
  // jewellers and watches: the 90s dark wood fronts (hall_entrance-to-atrium-east, the carved door beside the optician)
  B("quetzal", "JOYERÍA EL QUETZAL", "ORO · PLATA · RELOJES", "joyeria", "wood", "letters", "#1e1612", "#d4b16a", "#d4b16a", "serif"),
  B("oroyplata", "ORO Y PLATA", "COMPRA Y VENTA", "joyeria", "wood", "band", "#2a1d12", "#e6c77a", "#e6c77a", "serif"),
  B("relojeria", "RELOJERÍA CENTRAL", "REPARACIÓN DE RELOJES", "joyeria", "shutter", "letters", "#ebe7de", "#2a2a2a", "#a1281f", "serif"),
  B("bisuteria", "Bisutería Estrella", "", "joyeria", "glass", "script", "#2a2a2e", "#f2d38a", "#f2d38a", "script"),
  // toys, plush and gifts (hall_kiosks-first-floor: plush piled high)
  B("pinata", "JUGUETERÍA PIÑATA", "", "juguetes", "glass", "band", "#f6c21a", "#d81f26", "#1a6ad8", "bold", "dosporuno"),
  B("peluches", "PELUCHES Y MÁS", "REGALOS PARA TODA OCASIÓN", "juguetes", "glass", "box", "#ff7eb6", "#ffffff", "#7a2a8a", "bold"),
  B("detalles", "Detalles", "REGALOS", "juguetes", "shutter", "script", "#f1e9df", "#b0413e", "#5a7a3a", "script"),
  B("baul", "EL BAÚL MÁGICO", "JUGUETES", "juguetes", "wood", "band", "#5a2a7a", "#ffd36a", "#ffd36a", "serif"),
  // perfume and cosmetics
  B("esencia", "ESENCIA", "PERFUMERÍA", "perfumeria", "glass", "letters", "#f2efe9", "#1a1a1a", "#c9a24b", "serif", "dosporuno"),
  B("aromas", "AROMAS", "PERFUMES ORIGINALES", "perfumeria", "glass", "band", "#3a1f4f", "#f4e3ff", "#d2a8ff", "wide"),
  B("belleza", "BELLEZA TOTAL", "COSMÉTICOS", "perfumeria", "shutter", "box", "#d6336c", "#ffffff", "#ffd1e0", "bold"),
  B("vale", "Cosméticos Vale", "", "perfumeria", "glass", "script", "#fde8ef", "#a8326a", "#5a2a3a", "script", "coleccion"),
  // phone repair (hall_kiosks-second-floor: "centro de servicios", "reparaciones inmediatas")
  B("reparaciones", "REPARACIONES INMEDIATAS", "PANTALLAS · BATERÍAS · SOFTWARE", "servicio", "glass", "band", "#0b2a5a", "#ffffff", "#ff3b30", "bold", "pantallas"),
  B("centroserv", "CENTRO DE SERVICIO", "ESPECIALISTAS EN CELULARES", "servicio", "shutter", "band", "#1a1a1a", "#ffcc00", "#ffcc00", "wide"),
  B("tecnicell", "TECNICELL", "SOPORTE TÉCNICO", "servicio", "glass", "box", "#00a3a3", "#ffffff", "#e8fffb", "wide", "pantallas"),
  // bags and travel
  B("carteras", "BOLSOS Y CARTERAS", "", "bolsos", "glass", "letters", "#eee9e0", "#5a3a22", "#5a3a22", "serif", "liquidacion"),
  B("viajero", "MALETAS EL VIAJERO", "", "bolsos", "shutter", "band", "#24476b", "#ffffff", "#f6c21a", "bold"),
  B("nia", "Nía", "ACCESORIOS", "bolsos", "glass", "script", "#1f1f22", "#f5d0c5", "#f5d0c5", "script", "coleccion"),
];

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const WIDE = "Futura, Avenir Next, Helvetica Neue, Arial, sans-serif";
const SERIF = "Didot, Georgia, Times New Roman, serif";
const SCRIPT = "Snell Roundhand, Brush Script MT, Apple Chancery, cursive";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const svg = (w: number, h: number, body: string, scale = 1) => `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * scale)}" height="${Math.round(h * scale)}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const fontOf = (b: StoreBrand) =>
  b.type === "script" ? `font-family="${SCRIPT}" font-weight="700"` : b.type === "serif" ? `font-family="${SERIF}" font-weight="700"` : b.type === "wide" ? `font-family="${WIDE}" font-weight="700" letter-spacing="6"` : `font-family="${SANS}" font-weight="900"`;
/** Letters sized to fit a width: the size for `text` set in about `w` units at most `max` high. */
const fit = (text: string, w: number, max: number, perChar = 0.62) => Math.min(max, w / Math.max(1, text.length * perChar));
/** A script face's width per character: its capitals (swash) run far wider than its lower case. */
const scriptPer = (text: string) => {
  const letters = [...text].filter((c) => c.trim());
  const caps = letters.filter((c) => c !== c.toLowerCase()).length / Math.max(1, letters.length);
  return 0.52 + 0.38 * caps;
};

/** The fascia's picture: drawn on a 1500 x 250 canvas (4.5 m over 0.75 m). */
export const STORE_FASCIA_PX: [number, number] = [1500, 250];
/** Where the lightbox sits on the band, as a fraction of the picture's width and height: [u0, v0, u1, v1]. */
export const STORE_BOX_UV: [number, number, number, number] = [0.2, 0.1, 0.8, 0.9];

export function storeFasciaSvg(b: StoreBrand): string {
  const [W, H] = STORE_FASCIA_PX;
  const f = fontOf(b);
  let body = "";
  const name = esc(b.name);
  const tag = esc(b.tag);
  const script = b.type === "script";
  if (b.sign === "band") {
    body += `<rect width="${W}" height="${H}" fill="${b.main}"/>`;
    body += `<rect y="${H - 16}" width="${W}" height="8" fill="${b.accent}"/>`;
    const s = fit(b.name, W * 0.82, tag ? 120 : 150, script ? scriptPer(b.name) : b.type === "wide" ? 0.78 : 0.66);
    body += `<text x="${W / 2}" y="${tag ? H * 0.58 : H * 0.66}" ${f} font-size="${s.toFixed(0)}" fill="${b.ink}" text-anchor="middle">${name}</text>`;
    if (tag) body += `<text x="${W / 2}" y="${H * 0.84}" font-family="${SANS}" font-weight="700" font-size="${fit(b.tag, W * 0.7, 34, 0.6).toFixed(0)}" letter-spacing="3" fill="${b.accent}" text-anchor="middle">${tag}</text>`;
  } else if (b.sign === "letters") {
    body += `<rect width="${W}" height="${H}" fill="${b.main}"/>`;
    const s = fit(b.name, W * 0.8, tag ? 115 : 140, script ? scriptPer(b.name) : b.type === "wide" ? 0.78 : 0.66);
    // the letters stand off the band: a soft shadow under each
    body += `<text x="${W / 2 + 4}" y="${(tag ? H * 0.58 : H * 0.66) + 5}" ${f} font-size="${s.toFixed(0)}" fill="#000000" fill-opacity="0.25" text-anchor="middle">${name}</text>`;
    body += `<text x="${W / 2}" y="${tag ? H * 0.58 : H * 0.66}" ${f} font-size="${s.toFixed(0)}" fill="${b.ink}" text-anchor="middle">${name}</text>`;
    if (tag) body += `<text x="${W / 2}" y="${H * 0.84}" font-family="${SANS}" font-weight="700" font-size="${fit(b.tag, W * 0.6, 30, 0.6).toFixed(0)}" letter-spacing="4" fill="${b.accent}" text-anchor="middle">${tag}</text>`;
  } else {
    // a lightbox in the middle of a plain painted band (the band's grey; the box is the brand's)
    const [u0, v0, u1, v1] = STORE_BOX_UV;
    const [x0, y0, bw, bh] = [u0 * W, v0 * H, (u1 - u0) * W, (v1 - v0) * H];
    body += `<rect width="${W}" height="${H}" fill="#c9c5bc"/>`;
    body += `<rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" fill="${b.main}"/>`;
    body += `<rect x="${x0 + 10}" y="${y0 + 10}" width="${bw - 20}" height="${bh - 20}" fill="none" stroke="${b.accent}" stroke-opacity="0.6" stroke-width="3"/>`;
    const s = fit(b.name, bw * 0.84, tag ? 105 : 130, script ? scriptPer(b.name) : b.type === "wide" ? 0.78 : 0.66);
    // the lettering stays on the box's face (the band round it is only painted): clipped to it, whatever the font
    body += `<clipPath id="box${b.id}"><rect x="${x0 + 12}" y="${y0 + 6}" width="${bw - 24}" height="${bh - 12}"/></clipPath><g clip-path="url(#box${b.id})">`;
    body += `<text x="${W / 2}" y="${y0 + bh * (tag ? 0.56 : 0.66)}" ${f} font-size="${s.toFixed(0)}" fill="${b.ink}" text-anchor="middle">${name}</text>`;
    if (tag) body += `<text x="${W / 2}" y="${y0 + bh * 0.86}" font-family="${SANS}" font-weight="700" font-size="${fit(b.tag, bw * 0.8, 28, 0.6).toFixed(0)}" letter-spacing="3" fill="${b.accent}" text-anchor="middle">${tag}</text>`;
    body += `</g>`;
  }
  body += grime(W, H, `st${b.id}`, 0.8);
  return svg(W, H, body, 0.7);
}

/** A unit nobody has taken: the band's primer, the ghost of the last sign and its bolt holes. */
export function storeVacantFasciaSvg(): string {
  const [W, H] = STORE_FASCIA_PX;
  let body = `<rect width="${W}" height="${H}" fill="#bdb8ad"/>`;
  body += `<rect x="${W * 0.22}" y="${H * 0.18}" width="${W * 0.56}" height="${H * 0.64}" fill="#cfcabf"/>`;
  for (const [x, y] of [[0.23, 0.2], [0.77, 0.2], [0.23, 0.8], [0.77, 0.8], [0.5, 0.2], [0.5, 0.8]]) body += `<circle cx="${x * W}" cy="${y * H}" r="5" fill="#3a3632"/>`;
  body += `<path d="M${W * 0.62} 0 L${W * 0.62} ${H * 0.18}" stroke="#4a443c" stroke-width="10" stroke-opacity="0.5"/>`; // the conduit's ghost
  body += grime(W, H, "stvacant", 1);
  return svg(W, H, body, 0.5);
}

/** The posters stuck on shop glass (window promos): 400 x 560. */
export const PROMO_STORE_PX: [number, number] = [400, 560];
export const STORE_PROMOS: Record<string, () => string> = {
  temperados: () => poster("#ffffff", "#c4161c", ["TEMPERADOS", "EN"], "₡2.000", "#111111"),
  credito: () => poster("#ffe14d", "#111111", ["TU CRÉDITO", "AQUÍ"], "¡SIN FIADOR!", "#1a3a8a"),
  coleccion: () => poster("#1a1a1a", "#f4e3c1", ["NUEVA", "COLECCIÓN"], "2026", "#c9a24b"),
  liquidacion: () => poster("#c4161c", "#ffffff", ["LIQUIDACIÓN", "HASTA"], "50%", "#ffe14d"),
  dosporuno: () => poster("#ffe14d", "#c4161c", ["PROMO", "LLEVE"], "2x1", "#111111"),
  examen: () => poster("#ffffff", "#1550a8", ["EXAMEN DE", "LA VISTA"], "GRATIS", "#e0472b"),
  pantallas: () => poster("#0b2a5a", "#ffffff", ["CAMBIO DE", "PANTALLA"], "EN 1 HORA", "#ffcc00"),
};

function poster(bg: string, ink: string, lines: string[], big: string, bigInk: string): string {
  const [W, H] = PROMO_STORE_PX;
  let body = `<rect width="${W}" height="${H}" fill="${bg}"/><rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="${ink}" stroke-width="5"/>`;
  lines.forEach((l, k) => (body += `<text x="${W / 2}" y="${120 + k * 72}" font-family="${SANS}" font-weight="900" font-size="${fit(l, W * 0.86, 64, 0.66).toFixed(0)}" fill="${ink}" text-anchor="middle">${esc(l)}</text>`));
  body += `<text x="${W / 2}" y="${H * 0.72}" font-family="${SANS}" font-weight="900" font-size="${fit(big, W * 0.9, 150, 0.62).toFixed(0)}" fill="${bigInk}" text-anchor="middle">${esc(big)}</text>`;
  body += `<text x="${W / 2}" y="${H - 50}" font-family="${SANS}" font-weight="700" font-size="22" fill="${ink}" text-anchor="middle">APLICAN RESTRICCIONES</text>`;
  // sun-faded, tape at the corners, a curl of grime
  body += `<rect width="${W}" height="${H}" fill="#f4ecd8" fill-opacity="0.18"/>`;
  for (const [x, y, a] of [[0, 0, -40], [W, 0, 40], [0, H, 40], [W, H, -40]]) body += `<rect x="${x - 40}" y="${y - 12}" width="80" height="24" fill="#e8e0c8" fill-opacity="0.7" transform="rotate(${a} ${x} ${y})"/>`;
  body += grime(W, H, `promo${big}`, 0.7);
  return svg(W, H, body, 0.6);
}

/** The eye chart on an optician's back wall: 300 x 450. */
export const CHART_PX: [number, number] = [300, 450];
export function eyeChartSvg(): string {
  const [W, H] = CHART_PX;
  const rows = ["E", "F P", "T O Z", "L P E D", "P E C F D", "E D F C Z P", "F E L O P Z D"];
  let body = `<rect width="${W}" height="${H}" fill="#eeeae0"/>`;
  rows.forEach((r, k) => {
    const s = 86 * Math.pow(0.68, k);
    body += `<text x="${W / 2}" y="${40 + 60 * k + s * 0.8}" font-family="${SANS}" font-weight="700" font-size="${s.toFixed(1)}" letter-spacing="${(s * 0.25).toFixed(1)}" fill="#111111" text-anchor="middle">${r}</text>`;
  });
  body += `<rect x="20" y="${H - 22}" width="${W - 40}" height="4" fill="#c4161c"/>`;
  body += grime(W, H, "eyechart", 0.6);
  return svg(W, H, body, 0.8);
}

/** "SE ALQUILA" for the vacant units: 420 x 300, black on fluorescent orange. */
export const RENT_PX: [number, number] = [420, 300];
export function rentSvg(): string {
  const [W, H] = RENT_PX;
  let body = `<rect width="${W}" height="${H}" fill="#ff8a1f"/><rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#111" stroke-width="4"/>`;
  body += `<text x="${W / 2}" y="120" font-family="${SANS}" font-weight="900" font-size="88" fill="#111" text-anchor="middle">SE</text>`;
  body += `<text x="${W / 2}" y="205" font-family="${SANS}" font-weight="900" font-size="82" fill="#111" text-anchor="middle">ALQUILA</text>`;
  body += `<text x="${W / 2}" y="262" font-family="${SANS}" font-weight="700" font-size="26" fill="#111" text-anchor="middle">ADMINISTRACIÓN · 2ª PLANTA</text>`;
  body += `<rect width="${W}" height="${H}" fill="#f4ecd8" fill-opacity="0.25"/>`;
  body += grime(W, H, "rent", 0.8);
  return svg(W, H, body, 0.6);
}

/** The entrance kiosk's sign (pieces.mts, kiosk_multitienda): 900 x 220, a script name over "multitienda". */
export const MULTI_PX: [number, number] = [900, 220];
export function multitiendaSvg(): string {
  const [W, H] = MULTI_PX;
  let body = `<rect width="${W}" height="${H}" fill="#f6dbe6"/><rect x="8" y="8" width="${W - 16}" height="${H - 16}" fill="none" stroke="#b0185c" stroke-width="5"/>`;
  body += `<text x="${W / 2}" y="${H * 0.6}" font-family="${SCRIPT}" font-weight="700" font-size="120" fill="#b0185c" text-anchor="middle">Mimí</text>`;
  body += `<text x="${W / 2}" y="${H * 0.88}" font-family="${SANS}" font-weight="700" font-size="40" letter-spacing="10" fill="#6a1038" text-anchor="middle">MULTITIENDA</text>`;
  body += grime(W, H, "multitienda", 0.8);
  return svg(W, H, body, 0.7);
}
