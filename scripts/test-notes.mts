// Notes test: where the notes lie and what they say (src/engine/notes.ts, src/strings/es-CR.ts).
// Run: npm run test:notes   (the placement check needs npm run assets)
import { existsSync, readFileSync } from "node:fs";
import { HIDE_NOTES, NOTES, NOTE_REACH, hideNote, logNote, noteInReach } from "../src/engine/notes.ts";
import { MALL_ROOM, roomSolids } from "../src/engine/security.ts";
import { OFFICES, secRoomAt, secRoomFrame } from "../src/engine/offices-gen.ts";
import { es } from "../src/strings/es-CR.ts";
import { NavGrid, type NavData } from "../src/engine/nav.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

const ids = [...NOTES, ...HIDE_NOTES].map((n) => n.id);
check("note ids are unique", new Set(ids).size === ids.length);
check("every note has a title and at least two lines of text", ids.every((id) => es.notes[id]?.title && (es.notes[id]?.body.length ?? 0) >= 2));
check("no text without a note", Object.keys(es.notes).every((id) => ids.includes(id)));
const all = Object.values(es.notes).flatMap((n) => [n.title, ...n.body]).join(" ");
// content guidelines: no real names of the mall, its places or its businesses; nothing about suicide or real crimes
const forbidden = ["San Pedro", "Montes de Oca", "suicid", "se mató", "se quitó la vida", "asesin", "balacera", "violación"];
check("the content guidelines hold (no real names, no suicide or real crimes)", forbidden.every((w) => !all.toLowerCase().includes(w.toLowerCase())));
check("every line is short enough to read at a glance", Object.values(es.notes).every((n) => n.body.every((l) => l.length <= 120)));
check("notes are spread over the three floors", new Set(NOTES.map((n) => n.floor)).size === 3);

// reaching one
{
  const n = NOTES[0];
  check("in reach, looking at it", noteInReach(NOTES, n.x - 1.0, n.y, n.floor, 0)?.id === n.id);
  check("too far", noteInReach(NOTES, n.x - NOTE_REACH - 0.5, n.y, n.floor, 0) === null);
  check("looking away from it", noteInReach(NOTES, n.x - 1.2, n.y, n.floor, Math.PI) === null);
  check("standing over it, any direction", noteInReach(NOTES, n.x + 0.2, n.y, n.floor, Math.PI)?.id === n.id);
  check("another floor", noteInReach(NOTES, n.x - 1.0, n.y, n.floor + 1, 0) === null);
}
// the guard's log, pinned on the security office's corkboard (and on its copy's in the office level): read from in
// front of it, looking at it; not from beside it, nor from behind the wall
{
  const log = NOTES.find((n) => n.id === "sombra")!;
  const f = log.wall!.facing;
  const [fx, fy] = [Math.cos(f), Math.sin(f)];
  const from = (d: number, side = 0) => ({ x: log.x + fx * d - fy * side, y: log.y + fy * d + fx * side });
  const look = (p: { x: number; y: number }) => Math.atan2(log.y - p.y, log.x - p.x);
  const p1 = from(1.0);
  check("the log is on the security office's board, not the floor", !!log.wall && log.floor === 2 && log.wall.h > 1.1 && log.wall.h < 1.6);
  check("read from in front of it, looking at it", noteInReach(NOTES, p1.x, p1.y, 2, look(p1))?.id === "sombra");
  check("not looking away", noteInReach(NOTES, p1.x, p1.y, 2, look(p1) + Math.PI) === null);
  const behind = from(-0.6);
  check("not from behind the wall", noteInReach(NOTES, behind.x, behind.y, 2, look(behind)) === null);
  const beside = from(0.05, 1.0);
  check("not from beside it along the wall", noteInReach(NOTES, beside.x, beside.y, 2, look(beside)) === null);
  // the spot in front of it is clear of the office's furniture, in the mall and in every copy
  const rooms = [MALL_ROOM];
  for (let gy = -20; gy < 20 && rooms.length < 30; gy++)
    for (let gx = -20; gx < 20 && rooms.length < 30; gx++) {
      const c = secRoomAt(OFFICES.SEED, gx, gy);
      if (c) rooms.push(secRoomFrame(c));
    }
  const clear = rooms.every((r) => {
    const n = logNote(r);
    const p = { x: n.x + Math.cos(n.wall!.facing) * 0.8, y: n.y + Math.sin(n.wall!.facing) * 0.8 };
    const free = roomSolids(r).every((b) => p.x < b.x0 - 0.35 || p.x > b.x1 + 0.35 || p.y < b.y0 - 0.35 || p.y > b.y1 + 0.35);
    return free && noteInReach([n], p.x, p.y, r.floor, Math.atan2(n.y - p.y, n.x - p.x))?.id === "sombra";
  });
  check("in the mall and every copy, it can be read from the free floor in front of the board", clear, `${rooms.length} rooms`);
}
// the memo inside the cinema's food stand: the first hide behind any counter bay opens it, once
check("hiding behind the stand's counter opens the memo", hideNote("cinema_counter_popcorn#2", []) === "dulceria" && hideNote("cinema_counter_drinks#0", []) === "dulceria");
check("only the first time", hideNote("cinema_counter_popcorn#2", ["dulceria"]) === null);
check("not under a food court table", hideNote("table_set#4", []) === null);
if (existsSync("public/models/nav.json")) {
  const nav = NavGrid.fromData(JSON.parse(readFileSync("public/models/nav.json", "utf8")) as NavData);
  // (a paper on a wall: the floor in front of it)
  const spot = (n: (typeof NOTES)[number]) => (n.wall ? { x: n.x + Math.cos(n.wall.facing) * 0.8, y: n.y + Math.sin(n.wall.facing) * 0.8 } : n);
  const off = NOTES.filter((n) => !nav.walkable(n.floor, spot(n).x, spot(n).y));
  check("every note lies on open floor, or faces it", off.length === 0, off.map((n) => n.id).join(", "));
}

console.log(failed ? `\n${failed} FAILED` : "\nall good");
process.exit(failed ? 1 : 0);
