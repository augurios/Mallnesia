// The printed art of the atriums' floor 1 dressing (the pieces in ./atrium-floor.mts): SVG documents, rendered to JPEG
// at build time (scripts/build-props.mts, `images`). From the photos stairs_southern-tower-and-elevators-from-ground (a
// tall LED screen and a backlit phone poster beside the play area), atrium_third-floor-looking-down (a promo stand by a
// bridge column: a feather flag, a deflated mascot) and hall_atrium-side-below-second-floor (the animal ride-ons).
// Every name and line here is invented (CLAUDE.md, content guidelines): no real brands, in Costa Rican Spanish
// (colones). Keep the canvases small: each picture is a texture in its piece's file.

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const ROUND = "Arial Rounded MT Bold, Helvetica Neue, Arial, sans-serif";
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// ---- the LED totem's base panel --------------------------------------------------------------------------------

/** The printed panel under the LED totem's screen: whoever wants to advertise on the screens asks the office. */
export const LED_PANEL_PX: [number, number] = [560, 140];
export const ledPanelSvg = () => {
  const [W, H] = LED_PANEL_PX;
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#111114"/>
    <rect x="18" y="18" width="${W - 36}" height="${H - 36}" fill="none" stroke="#3a3a42" stroke-width="2"/>
    <text x="${W / 2}" y="66" font-family="${SANS}" font-size="38" font-weight="800" fill="#e6e6ea" text-anchor="middle" letter-spacing="6">PAUTE AQUÍ</text>
    <text x="${W / 2}" y="102" font-family="${SANS}" font-size="19" font-weight="500" fill="#9a9aa6" text-anchor="middle" letter-spacing="2">Pantallas digitales · Consulte en Administración</text>`);
};

// ---- the backlit poster totem ----------------------------------------------------------------------------------

export const POSTER_PX: [number, number] = [400, 880];

/** Face A: a phone ad, as on the totem beside the play area (the phone on a night-blue sky). */
export const posterPhoneSvg = () => {
  const [W, H] = POSTER_PX;
  return svg(W, H, `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1630"/><stop offset="0.6" stop-color="#27346b"/><stop offset="1" stop-color="#6a4c86"/></linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fc3ff"/><stop offset="0.5" stop-color="#3f5fd0"/><stop offset="1" stop-color="#20123f"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${Array.from({ length: 40 }, (_, k) => `<circle cx="${(k * 97) % W}" cy="${(k * 53) % 420}" r="${k % 5 ? 1.2 : 2}" fill="#dfe6ff" opacity="0.7"/>`).join("")}
    <text x="${W / 2}" y="96" font-family="${SANS}" font-size="58" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="10">KURO</text>
    <text x="${W / 2}" y="140" font-family="${SANS}" font-size="30" font-weight="300" fill="#c9d4ff" text-anchor="middle" letter-spacing="14">S9 NOCTURNA</text>
    <g transform="translate(${W / 2 - 92} 190) rotate(-8 92 230)">
      <rect width="184" height="380" rx="30" fill="#0b0b10"/><rect x="9" y="9" width="166" height="362" rx="23" fill="url(#glass)"/>
      <circle cx="140" cy="38" r="13" fill="#0b0b10"/><circle cx="140" cy="38" r="6" fill="#26304e"/>
    </g>
    <text x="${W / 2}" y="680" font-family="${SANS}" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">La noche, en tu mano</text>
    <text x="${W / 2}" y="736" font-family="${SANS}" font-size="24" font-weight="400" fill="#c9d4ff" text-anchor="middle">Desde ₡189 900</text>
    <rect x="70" y="770" width="${W - 140}" height="52" rx="26" fill="#f4c430"/>
    <text x="${W / 2}" y="804" font-family="${SANS}" font-size="22" font-weight="800" fill="#1b1b22" text-anchor="middle">Preguntá en Tiquitec</text>`);
};

/** Face B: the mall's own poster for the play area's holiday hours. */
export const posterPlaySvg = () => {
  const [W, H] = POSTER_PX;
  const blocks = ["#d8322c", "#2a62c4", "#e9b81f", "#3c9a3a", "#7c3cb0"];
  const stack = Array.from({ length: 12 }, (_, k) => {
    const col = k % 4;
    const row = Math.floor(k / 4);
    return `<rect x="${86 + col * 58}" y="${560 - row * 44}" width="54" height="40" rx="7" fill="${blocks[(k * 3) % 5]}"/><circle cx="${100 + col * 58}" cy="${556 - row * 44}" r="8" fill="${blocks[(k * 3) % 5]}"/><circle cx="${126 + col * 58}" cy="${556 - row * 44}" r="8" fill="${blocks[(k * 3) % 5]}"/>`;
  }).join("");
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#fff6df"/>
    <rect x="0" y="0" width="${W}" height="250" fill="#2a62c4"/>
    <text x="${W / 2}" y="92" font-family="${ROUND}" font-size="44" font-weight="900" fill="#ffffff" text-anchor="middle">¡Vacaciones</text>
    <text x="${W / 2}" y="146" font-family="${ROUND}" font-size="44" font-weight="900" fill="#ffffff" text-anchor="middle">de medio año!</text>
    <text x="${W / 2}" y="206" font-family="${SANS}" font-size="24" font-weight="600" fill="#ffe27a" text-anchor="middle">Zona de juegos en el atrio</text>
    ${stack}
    <text x="${W / 2}" y="660" font-family="${ROUND}" font-size="40" font-weight="900" fill="#d8322c" text-anchor="middle">BRINCOLANDIA</text>
    <text x="${W / 2}" y="712" font-family="${SANS}" font-size="24" font-weight="600" fill="#2b2b33" text-anchor="middle">Sábados y domingos</text>
    <text x="${W / 2}" y="746" font-family="${SANS}" font-size="24" font-weight="400" fill="#2b2b33" text-anchor="middle">10 a.m. a 6 p.m.</text>
    <text x="${W / 2}" y="812" font-family="${SANS}" font-size="20" font-weight="400" fill="#6a6a74" text-anchor="middle">Niños de 2 a 10 años · ₡2 500 la hora</text>`);
};

