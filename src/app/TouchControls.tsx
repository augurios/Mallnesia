"use client";

import { useRef } from "react";
import type { Runtime } from "@/engine/runtime";
import { TOUCH, stickValue } from "@/engine/touch";
import { es } from "@/strings/es-CR";

// The on-screen controls on a phone or tablet: a stick under the left thumb to walk (pull it all the way to run), a drag
// anywhere on the right to look, and buttons for the flashlight and E. Each finger is tracked by its pointer id, so
// walking and looking work at the same time. The maths is in src/engine/touch.ts.

export default function TouchControls({ runtime, monitoring, canInteract }: { runtime: Runtime; monitoring: boolean; canInteract: boolean }) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const knob = useRef<HTMLDivElement>(null);

  const moveStick = (e: React.PointerEvent) => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const v = stickValue(dx, dy);
    runtime.setTouchMove(v.forward, v.strafe, v.run);
    const len = Math.min(TOUCH.STICK_RADIUS, Math.hypot(dx, dy));
    const a = Math.atan2(dy, dx);
    if (knob.current) knob.current.style.transform = `translate(${Math.cos(a) * len}px, ${Math.sin(a) * len}px)`;
  };
  const endStick = (e: React.PointerEvent) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    runtime.setTouchMove(0, 0, false);
    if (knob.current) knob.current.style.transform = "translate(0, 0)";
  };

  return (
    <div className="touch-root" onContextMenu={(e) => e.preventDefault()}>
      <div
        className="touch-look"
        onPointerDown={(e) => {
          if (look.current) return;
          look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const l = look.current;
          if (!l || l.id !== e.pointerId) return;
          runtime.touchLook(e.clientX - l.x, e.clientY - l.y);
          l.x = e.clientX;
          l.y = e.clientY;
        }}
        onPointerUp={(e) => {
          if (look.current?.id === e.pointerId) look.current = null;
        }}
        onPointerCancel={(e) => {
          if (look.current?.id === e.pointerId) look.current = null;
        }}
      />
      <div
        className="touch-stick"
        onPointerDown={(e) => {
          if (stick.current) return;
          const r = e.currentTarget.getBoundingClientRect();
          stick.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 }; // the stick is centred where it sits
          e.currentTarget.setPointerCapture(e.pointerId);
          moveStick(e);
        }}
        onPointerMove={moveStick}
        onPointerUp={endStick}
        onPointerCancel={endStick}
      >
        <div className="touch-stick-ring">
          <div className="touch-stick-knob" ref={knob} />
        </div>
      </div>
      {monitoring ? (
        <div className="touch-buttons">
          <button className="touch-btn" onPointerDown={() => runtime.touchPress("left")}>
            {es.touch.prev}
          </button>
          <button className="touch-btn" onPointerDown={() => runtime.touchPress("right")}>
            {es.touch.next}
          </button>
          <button className="touch-btn touch-btn-main" onPointerDown={() => runtime.touchPress("interact")}>
            {es.touch.exit}
          </button>
        </div>
      ) : (
        <div className="touch-buttons">
          <button className="touch-btn" onPointerDown={() => runtime.touchPress("flashlight")}>
            {es.touch.flashlight}
          </button>
          <button className={canInteract ? "touch-btn touch-btn-main on" : "touch-btn touch-btn-main"} onPointerDown={() => runtime.touchPress("interact")}>
            {es.touch.interact}
          </button>
        </div>
      )}
      {/* onClick, not onPointerDown: pausing on the press shows the menu under the finger, and the tap's own click then resumes */}
      <button className="touch-pause" onClick={() => runtime.touchPause()} aria-label={es.paused}>
        ❚❚
      </button>
    </div>
  );
}
