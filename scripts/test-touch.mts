// Touch test: the thumb stick and the look drag (src/engine/touch.ts). Run: npm run test:touch
import { TOUCH, isTouchDevice, lookDelta, stickValue } from "../src/engine/touch.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const R = TOUCH.STICK_RADIUS;

const rest = stickValue(0, 0);
check("a thumb at rest does nothing", rest.forward === 0 && rest.strafe === 0 && !rest.run);
const tiny = stickValue(R * 0.1, -R * 0.1);
check("inside the dead zone: nothing", tiny.forward === 0 && tiny.strafe === 0);
const up = stickValue(0, -R * 0.6);
check("up the screen is forward", up.forward > 0.3 && up.forward < 0.8 && Math.abs(up.strafe) < 1e-9 && !up.run, up.forward.toFixed(2));
const down = stickValue(0, R * 0.6);
check("down is backward", down.forward < -0.3);
const right = stickValue(R * 0.6, 0);
check("right is strafe right", right.strafe > 0.3 && Math.abs(right.forward) < 1e-9);
const left = stickValue(-R * 0.6, 0);
check("left is strafe left", left.strafe < -0.3);
const diag = stickValue(R, -R);
check("a diagonal is never faster than the edge", Math.hypot(diag.forward, diag.strafe) <= 1 + 1e-9);
const far = stickValue(0, -R * 5);
check("pulling past the edge is the same as the edge", Math.abs(far.forward - 1) < 1e-9 && far.run);
const ramp = [0.17, 0.3, 0.5, 0.7, 0.9].map((f) => stickValue(0, -R * f).forward);
check("it speeds up smoothly from the dead zone", ramp.every((v, i) => i === 0 || v > ramp[i - 1]) && ramp[0] > 0 && ramp[0] < 0.05, ramp.map((v) => v.toFixed(2)).join(" "));
check("it runs only at the end of the stick", !stickValue(0, -R * 0.8).run && stickValue(0, -R * 0.95).run);

const l = lookDelta(100, 0);
check("dragging right turns right (yaw decreases like the mouse)", l.yaw < 0 && l.pitch === 0);
const u = lookDelta(0, -100);
check("dragging up looks up", u.pitch > 0);
check("a full-screen swipe turns about a quarter turn at most (400 px)", Math.abs(lookDelta(400, 0).yaw) < Math.PI / 1.1 && Math.abs(lookDelta(400, 0).yaw) > 1);
check("sensitivity scales it", Math.abs(lookDelta(50, 0, 2).yaw) === 2 * Math.abs(lookDelta(50, 0, 1).yaw));

check("a phone is touch", isTouchDevice({ coarsePointer: true, maxTouchPoints: 5, mobileUA: true }));
check("a touch laptop with a mouse is not", !isTouchDevice({ coarsePointer: false, maxTouchPoints: 10, mobileUA: false }));
check("an iPad that says it is a Mac: touch points and a mobile UA decide", isTouchDevice({ coarsePointer: false, maxTouchPoints: 5, mobileUA: true }));
check("a desktop is not", !isTouchDevice({ coarsePointer: false, maxTouchPoints: 0, mobileUA: false }));

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
