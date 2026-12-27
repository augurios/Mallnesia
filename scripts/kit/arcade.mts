// The printed art of floor 3's candy and toy coin machines (claw_*, claw_double, capsule_tower, gumball_stand,
// coin_changer and rules_banner in ./pieces.mts): SVG documents, rendered to JPEG at build time (scripts/build-props.mts,
// `images`). From the photo stairs_southern-to-foodcourt: pink claw cabinets printed with stars and a cartoon face, a
// rainbow-headed one, white double mini claws, a red coin changer with a ring of bulbs and the orange "para jugar
// tenemos reglas" banner. Every name and line here is invented (CLAUDE.md, content guidelines), in Costa Rican Spanish
// (voseo, colones). Keep the canvases small: each picture is a texture in its piece's file.

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const ROUND = "Arial Rounded MT Bold, Helvetica Neue, Arial, sans-serif";

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** A five-pointed star centred at (x, y), outer radius r. */
const star = (x: number, y: number, r: number, fill: string, turn = 0) => {
  const pts = Array.from({ length: 10 }, (_, k) => {
    const a = -Math.PI / 2 + turn + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    return `${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`;
  });
  return `<polygon points="${pts.join(" ")}" fill="${fill}"/>`;
};
/** A seeded scatter of stars and dots over a w x h field (the claw cabinets' printed sides). */
function sprinkle(w: number, h: number, seed: number, colors: string[], n: number) {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let out = "";
  for (let k = 0; k < n; k++) {
    const c = colors[Math.floor(r() * colors.length)];
    out += r() < 0.55 ? star(r() * w, r() * h, 8 + r() * 22, c, r()) : `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(3 + r() * 7).toFixed(1)}" fill="${c}"/>`;
  }
  return out;
}

/** A round cartoon bear's face (generic: not any character), centred at (x, y), radius r. */
const bear = (x: number, y: number, r: number, fur: string, inner: string) => `
  <circle cx="${x - r * 0.78}" cy="${y - r * 0.72}" r="${r * 0.36}" fill="${fur}"/><circle cx="${x + r * 0.78}" cy="${y - r * 0.72}" r="${r * 0.36}" fill="${fur}"/>
  <circle cx="${x - r * 0.78}" cy="${y - r * 0.72}" r="${r * 0.18}" fill="${inner}"/><circle cx="${x + r * 0.78}" cy="${y - r * 0.72}" r="${r * 0.18}" fill="${inner}"/>
  <circle cx="${x}" cy="${y}" r="${r}" fill="${fur}"/>
  <ellipse cx="${x}" cy="${y + r * 0.35}" rx="${r * 0.42}" ry="${r * 0.3}" fill="${inner}"/>
  <circle cx="${x - r * 0.36}" cy="${y - r * 0.12}" r="${r * 0.11}" fill="#1a1418"/><circle cx="${x + r * 0.36}" cy="${y - r * 0.12}" r="${r * 0.11}" fill="#1a1418"/>
  <ellipse cx="${x}" cy="${y + r * 0.22}" rx="${r * 0.13}" ry="${r * 0.09}" fill="#1a1418"/>
  <path d="M${x - r * 0.14} ${y + r * 0.42} Q${x} ${y + r * 0.56} ${x + r * 0.14} ${y + r * 0.42}" stroke="#1a1418" stroke-width="${r * 0.05}" fill="none" stroke-linecap="round"/>
  <circle cx="${x - r * 0.62}" cy="${y + r * 0.22}" r="${r * 0.12}" fill="#ff8fb0" fill-opacity="0.7"/><circle cx="${x + r * 0.62}" cy="${y + r * 0.22}" r="${r * 0.12}" fill="#ff8fb0" fill-opacity="0.7"/>`;

/** The operator's small print every machine carries. */
const operator = (x: number, y: number, size: number, fill: string, anchor = "middle") =>
  `<text x="${x}" y="${y}" font-family="${SANS}" font-size="${size}" font-weight="600" fill="${fill}" text-anchor="${anchor}">Máquinas Trompo · servicio técnico en Administración</text>`;

// ---- the claw machines ---------------------------------------------------------------------------------------------

export type ClawStyle = "peluchin" | "feliz" | "super";

