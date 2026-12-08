// Shadow voice test: the breath's timing rules (src/engine/shadow-voice.ts). Run: npm run test:shadow-voice
import { SHADOW_VOICE, SHADOW_SPACE, moodOf, nextBreath, cutShort, type ShadowMood } from "../src/engine/shadow-voice.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const moods: ShadowMood[] = ["calm", "alert", "hunting"];

check("stalking is calm, investigating and searching alert, hunting hunting", moodOf("stalking") === "calm" && moodOf("absent") === "calm" && moodOf("investigating") === "alert" && moodOf("searching") === "alert" && moodOf("hunting") === "hunting");
check("it breathes faster as it closes in", SHADOW_VOICE.calm.period > SHADOW_VOICE.alert.period && SHADOW_VOICE.alert.period > SHADOW_VOICE.hunting.period, moods.map((m) => SHADOW_VOICE[m].period).join(" > "));
check("and harder, grunting more", SHADOW_VOICE.calm.outLevel < SHADOW_VOICE.alert.outLevel && SHADOW_VOICE.alert.outLevel < SHADOW_VOICE.hunting.outLevel && SHADOW_VOICE.calm.grunt < SHADOW_VOICE.hunting.grunt);
check("calm is slower than any person (a breath every 5 s or more)", SHADOW_VOICE.calm.period - SHADOW_VOICE.calm.jitter >= 5);
for (const m of moods) {
  // every breath ends before the next begins, even at the shortest period the jitter allows
  let fits = true;
  let min = Infinity;
  for (let i = 0; i <= 20; i++) {
    const b = nextBreath(m, () => i / 20);
    min = Math.min(min, b.period);
    if (b.inhale + b.hold + b.exhale > b.period) fits = false;
  }
  check(`${m}: each breath ends before the next`, fits, `shortest period ${min.toFixed(2)} s`);
  const b = nextBreath(m, () => 0.5);
  check(`${m}: the grunt is a low human voice, falling`, b.gruntTo < b.gruntFrom && b.gruntTo >= 70 && b.gruntFrom <= 140);
  check(`${m}: the grunt is short, at the start of the out-breath`, b.gruntTime < b.exhale / 2);
  check(`${m}: keeps the highs that place it by ear, but no hiss of a whistle (low-pass 2.2 to 4.5 kHz)`, b.inBright > 2200 && b.outBright > 2200 && b.inBright < 4500 && b.outBright < 4500);
}
check("mostly dry, so it can be placed", SHADOW_SPACE.WET_SCALE <= 0.5);
check("the rumble (which cannot be placed) stays under the breath", SHADOW_SPACE.RUMBLE < SHADOW_VOICE.calm.outLevel && SHADOW_SPACE.RUMBLE_HUNTING < SHADOW_VOICE.hunting.outLevel);
check("turning to a hunt mid-calm-breath cuts it short", cutShort(SHADOW_VOICE.calm.period - 0.5, "hunting"));
check("a breath already due soon is let be", !cutShort(0.3, "hunting"));

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
