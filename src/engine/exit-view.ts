import * as THREE from "three";
import { MAIN_DOORS } from "./exits";

// The main doors when the mall has opened them: the glass doors on the diagonal wall of the entrance lobby let in a cold
// white-blue glow of the street at night, as bright vertical panels in the doorways, which the player can see across the
// lobby. They fade with sanity (exits fade as sanity drops). Hidden until the doors are open. Placeholder look.

export interface ExitView {
  object: THREE.Object3D;
  /** `open` shows the glow; `strength` (0 to 1) is how much of it the player can still make out. */
  update(open: boolean, strength: number, seconds: number): void;
  dispose(): void;
}

export function createExitView(): ExitView {
  const root = new THREE.Group();
  root.name = "exit-glow";
  root.visible = false;
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.0, 2.8), fog: false, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
  const geo = new THREE.PlaneGeometry(2.4, 2.7);
  for (const d of MAIN_DOORS) {
    const m = new THREE.Mesh(geo, mat);
    // the doors are in the diagonal outer wall that faces south-east; the glow faces back into the lobby
    m.position.set(d.x, 1.4, -d.y);
    m.rotation.y = Math.atan2(-6, -5); // the wall's normal toward the lobby (north-west)
    root.add(m);
  }
  return {
    object: root,
    update(open, strength, seconds) {
      root.visible = open && strength > 0.02;
      if (!root.visible) return;
      const flicker = 0.92 + 0.08 * Math.sin(seconds * 3.1);
      mat.color.setRGB(1.6 * strength * flicker, 2.0 * strength * flicker, 2.8 * strength * flicker);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      root.removeFromParent();
    },
  };
}