export const CLAW_STYLES: Record<ClawStyle, { name: string; cabinet: string; trim: string; field: string; ink: string; stars: string[]; header: [string, string]; slogan: string }> = {
  // the pink cabinets of the photo, a bear face on the header
  peluchin: { name: "PELUCHÍN", cabinet: "arcade_pink", trim: "arcade_white", field: "#e8589e", ink: "#ffffff", stars: ["#ffd1e6", "#ffffff", "#ffe36a", "#b8338a"], header: ["#ff7cbc", "#c42e86"], slogan: "¡Atrapá tu peluche!" },
  // the rainbow-headed one (the photo's middle machine)
  feliz: { name: "GARRA FELIZ", cabinet: "arcade_white", trim: "arcade_purple", field: "#f4f1ec", ink: "#5a2a85", stars: ["#ff5a5a", "#ffb02e", "#ffe14a", "#4cc86a", "#3a9bef", "#a35ae0"], header: ["#ff5a5a", "#3a9bef"], slogan: "¡Un premio te espera!" },
  super: { name: "SÚPER GARRA", cabinet: "arcade_purple", trim: "arcade_white", field: "#6a2fa0", ink: "#ffe14a", stars: ["#c79bff", "#ffffff", "#ffe14a", "#3ad1ef"], header: ["#8d4ce0", "#3a1a6a"], slogan: "¡Probá tu suerte!" },
};

/** The header's lightbox, 0.78 x 0.22 m. */
export function clawMarqueeSvg(style: ClawStyle): string {
  const s = CLAW_STYLES[style];
  const [W, H] = [512, 144];
  const rainbow = ["#ff5a5a", "#ffb02e", "#ffe14a", "#4cc86a", "#3a9bef", "#a35ae0"];
  const back =
    style === "feliz"
      ? rainbow.map((c, k) => `<rect x="0" y="${(k * H) / 6}" width="${W}" height="${H / 6 + 1}" fill="${c}"/>`).join("")
      : `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.header[0]}"/><stop offset="1" stop-color="${s.header[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>${sprinkle(W, H, 31 + style.length, s.stars, 26)}`;
  const plate = style === "feliz" ? `<rect x="96" y="34" width="320" height="76" rx="38" fill="#ffffff"/>` : "";
  const ink = style === "feliz" ? "#3a2a8a" : s.ink;
  const face = style === "peluchin" ? bear(62, 76, 36, "#f6e2c8", "#fff4e6") + bear(450, 76, 36, "#f6e2c8", "#fff4e6") : "";
  return svg(W, H, `${back}${plate}${face}
    <text x="${W / 2}" y="${style === "feliz" ? 88 : 90}" font-family="${ROUND}" font-size="${style === "feliz" ? 46 : 54}" font-weight="900" fill="${ink}" text-anchor="middle" stroke="${style === "feliz" ? "none" : "#3a0a2a"}" stroke-width="2" letter-spacing="1">${s.name}</text>`);
}

/** The cabinet's lower front, 0.74 x 0.56 m: the price, the slogan, a burst. */
export function clawFrontSvg(style: ClawStyle): string {
  const s = CLAW_STYLES[style];
  const [W, H] = [400, 300];
  return svg(W, H, `<rect width="${W}" height="${H}" fill="${s.field}"/>${sprinkle(W, H, 7 + style.length * 3, s.stars, 34)}
    <polygon points="${Array.from({ length: 24 }, (_, k) => { const a = (k * Math.PI) / 12; const r = k % 2 ? 62 : 84; return `${(300 + Math.cos(a) * r).toFixed(1)},${(84 + Math.sin(a) * r).toFixed(1)}`; }).join(" ")}" fill="#ffe14a" stroke="#d9462a" stroke-width="4"/>
    <text x="300" y="80" font-family="${ROUND}" font-size="34" font-weight="900" fill="#d9462a" text-anchor="middle">¡GANÁ!</text>
    <text x="300" y="108" font-family="${SANS}" font-size="15" font-weight="800" fill="#d9462a" text-anchor="middle">PREMIOS</text>
    <rect x="22" y="150" width="236" height="104" rx="16" fill="#ffffff" fill-opacity="0.92"/>
    <text x="140" y="190" font-family="${SANS}" font-size="30" font-weight="900" fill="#2a1a3a" text-anchor="middle">₡500 · 1 JUEGO</text>
    <text x="140" y="232" font-family="${SANS}" font-size="27" font-weight="800" fill="#c42e2e" text-anchor="middle">₡1000 · 3 JUEGOS</text>
    <text x="20" y="62" font-family="${ROUND}" font-size="25" font-weight="900" fill="${s.ink}" stroke="#2a0a2a" stroke-width="1" textLength="190" lengthAdjust="spacingAndGlyphs">${s.slogan}</text>
    ${operator(W / 2, 288, 12, s.ink)}`);
}

