// The movie posters in the cinema concourse's frames (cinema_posters_* in ./pieces.mts): SVG documents, rendered to
// PNG at build time (scripts/build-props.mts, `images`). Every film, studio and line here is invented (CLAUDE.md,
// content guidelines: no real names); the titles are in Spanish, as a Costa Rican cinema shows them. One-sheet
// proportions (27 x 40 in), drawn on a 690 x 1020 canvas.

const W = 690;
const H = 1020;
const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const SERIF = "Georgia, Times New Roman, serif";

/** The billing block and the release line every poster carries at its foot: small, condensed, grey. */
function billing(color: string, release: string): string {
  const lines = [
    "ESTUDIOS CORDILLERA PRESENTA  UNA PRODUCCIÓN DE CASA PACÍFICO",
    "MÚSICA ORIGINAL  DIRECCIÓN DE FOTOGRAFÍA  MONTAJE  DISEÑO DE PRODUCCIÓN",
    "PRODUCCIÓN EJECUTIVA  GUION  DIRECCIÓN",
  ];
  const text = lines
    .map((l, k) => `<text x="${W / 2}" y="${928 + k * 17}" font-family="${SANS}" font-size="13" font-weight="500" fill="${color}" text-anchor="middle" letter-spacing="0.5" textLength="600" lengthAdjust="spacingAndGlyphs">${l}</text>`)
    .join("");
  return `${text}<text x="${W / 2}" y="1000" font-family="${SANS}" font-size="20" font-weight="800" fill="${color}" text-anchor="middle" letter-spacing="4">${release}</text>`;
}

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;