// ---- the promo stand's feather flag ----------------------------------------------------------------------------

/** The feather flag: a juice brand's name down its length, an orange with a face, the line. The picture's x runs up
 *  the flag (from its foot), y across it from the pole. */
export const FLAG_PX: [number, number] = [900, 260];
export const flagSvg = () => {
  const [W, H] = FLAG_PX;
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#f5efe2"/>
    <path d="M0 0 H${W} V${H * 0.28} C${W * 0.7} ${H * 0.18} ${W * 0.35} ${H * 0.34} 0 ${H * 0.22} Z" fill="#e2671c"/>
    <path d="M0 ${H} H${W} V${H * 0.86} C${W * 0.6} ${H * 0.95} ${W * 0.3} ${H * 0.8} 0 ${H * 0.9} Z" fill="#3c9a3a"/>
    <g transform="translate(${W * 0.82} ${H * 0.55})">
      <circle r="62" fill="#f08a24"/><circle r="62" fill="none" stroke="#c75f22" stroke-width="5"/>
      <path d="M-6 -60 C-20 -86 6 -96 20 -78 C8 -78 0 -70 -6 -60 Z" fill="#3c9a3a"/>
      <circle cx="-20" cy="-8" r="7" fill="#2b1a10"/><circle cx="20" cy="-8" r="7" fill="#2b1a10"/>
      <path d="M-26 16 Q0 40 26 16" fill="none" stroke="#2b1a10" stroke-width="6" stroke-linecap="round"/>
    </g>
    <text x="${W * 0.38}" y="${H * 0.62}" font-family="${ROUND}" font-size="96" font-weight="900" fill="#e2671c" text-anchor="middle" letter-spacing="4">NARANJÍN</text>
    <text x="${W * 0.38}" y="${H * 0.8}" font-family="${SANS}" font-size="30" font-weight="700" fill="#2b2b33" text-anchor="middle">¡Probalo gratis hoy!</text>`);
};

// ---- the ride-ons' coin box sticker ----------------------------------------------------------------------------

/** The sticker on a ride-on's coin box: the price, the time, the weight limit. */
export const RIDE_STICKER_PX: [number, number] = [240, 150];
export const rideStickerSvg = () => {
  const [W, H] = RIDE_STICKER_PX;
  return svg(W, H, `<rect width="${W}" height="${H}" rx="14" fill="#f2d23a"/>
    <text x="${W / 2}" y="50" font-family="${ROUND}" font-size="40" font-weight="900" fill="#1d1d22" text-anchor="middle">₡500</text>
    <text x="${W / 2}" y="84" font-family="${SANS}" font-size="22" font-weight="700" fill="#1d1d22" text-anchor="middle">5 minutos</text>
    <text x="${W / 2}" y="116" font-family="${SANS}" font-size="15" font-weight="500" fill="#3a3a40" text-anchor="middle">Niños hasta 35 kg</text>
    <text x="${W / 2}" y="136" font-family="${SANS}" font-size="15" font-weight="500" fill="#3a3a40" text-anchor="middle">Pida la llave al encargado</text>`);
};

// ---- the small kiosks' headers ---------------------------------------------------------------------------------

// The row of small glass kiosks along Atrium A's north edge (kiosk_mini_* in ./pieces.mts), from hall_kiosks-first-floor:
// each has a printed board over its counters with its name and its trade. Names invented.
export type MiniTrade = "celulares" | "lentes" | "peluches" | "joyeria";
export const MINI_HEADER_PX: [number, number] = [900, 150];
const MINI: Record<MiniTrade, { name: string; line: string; bg: string; ink: string; accent: string; font: string }> = {
  celulares: { name: "CeluXpress", line: "Fundas · Cargadores · Audífonos", bg: "#121a2e", ink: "#ffffff", accent: "#3fd0ff", font: SANS },
  lentes: { name: "Visión Sol", line: "Lentes de sol · Estuches · Cordones", bg: "#f2efe8", ink: "#1c1c1c", accent: "#e08a1e", font: SANS },
  peluches: { name: "Peluchilandia", line: "Peluches · Llaveros · Regalos", bg: "#f7c6dc", ink: "#6b1f4a", accent: "#ffffff", font: ROUND },
  joyeria: { name: "Bisutería Perla", line: "Aretes · Pulseras · Relojes", bg: "#1b1b1f", ink: "#e9d6a4", accent: "#b8963f", font: "Georgia, Times New Roman, serif" },
};
export const miniHeaderSvg = (trade: MiniTrade) => {
  const [W, H] = MINI_HEADER_PX;
  const m = MINI[trade];
  return svg(W, H, `<rect width="${W}" height="${H}" fill="${m.bg}"/>
    <rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="${m.accent}" stroke-width="3" opacity="0.8"/>
    <circle cx="86" cy="${H / 2}" r="40" fill="${m.accent}"/><circle cx="86" cy="${H / 2}" r="26" fill="${m.bg}"/>
    <text x="150" y="82" font-family="${m.font}" font-size="64" font-weight="800" fill="${m.ink}">${m.name}</text>
    <text x="152" y="122" font-family="${SANS}" font-size="27" font-weight="500" fill="${m.ink}" opacity="0.8" letter-spacing="1">${m.line}</text>`);
};