/** The cabinet's printed sides, 0.8 x 0.86 m (both sides, mirrored by the uv). */
export function clawSideSvg(style: ClawStyle): string {
  const s = CLAW_STYLES[style];
  const [W, H] = [384, 400];
  return svg(W, H, `<rect width="${W}" height="${H}" fill="${s.field}"/>${sprinkle(W, H, 19 + style.length * 5, s.stars, 46)}
    ${style === "peluchin" ? bear(192, 210, 92, "#f6e2c8", "#fff4e6") : style === "feliz" ? bear(192, 210, 92, "#ffb02e", "#ffe9b8") : bear(192, 210, 92, "#c79bff", "#efe2ff")}
    <text x="${W / 2}" y="365" font-family="${ROUND}" font-size="44" font-weight="900" fill="${s.ink}" text-anchor="middle" stroke="#2a0a2a" stroke-width="1.5">${s.name}</text>`);
}

/** The instruction card on the control deck, 0.3 x 0.12 m. */
export const clawDeckSvg = () =>
  svg(300, 120, `<rect width="300" height="120" fill="#ffffff"/>
    <text x="150" y="30" font-family="${SANS}" font-size="20" font-weight="900" fill="#1a1a2a" text-anchor="middle">CÓMO JUGAR</text>
    <text x="14" y="58" font-family="${SANS}" font-size="15" font-weight="600" fill="#1a1a2a">1. Insertá tu moneda</text>
    <text x="14" y="80" font-family="${SANS}" font-size="15" font-weight="600" fill="#1a1a2a">2. Mové la garra con la palanca</text>
    <text x="14" y="102" font-family="${SANS}" font-size="15" font-weight="600" fill="#1a1a2a">3. Presioná el botón y ¡a ganar!</text>`);

// ---- the double mini claw (candy) ------------------------------------------------------------------------------------

