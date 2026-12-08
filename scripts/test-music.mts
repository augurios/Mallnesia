// Music test: runs the score's own mixing and sync rules (src/engine/music.ts). Run: npm run test:music
import { MUSIC, layerGains, layerLevels, carveAmount, carveEq, duckLevel, loopOffset, syncAction } from "../src/engine/music.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
const power = (g: number[]) => g.reduce((s, x) => s + x * x, 0);

const [calm, uneasy, bad] = MUSIC.POINTS;
check("calm at full sanity", layerGains(1).join() === "1,0,0");
check("calm down to the first point", layerGains(calm).join() === "1,0,0");
check("only the uneasy layer at its point", near(layerGains(uneasy)[1], 1) && near(layerGains(uneasy)[0], 0, 1e-9));
check("only the bad layer at its point and below", layerGains(bad).join() === "0,0,1" && layerGains(0).join() === "0,0,1");
const mid = layerGains((calm + uneasy) / 2);
check("halfway: both neighbours, the far one silent", near(mid[0], mid[1]) && mid[2] === 0, mid.map((g) => g.toFixed(3)).join());
let flat = true;
for (let s = 0; s <= 1; s += 0.01) if (!near(power(layerGains(s)), 1)) flat = false;
check("equal power all the way down (no dip in loudness)", flat);
let falls = true;
let prevCalm = 2;
for (let s = 1; s >= 0; s -= 0.01) {
  const g = layerGains(s)[0];
  if (g > prevCalm + 1e-9) falls = false;
  prevCalm = g;
}
check("the calm layer only fades as sanity falls", falls);

check("calm plays at its set level", near(layerLevels(1)[0], MUSIC.LAYER_LEVEL[0]));
check("uneasy plays 20% up", near(layerLevels(uneasy)[1], 1.2));
check("louder as it gets worse", layerLevels(uneasy)[1] > layerLevels(1)[0] && layerLevels(0)[2] >= layerLevels(uneasy)[1]);
check("no duck without the shadow", duckLevel(0, false) === 1 && duckLevel(0, true) === 1);
check("the score steps back a bit while it is about", near(duckLevel(1, false), 1 - MUSIC.DUCK_PRESENT) && duckLevel(1, false) >= 0.5, duckLevel(1, false).toFixed(2));
check("but never fully silent", duckLevel(1, true) > 0);
check("it creeps back slower than it goes", MUSIC.DUCK_OUT > MUSIC.DUCK_IN);
check("deeper while it hunts", duckLevel(1, true) < duckLevel(1, false));
check("the duck follows its fade in", near(duckLevel(0.5, false), 1 - MUSIC.DUCK_PRESENT / 2));

check("no carve without the shadow", carveAmount(0, true) === 0 && carveEq(0).lowDb === 0 && carveEq(0).midDb === 0 && carveEq(0).lowpassHz === 20000);
check("part carve while it is about, all of it while it hunts", carveAmount(1, false) === MUSIC.CARVE_PRESENT && carveAmount(1, true) === 1);
check("full carve: the set cuts", carveEq(1).lowDb === MUSIC.CARVE_LOW_DB && carveEq(1).midDb === MUSIC.CARVE_MID_DB && Math.abs(carveEq(1).lowpassHz - MUSIC.CARVE_LOWPASS_HZ) < 1e-6);
const half = carveEq(0.5).lowpassHz;
check("the low-pass moves evenly by ear (log scale)", Math.abs(half - Math.sqrt(20000 * MUSIC.CARVE_LOWPASS_HZ)) < 1, `${half.toFixed(0)} Hz at half`);
check("subtle: the carve never cuts more than 6 dB", Math.abs(MUSIC.CARVE_LOW_DB) <= 6 && Math.abs(MUSIC.CARVE_MID_DB) <= 6);

check("offset: plain difference", near(loopOffset(10.05, 10, 187), 0.05));
check("offset: a layer that just looped is a little ahead, not a piece behind", near(loopOffset(0.02, 186.99, 187), 0.03, 1e-9));
check("offset: unknown length (still loading) is a plain difference", near(loopOffset(3, 2, NaN), 1));

check("in step: left alone", syncAction(0.01, true).rate === 1 && !syncAction(0.01, true).seek);
check("far off: moved at once", syncAction(0.5, true).seek && syncAction(-0.5, false).seek);
const ahead = syncAction(0.1, true);
check("ahead and heard: slowed a hair", !ahead.seek && ahead.rate < 1 && ahead.rate >= 1 - MUSIC.SYNC_RATE_AUDIBLE, ahead.rate.toFixed(4));
const behind = syncAction(-0.1, false);
check("behind and silent: sped up hard", !behind.seek && behind.rate > 1 + MUSIC.SYNC_RATE_AUDIBLE, behind.rate.toFixed(4));
// a silent layer 0.2 s off reaches the slack within a few seconds of checks
{
  let off = 0.2;
  let t = 0;
  while (Math.abs(off) > MUSIC.SYNC_SLACK && t < 30) {
    const a = syncAction(off, false);
    off = a.seek ? 0 : off + (a.rate - 1) * MUSIC.SYNC_EVERY;
    t += MUSIC.SYNC_EVERY;
  }
  check("a silent layer catches up in a few seconds", t <= 5, `${t.toFixed(1)} s`);
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
