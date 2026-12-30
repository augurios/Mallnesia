// Doors test (src/engine/doors.ts): a door locked with a key (the security office's, f3_security) stays shut and blocks
// the player until they hold the key, the mall never opens it while it is locked, and once unlocked it is a plain door.
// The cleaning storeroom's door (f1_closet) is one only the mall moves: E rattles it, the mall opens it while unseen.
// Also checks the built blockout (public/models/mall_blockout.glb) carries those doors, with their steel kit leaves.
// Run: npm run test:doors (after npm run assets)
import { readFileSync, existsSync } from "node:fs";
import * as THREE from "three";
import { Doors } from "../src/engine/doors.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

// a scene shaped like the blockout's: a root per door, one pivot per leaf
const scene = new THREE.Group();
const addDoor = (id: string, x: number, z: number, extra: Record<string, unknown>) => {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.userData = { door: id, floor: 2, axis: "x", width: 2, ...extra };
  for (const sign of [1, -1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, 0.05));
    leaf.userData = { door: id, leaf: true, sign };
    root.add(leaf);
  }
  scene.add(root);
};
addDoor("sec", 0, 0, { lock: "security" });
addDoor("plain", 40, 0, {});
addDoor("closet", 80, 0, { mallOnly: true });
const events: string[] = [];
const doors = new Doors({ onCreak: () => events.push("creak"), onSlam: () => events.push("slam"), onLocked: (_x, _y, _z, kind) => events.push(`locked:${kind}`) });
doors.load(scene);
check("the doors load", doors.count === 3);

// facing the door from the hall (+z side, looking toward -z: yaw 0)
const at = doors.usable(0, 1, 2, 0);
check("the locked door is usable (E reaches it) and says which key", at?.id === "sec" && at.lock === "security" && !at.locked, JSON.stringify(at));
doors.use("sec");
check("E without the key: a rattle (the key kind), it stays shut", events.at(-1) === "locked:key" && doors.angleOf("sec") === 0);

// the mall's own changes, a long while, the player far and not looking: the locked door never moves; the plain one does
const away = new THREE.Matrix4().makeTranslation(0, -1000, 0); // a view that sees none of them
const far = { x: 500, z: 500 };
for (let t = 0; t < 400; t += 0.25) doors.update(0.25, far, 2, away);
check("the mall never opens the locked door", doors.angleOf("sec") === 0);
check("but it does move the plain one", events.includes("creak"));
check("and the storeroom's, only the mall's to move", doors.angleOf("closet") > 0 || events.filter((e) => e === "creak").length >= 2);
{
  const c = doors.usable(80, 1, 2, 0);
  check("the storeroom's door is in reach but held by the mall", c?.id === "closet" && c.locked && c.lock === null, JSON.stringify(c));
  // (the player beside it: the mall leaves it be; let any swing it had started finish first)
  const settle = () => { for (let t = 0; t < 4; t += 0.1) doors.update(0.1, { x: 80, z: 1 }, 2, away); };
  settle();
  const before = doors.angleOf("closet");
  const n = events.length;
  doors.use("closet");
  const said = events.slice(n); // (before the settle: the mall may creak another door meanwhile)
  settle();
  check("E at it: a rattle (the mall kind), it does not move", said.includes("locked:mall") && doors.angleOf("closet") === before, said.join(" "));
}

// it blocks the player while shut
const p = { x: 0, z: 0.2 };
doors.collide(p, 0.35, 2);
check("shut, it blocks the player", p.z >= 0.1 + 0.35 - 1e-9, p.z.toFixed(2));

// with the key: unlocked for good, and it opens with E
doors.unlock("sec");
check("unlocked, usable says no key is needed", doors.usable(0, 1, 2, 0)?.lock === null);
doors.use("sec");
for (let t = 0; t < 4; t += 0.1) doors.update(0.1, { x: 0, z: 1 }, 2, away);
check("E opens it", doors.angleOf("sec") === 1);
const q = { x: 0, z: 0.2 };
doors.collide(q, 0.35, 2);
check("open, the player walks through", q.z === 0.2);

// a load: locked and shut again at once (the save's key opens it again)
doors.relock("security");
check("relock shuts and locks it at once", doors.angleOf("sec") === 0 && doors.usable(0, 1, 2, 0)?.lock === "security");

// the built blockout carries the door
const glb = "public/models/mall_blockout.glb";
if (!existsSync(glb)) check("the blockout is built (npm run assets)", false);
else {
  const buf = readFileSync(glb);
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString("utf8")) as { nodes: { name?: string; extras?: Record<string, unknown>; children?: number[] }[] };
  const root = json.nodes.find((n) => n.extras?.door === "f3_security" && !n.extras?.leaf);
  check("the blockout has the security office's door, on floor 3, locked with its key", !!root && root.extras?.lock === "security" && root.extras?.floor === 2, JSON.stringify(root?.extras));
  const leaves = (root?.children ?? []).map((k) => json.nodes[k]).filter((n) => n.extras?.leaf);
  check("its two leaves ask for the steel kit pieces", leaves.length === 2 && leaves.every((n) => typeof n.extras?.kit === "string" && (n.extras.kit as string).startsWith("sec_door_leaf_")), leaves.map((n) => n.extras?.kit).join(" "));
  check("the leaves are a and b", new Set(leaves.map((n) => n.extras?.kit)).size === 2);
  const closet = json.nodes.find((n) => n.extras?.door === "f1_closet" && !n.extras?.leaf);
  check("the blockout has the storeroom's door, on floor 1, the mall's only", !!closet && closet.extras?.mallOnly === true && closet.extras?.floor === 0 && !closet.extras?.lock, JSON.stringify(closet?.extras));
  const cl = (closet?.children ?? []).map((k) => json.nodes[k]).filter((n) => n.extras?.leaf);
  check("it is one leaf, the closet_door_leaf kit piece", cl.length === 1 && cl[0].extras?.kit === "closet_door_leaf", cl.map((n) => n.extras?.kit).join(" "));
}

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("\nall good");