export const POSTERS: Record<string, string> = {
  // horror: a long service corridor, a pale shape at the far end
  no_mires_atras: svg(`
    <defs><radialGradient id="g" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#2a2d33"/><stop offset="1" stop-color="#050607"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const t = k / 8; const x0 = 345 - 330 * (1 - t) ** 2; const x1 = 690 - x0; const y0 = 420 - 400 * (1 - t) ** 2; const y1 = 420 + 380 * (1 - t) ** 2; return `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="#4a4f57" stroke-opacity="${0.25 + 0.5 * t}" stroke-width="${3 - 2 * t}"/>`; }).join("")}
    <line x1="15" y1="20" x2="330" y2="405" stroke="#3a3e45" stroke-width="2"/><line x1="675" y1="20" x2="360" y2="405" stroke="#3a3e45" stroke-width="2"/>
    <line x1="15" y1="800" x2="330" y2="435" stroke="#3a3e45" stroke-width="2"/><line x1="675" y1="800" x2="360" y2="435" stroke="#3a3e45" stroke-width="2"/>
    <ellipse cx="345" cy="398" rx="6" ry="7" fill="#d9dde0"/><path d="M337 405 Q345 402 353 405 L357 438 L333 438 Z" fill="#cfd4d8"/>
    <text x="${W / 2}" y="140" font-family="${SANS}" font-size="22" fill="#9aa1a8" text-anchor="middle" letter-spacing="6">ALGO TE SIGUE.</text>
    <text x="${W / 2}" y="700" font-family="${SANS}" font-size="104" font-weight="900" fill="#e8e6e1" text-anchor="middle" letter-spacing="-2">NO MIRES</text>
    <text x="${W / 2}" y="810" font-family="${SANS}" font-size="118" font-weight="900" fill="#b3121b" text-anchor="middle" letter-spacing="-2">ATRÁS</text>
    ${billing("#7d838a", "PRÓXIMAMENTE")}`),

  // disaster: a volcano erupting over a town at night
  volcan: svg(`
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0606"/><stop offset="0.55" stop-color="#7a1d0a"/><stop offset="1" stop-color="#e0661a"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#s)"/>
    ${[[200, 250, 120], [330, 190, 150], [470, 240, 130], [270, 120, 110], [420, 110, 120]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#2b1512" fill-opacity="0.75"/>`).join("")}
    <path d="M0 760 L250 420 Q345 380 440 420 L690 760 L690 1020 L0 1020 Z" fill="#160b09"/>
    <path d="M300 410 Q345 330 390 410 Z" fill="#ffb347"/>
    <path d="M330 420 Q300 560 250 700 M360 420 Q380 560 430 720 M345 420 Q350 600 330 760" stroke="#ff7a1a" stroke-width="9" fill="none" stroke-linecap="round"/>
    ${Array.from({ length: 14 }, (_, k) => `<rect x="${40 + k * 45}" y="${690 + (k % 3) * 8}" width="${26 + (k % 4) * 6}" height="${40 - (k % 3) * 8}" fill="#0d0706"/><rect x="${48 + k * 45}" y="${705 + (k % 3) * 8}" width="6" height="6" fill="#ffcc66"/>`).join("")}
    <text x="${W / 2}" y="110" font-family="${SANS}" font-size="24" font-weight="600" fill="#ffd9a8" text-anchor="middle" letter-spacing="7">LA MONTAÑA DESPERTÓ</text>
    <text x="${W / 2}" y="890" font-family="${SANS}" font-size="150" font-weight="900" fill="#fff1d6" text-anchor="middle" letter-spacing="4">VOLCÁN</text>
    ${billing("#c9a184", "ESTRENO ESTE VIERNES")}`),

  // animated, for children: a sloth hanging from a branch in the rain forest
  perezoso: svg(`
    <defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd6c2"/><stop offset="1" stop-color="#1f8a5b"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#b)"/>
    ${[[60, 820, 120], [620, 860, 140], [180, 960, 110], [520, 980, 120], [345, 1000, 130]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#166b45"/>`).join("")}
    <path d="M-10 250 Q345 200 700 290" stroke="#6b4423" stroke-width="30" fill="none" stroke-linecap="round"/>
    ${[[90, 240], [560, 270], [640, 285]].map(([x, y]) => `<ellipse cx="${x}" cy="${y + 30}" rx="40" ry="18" fill="#2fae6b" transform="rotate(25 ${x} ${y + 30})"/>`).join("")}
    <path d="M300 250 Q290 330 300 380 M390 250 Q400 330 390 380" stroke="#8a6440" stroke-width="34" fill="none" stroke-linecap="round"/>
    <ellipse cx="345" cy="450" rx="120" ry="110" fill="#9c7650"/>
    <ellipse cx="345" cy="420" rx="78" ry="62" fill="#e8d6b4"/>
    <ellipse cx="315" cy="412" rx="22" ry="14" fill="#4a3220" transform="rotate(-15 315 412)"/><ellipse cx="375" cy="412" rx="22" ry="14" fill="#4a3220" transform="rotate(15 375 412)"/>
    <circle cx="318" cy="411" r="6" fill="#111"/><circle cx="372" cy="411" r="6" fill="#111"/><circle cx="320" cy="409" r="2" fill="#fff"/><circle cx="374" cy="409" r="2" fill="#fff"/>
    <ellipse cx="345" cy="434" rx="9" ry="6" fill="#3b2617"/><path d="M325 452 Q345 468 365 452" stroke="#3b2617" stroke-width="4" fill="none" stroke-linecap="round"/>
    <text x="${W / 2}" y="680" font-family="${SANS}" font-size="112" font-weight="900" fill="#fff8e1" stroke="#7a4a1c" stroke-width="6" paint-order="stroke" text-anchor="middle">PEREZOSO</text>
    <text x="${W / 2}" y="740" font-family="${SANS}" font-size="30" font-weight="700" fill="#fff8e1" text-anchor="middle">¡Sin prisa, pero sin pausa!</text>
    <text x="${W / 2}" y="110" font-family="${SANS}" font-size="24" font-weight="700" fill="#0f4a33" text-anchor="middle" letter-spacing="5">UNA AVENTURA PARA TODA LA FAMILIA</text>
    ${billing("#d8efe4", "VACACIONES EN CINES")}`),

  // romance: a sunset over the Pacific, two figures on the sand
  marea_alta: svg(`
    <defs><linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2a5e"/><stop offset="0.5" stop-color="#d9667a"/><stop offset="0.62" stop-color="#f6b26b"/><stop offset="1" stop-color="#20304f"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#k)"/>
    <circle cx="345" cy="560" r="110" fill="#ffd38a"/>
    <rect y="610" width="${W}" height="410" fill="#263a5c"/>
    ${Array.from({ length: 12 }, (_, k) => `<rect x="${200 - k * 8}" y="${625 + k * 14}" width="${290 + k * 16}" height="4" fill="#ffd38a" fill-opacity="${0.6 - k * 0.045}"/>`).join("")}
    <path d="M0 860 Q345 820 690 870 L690 1020 L0 1020 Z" fill="#c9a77c"/>
    <g fill="#1b1420"><circle cx="318" cy="742" r="11"/><path d="M308 755 L328 755 L332 830 L304 830 Z"/><circle cx="366" cy="746" r="10"/><path d="M356 758 L376 758 L384 830 L350 830 Z"/></g>
    <text x="${W / 2}" y="150" font-family="${SERIF}" font-size="96" font-style="italic" fill="#fff3e6" text-anchor="middle">Marea Alta</text>
    <text x="${W / 2}" y="205" font-family="${SERIF}" font-size="26" font-style="italic" fill="#ffe2cc" text-anchor="middle">Hay amores que regresan.</text>
    ${billing("#e7d5c3", "PRÓXIMAMENTE")}`),

  // science fiction: a neon grid to a dark horizon, a ring of light
  codigo_cero: svg(`
    <defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#02030a"/><stop offset="0.55" stop-color="#0b1440"/><stop offset="1" stop-color="#02030a"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#n)"/>
    <circle cx="345" cy="360" r="170" fill="none" stroke="#33e1ff" stroke-width="10"/><circle cx="345" cy="360" r="140" fill="none" stroke="#33e1ff" stroke-opacity="0.35" stroke-width="3"/>
    <circle cx="345" cy="360" r="20" fill="#9ff3ff"/>
    ${Array.from({ length: 15 }, (_, k) => `<line x1="345" y1="560" x2="${-300 + k * 92}" y2="1020" stroke="#33e1ff" stroke-opacity="0.55" stroke-width="2"/>`).join("")}
    ${Array.from({ length: 9 }, (_, k) => `<line x1="0" y1="${560 + 460 * ((k + 1) / 9) ** 2}" x2="${W}" y2="${560 + 460 * ((k + 1) / 9) ** 2}" stroke="#33e1ff" stroke-opacity="0.5" stroke-width="2"/>`).join("")}
    <rect y="550" width="${W}" height="12" fill="#ff3fb4" fill-opacity="0.6"/>
    <text x="${W / 2}" y="120" font-family="${SANS}" font-size="24" font-weight="500" fill="#9ff3ff" text-anchor="middle" letter-spacing="8">EL SISTEMA YA NO OBEDECE</text>
    <text x="${W / 2}" y="680" font-family="${SANS}" font-size="104" font-weight="800" fill="#e9fbff" text-anchor="middle" letter-spacing="10">CÓDIGO</text>
    <text x="${W / 2}" y="790" font-family="${SANS}" font-size="104" font-weight="800" fill="#33e1ff" text-anchor="middle" letter-spacing="10">CERO</text>
    ${billing("#6f8fb0", "EN 3D Y 2D")}`),

  // thriller: an empty cinema seat under a spotlight, red curtains
  la_ultima_funcion: svg(`
    <rect width="${W}" height="${H}" fill="#2a0306"/>
    ${Array.from({ length: 12 }, (_, k) => `<rect x="${k * 58}" y="0" width="58" height="${H}" fill="${k % 2 ? "#5c0a12" : "#7a111b"}"/><rect x="${k * 58 + 24}" y="0" width="10" height="${H}" fill="#3a050b" fill-opacity="0.6"/>`).join("")}
    <path d="M345 0 L520 760 L170 760 Z" fill="#fff3d6" fill-opacity="0.18"/>
    <ellipse cx="345" cy="760" rx="175" ry="30" fill="#fff3d6" fill-opacity="0.25"/>
    <g fill="#0b0b0e"><rect x="285" y="600" width="120" height="120" rx="18"/><rect x="275" y="700" width="140" height="40" rx="10"/><rect x="265" y="660" width="18" height="80" rx="6"/><rect x="407" y="660" width="18" height="80" rx="6"/><rect x="300" y="740" width="12" height="25"/><rect x="378" y="740" width="12" height="25"/></g>
    <text x="${W / 2}" y="120" font-family="${SANS}" font-size="24" font-weight="600" fill="#f0c9a0" text-anchor="middle" letter-spacing="6">NADIE SALE ANTES DEL FINAL</text>
    <text x="${W / 2}" y="250" font-family="${SERIF}" font-size="56" fill="#fff0dc" text-anchor="middle" letter-spacing="8">LA ÚLTIMA</text>
    <text x="${W / 2}" y="360" font-family="${SERIF}" font-size="112" font-weight="700" fill="#fff0dc" text-anchor="middle" letter-spacing="6">FUNCIÓN</text>
    ${billing("#c79a8a", "PRÓXIMAMENTE")}`),
};