/** Its header, 1.0 x 0.2 m. */
export const doubleMarqueeSvg = () =>
  svg(512, 104, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3ad1ef"/><stop offset="1" stop-color="#1d7ac9"/></linearGradient></defs>
    <rect width="512" height="104" fill="url(#g)"/>${sprinkle(512, 104, 57, ["#ffffff", "#ffe14a", "#ff7cbc"], 22)}
    <rect x="126" y="18" width="260" height="68" rx="34" fill="#ffffff"/>
    <text x="256" y="66" font-family="${ROUND}" font-size="40" font-weight="900" fill="#e8589e" text-anchor="middle">DULCE GARRA</text>`);

/** The lower front of one of its two players, 0.42 x 0.5 m. */
export const doubleFrontSvg = (k: number) =>
  svg(256, 300, `<rect width="256" height="300" fill="#f4f1ec"/>${sprinkle(256, 300, 71 + k, ["#ff5a5a", "#ffb02e", "#4cc86a", "#3a9bef", "#ff7cbc"], 30)}
    <rect x="28" y="40" width="200" height="86" rx="14" fill="#ffffff" stroke="#1d7ac9" stroke-width="4"/>
    <text x="128" y="80" font-family="${SANS}" font-size="30" font-weight="900" fill="#1d7ac9" text-anchor="middle">₡200</text>
    <text x="128" y="112" font-family="${SANS}" font-size="20" font-weight="800" fill="#e8589e" text-anchor="middle">DULCES</text>
    <text x="128" y="186" font-family="${ROUND}" font-size="24" font-weight="900" fill="#e8589e" text-anchor="middle">¡Atrapá</text>
    <text x="128" y="214" font-family="${ROUND}" font-size="24" font-weight="900" fill="#e8589e" text-anchor="middle">tu confite!</text>
    ${operator(128, 288, 8, "#5a5a6a")}`);

// ---- the capsule toys --------------------------------------------------------------------------------------------------

const TOYS: { title: string; color: string; ink: string }[] = [
  { title: "ANIMALITOS", color: "#4cc86a", ink: "#ffffff" },
  { title: "ANILLOS", color: "#ff7cbc", ink: "#ffffff" },
  { title: "PELOTAS LOCAS", color: "#3a9bef", ink: "#ffffff" },
  { title: "STICKERS", color: "#ffb02e", ink: "#3a1a0a" },
];

/** The card in each unit's window, 0.3 x 0.12 m: the series' name and drawings of the toys. */
export function capsuleCardSvg(k: number): string {
  const t = TOYS[k % TOYS.length];
  const toys = [0, 1, 2, 3].map((i) => {
    const x = 40 + i * 74;
    return k % 4 === 0
      ? `<ellipse cx="${x}" cy="88" rx="22" ry="16" fill="${["#ffe14a", "#ff5a5a", "#a35ae0", "#ffffff"][i]}"/><circle cx="${x + 16}" cy="74" r="10" fill="${["#ffe14a", "#ff5a5a", "#a35ae0", "#ffffff"][i]}"/><circle cx="${x + 19}" cy="72" r="2.5" fill="#1a1a1a"/>`
      : k % 4 === 1
        ? `<circle cx="${x}" cy="88" r="17" fill="none" stroke="#d9b13a" stroke-width="6"/><circle cx="${x}" cy="70" r="9" fill="${["#ff5a5a", "#3a9bef", "#4cc86a", "#ffffff"][i]}"/>`
        : k % 4 === 2
          ? `<circle cx="${x}" cy="84" r="20" fill="${["#ff5a5a", "#ffe14a", "#a35ae0", "#4cc86a"][i]}"/><path d="M${x - 20} 84 Q${x} 70 ${x + 20} 84" stroke="#ffffff" stroke-width="4" fill="none"/>`
          : star(x, 84, 22, ["#ff5a5a", "#3a9bef", "#a35ae0", "#ffffff"][i], i);
  });
  return svg(320, 128, `<rect width="320" height="128" fill="${t.color}"/>
    <text x="160" y="36" font-family="${ROUND}" font-size="28" font-weight="900" fill="${t.ink}" text-anchor="middle">${t.title}</text>
    ${toys.join("")}
    <rect x="236" y="104" width="78" height="20" rx="6" fill="#ffffff"/><text x="275" y="119" font-family="${SANS}" font-size="15" font-weight="900" fill="#c42e2e" text-anchor="middle">₡500</text>`);
}

/** The tower's header, 0.84 x 0.16 m. */
export const capsuleHeaderSvg = () =>
  svg(512, 98, `<rect width="512" height="98" fill="#ffe14a"/>${sprinkle(512, 98, 91, ["#ff5a5a", "#3a9bef", "#4cc86a", "#ff7cbc"], 20)}
    <text x="256" y="62" font-family="${ROUND}" font-size="44" font-weight="900" fill="#c42e2e" text-anchor="middle" stroke="#ffffff" stroke-width="2">JUGUETES SORPRESA</text>
    <text x="256" y="88" font-family="${SANS}" font-size="16" font-weight="800" fill="#3a1a0a" text-anchor="middle">SOLO MONEDAS DE ₡100 · GIRÁ LA PERILLA</text>`);

// ---- the gumball stand -------------------------------------------------------------------------------------------------

/** The price sticker on each globe machine's body, 0.07 x 0.05 m. */
export const gumballStickerSvg = () =>
  svg(140, 100, `<rect width="140" height="100" rx="12" fill="#ffffff"/><text x="70" y="46" font-family="${SANS}" font-size="34" font-weight="900" fill="#c42e2e" text-anchor="middle">₡100</text><text x="70" y="80" font-family="${SANS}" font-size="20" font-weight="800" fill="#1a1a2a" text-anchor="middle">DULCES</text>`);

