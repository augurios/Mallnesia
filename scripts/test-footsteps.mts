// Footsteps test: the per-step variation rules (src/engine/footsteps.ts). Run: npm run test:footsteps
import { FOOTSTEPS, newStride, nextStep } from "../src/engine/footsteps.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const run = (effort: number, n = 4000) => {
  const rand = seeded(42);
  let st = newStride();
  const steps = [];
  for (let i = 0; i < n; i++) {
    const s = nextStep(effort, st, rand);
    st = s.state;
    steps.push(s);
  }
  return steps;
};
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const spread = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) / m; // relative
};

const walk = run(0.37);
const sprint = run(1);
const wg = walk.map((s) => s.gain);
const sg = sprint.map((s) => s.gain);
check("a sprint is louder than a walk", mean(sg) > mean(wg) * 2, `${mean(wg).toFixed(3)} vs ${mean(sg).toFixed(3)}`);
check("a sprint is more uneven than a walk", spread(sg) > spread(wg) * 1.5, `${(spread(wg) * 100).toFixed(0)}% vs ${(spread(sg) * 100).toFixed(0)}%`);
check("a walk still varies a little", spread(wg) > 0.03);
check("feet alternate", sprint.every((s, i) => i === 0 || s.state.foot !== sprint[i - 1].state.foot));
const footA = mean(sprint.filter((s) => s.state.foot === 0 && !s.light).map((s) => s.gain));
const footB = mean(sprint.filter((s) => s.state.foot === 1 && !s.light).map((s) => s.gain));
check("one foot lands heavier at a sprint", footA > footB * 1.06, `${((footA / footB - 1) * 100).toFixed(0)}%`);
const lightShare = sprint.filter((s) => s.light).length / sprint.length;
check("light steps now and then at a sprint", Math.abs(lightShare - FOOTSTEPS.LIGHT_CHANCE) < 0.03, `${(lightShare * 100).toFixed(0)}%`);
check("light steps are softer and duller", mean(sprint.filter((s) => s.light).map((s) => s.cutoff)) < mean(sprint.filter((s) => !s.light).map((s) => s.cutoff)));
check("hardly any light steps at a walk", walk.filter((s) => s.light).length / walk.length < 0.03);
// the drift wanders: neighbouring steps' drift are related, not independent
let num = 0;
let den = 0;
for (let i = 1; i < sprint.length; i++) {
  num += sprint[i].state.drift * sprint[i - 1].state.drift;
  den += sprint[i].state.drift ** 2;
}
check("the force wanders over strides (not pure noise)", num / den > 0.4, (num / den).toFixed(2));
check("nothing silent, nothing wild", sprint.every((s) => s.gain > 0.1 && s.gain < 1) && sprint.every((s) => s.rate > 0.85 && s.rate < 1.1));

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
