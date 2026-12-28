// The side exit's sign (pieces.mts, side_exit_doors): "SALIDA" in white on green beside the running figure, as
// on the mall's emergency signs. An SVG, rendered to a JPEG by scripts/build-props.mts; its part's name starts with
// "lit_", so it glows (a backlit sign, on all night). In-world text in Costa Rican Spanish (CLAUDE.md, Language).
import { grime } from "./restaurants.mts";

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";

export const SALIDA_PX: [number, number] = [900, 300];

/** The running figure, `h` px tall, its feet's line at y, facing right, at x. */
function runner(x: number, y: number, h: number, fill: string): string {
  const u = h / 100;
  const P = (px: number, py: number) => `${(x + px * u).toFixed(1)} ${(y - py * u).toFixed(1)}`;
  const limb = (pts: [number, number][], w: number) => `<path d="M${pts.map((p) => P(...p)).join(" L")}" stroke="${fill}" stroke-width="${(w * u).toFixed(1)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  return (
    `<circle cx="${(x + 38 * u).toFixed(1)}" cy="${(y - 88 * u).toFixed(1)}" r="${(10 * u).toFixed(1)}" fill="${fill}"/>` +
    limb([[30, 72], [16, 42]], 15) + // the body, leaning into the run
    limb([[28, 68], [48, 60], [60, 70]], 8) + // the front arm
    limb([[26, 66], [8, 58], [0, 64]], 8) + // the back arm
    limb([[16, 42], [36, 28], [32, 4]], 10) + // the front leg
    limb([[16, 42], [2, 22], [-14, 16]], 10) // the back leg
  );
}

/** Both faces of the sign: the figure and "SALIDA" (it hangs over the doors themselves: no arrow). */
export function salidaSvg(): string {
  const [w, h] = SALIDA_PX;
  const body =
    `<rect width="${w}" height="${h}" fill="#0b8a43"/>` +
    `<rect x="10" y="10" width="${w - 20}" height="${h - 20}" fill="none" stroke="#e9f5ec" stroke-width="6"/>` +
    runner(60, 248, 200, "#f4fbf6") +
    `<text x="540" y="200" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="150" letter-spacing="6" fill="#f4fbf6">SALIDA</text>` +
    grime(w, h, "salida", 0.5);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}
