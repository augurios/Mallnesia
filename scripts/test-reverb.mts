// Reverb test: checks the mall's generated impulse response and the distance send (src/engine/reverb.ts).
// Run: npm run test:reverb. `npm run test:reverb -- <out.wav>` also writes the response as a WAV, to listen to.
import { writeFileSync } from "node:fs";
import { REVERB, mallImpulse, wetFor, inverseGain } from "../src/engine/reverb.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const SR = 48000;
const ir = mallImpulse(SR);
const energy = (a: Float32Array, t0: number, t1: number) => {
  let e = 0;
  for (let i = Math.floor(t0 * SR); i < Math.min(a.length, Math.floor(t1 * SR)); i++) e += a[i] * a[i];
  return e;
};
const db = (x: number) => (10 * Math.log10(x)).toFixed(1);

check("stereo, the set length", ir.length === 2 && ir[0].length === Math.floor(REVERB.SECONDS * SR));
check("no NaN, no clipping-size spikes", ir.every((ch) => ch.every((v) => Number.isFinite(v) && Math.abs(v) < 2)));
check("silent before the first echo", energy(ir[0], 0, 0.009) === 0 && energy(ir[1], 0, 0.009) === 0);
check("ends in silence (no click at the cut)", Math.abs(ir[0][ir[0].length - 1]) < 1e-6);
const early = energy(ir[0], 0.05, 0.3);
const late = energy(ir[0], 2.4, 2.9);
check("decays: 2.5 s in is far below the start", late / early < 1e-3, `${db(late / early)} dB`);
{ const r = energy(ir[0], 1.4, 1.6) / energy(ir[0], 0.1, 0.3); check("still a tail at 1.5 s (a big room)", r > 1e-4, `${db(r)} dB`); }
// the highs die first: the sample-to-sample difference (a rough high-pass) falls faster than the signal
const diffEnergy = (a: Float32Array, t0: number, t1: number) => {
  let e = 0;
  for (let i = Math.floor(t0 * SR) + 1; i < Math.floor(t1 * SR); i++) e += (a[i] - a[i - 1]) ** 2;
  return e;
};
const highDrop = diffEnergy(ir[0], 1.0, 1.3) / diffEnergy(ir[0], 0.1, 0.4);
const allDrop = energy(ir[0], 1.0, 1.3) / energy(ir[0], 0.1, 0.4);
check("highs die sooner than lows", highDrop < allDrop, `highs ${db(highDrop)} dB, all ${db(allDrop)} dB`);
let dot = 0;
for (let i = 0; i < ir[0].length; i++) dot += ir[0][i] * ir[1][i];
const corr = dot / Math.sqrt(energy(ir[0], 0, 99) * energy(ir[1], 0, 99));
check("left and right differ (a wide room, not a mono echo)", Math.abs(corr) < 0.2, corr.toFixed(3));
check("the same room every load", mallImpulse(SR)[0][SR] === ir[0][SR]);

const near = inverseGain(1, 3, 1.3);
const far = inverseGain(30, 3, 1.3);
check("near: the plain send", Math.abs(wetFor(near) - REVERB.WET) < 1e-9);
check("far: more send", wetFor(far) > wetFor(near));
check("far: the room outweighs the direct sound", wetFor(far) * far > 0 && (wetFor(far) * far) / far > (wetFor(near) * near) / near);
check("send is capped", wetFor(1e-6) <= REVERB.WET * REVERB.WET_FAR_MAX + 1e-9);

const out = process.argv[2];
if (out) {
  // 16-bit stereo WAV
  const n = ir[0].length;
  const peak = Math.max(...ir.map((ch) => ch.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 2; c++) buf.writeInt16LE(Math.round((ir[c][i] / peak) * 0.9 * 32767), 44 + i * 4 + c * 2);
  writeFileSync(out, buf);
  console.log(`wrote ${out}`);
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