// ---- the coin changer --------------------------------------------------------------------------------------------------

/** Its upper panel, 0.42 x 0.36 m, under the ring of bulbs. */
export const changerPanelSvg = () =>
  svg(300, 256, `<rect width="300" height="256" fill="#d22630"/>
    <rect x="40" y="26" width="220" height="90" rx="45" fill="#ffffff"/>
    <text x="150" y="88" font-family="${ROUND}" font-size="50" font-weight="900" fill="#d22630" text-anchor="middle">CAMBIO</text>
    <text x="150" y="160" font-family="${SANS}" font-size="20" font-weight="800" fill="#ffffff" text-anchor="middle">BILLETES DE ₡1000 Y ₡2000</text>
    <text x="150" y="190" font-family="${SANS}" font-size="20" font-weight="800" fill="#ffffff" text-anchor="middle">MONEDAS DE ₡100 Y ₡500</text>
    <text x="150" y="232" font-family="${SANS}" font-size="15" font-weight="600" fill="#ffd9dc" text-anchor="middle">No devuelve billetes · No da vuelto</text>`);

// ---- the rules banner --------------------------------------------------------------------------------------------------

/** The roll-up banner at the row's end, 0.8 x 2.0 m (the photo's, reworded). */
export const rulesBannerSvg = () => {
  const [W, H] = [320, 800];
  const rules = [["Dejar a niños y niñas", "sin un adulto responsable"], ["Ingresar con comida", "o bebidas"], ["Correr, empujar o", "golpear las máquinas"]];
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#e8462a"/>
    <circle cx="160" cy="150" r="136" fill="#ffc21a"/>
    <text x="160" y="80" font-family="${ROUND}" font-size="30" font-weight="900" fill="#ffffff" text-anchor="middle">PARA</text>
    <text x="160" y="140" font-family="${ROUND}" font-size="64" font-weight="900" fill="#ffffff" text-anchor="middle" stroke="#c2361a" stroke-width="2">JUGAR</text>
    <text x="160" y="178" font-family="${ROUND}" font-size="28" font-weight="900" fill="#ffffff" text-anchor="middle">TENEMOS</text>
    <text x="160" y="240" font-family="${ROUND}" font-size="62" font-weight="900" fill="#ffffff" text-anchor="middle" stroke="#c2361a" stroke-width="2">REGLAS</text>
    <text x="160" y="330" font-family="${SANS}" font-size="22" font-weight="900" fill="#ffffff" text-anchor="middle">ÁREA EXCLUSIVA</text>
    <text x="160" y="358" font-family="${SANS}" font-size="22" font-weight="900" fill="#ffffff" text-anchor="middle">PARA NIÑOS Y NIÑAS</text>
    <text x="160" y="384" font-family="${SANS}" font-size="14" font-weight="600" fill="#ffe2d6" text-anchor="middle">Menores de 10 años · altura máx. 1,40 m</text>
    <text x="160" y="436" font-family="${SANS}" font-size="20" font-weight="900" fill="#ffe14a" text-anchor="middle">EN ESTA ÁREA NO SE PERMITE:</text>
    ${rules.map(([l1, l2], k) => `<text x="26" y="${474 + k * 60}" font-family="${SANS}" font-size="17" font-weight="700" fill="#ffffff">${k + 1}. ${l1}</text><text x="46" y="${474 + k * 60 + 24}" font-family="${SANS}" font-size="17" font-weight="700" fill="#ffffff">${l2}</text>`).join("")}
    <text x="160" y="680" font-family="${SANS}" font-size="30" font-weight="900" fill="#ffe14a" text-anchor="middle">MÁX. 12 PERSONAS</text>
    <text x="160" y="724" font-family="${SANS}" font-size="20" font-weight="900" fill="#ffffff" text-anchor="middle">¿ESTÁS DE ACUERDO?</text>
    <text x="160" y="752" font-family="${SANS}" font-size="13" font-weight="500" fill="#ffe2d6" text-anchor="middle">Si un niño o una niña se pierde,</text>
    <text x="160" y="770" font-family="${SANS}" font-size="13" font-weight="500" fill="#ffe2d6" text-anchor="middle">avise de inmediato al personal de seguridad.</text>`);
};
