import * as THREE from "three";
import { MAIN_DOORS } from "./exits";

// The main doors' street light: the glass doors on the diagonal wall of the entrance lobby let in the warm orange of the
// street lamps outside, as glowing vertical panels in the doorways, unfogged so it shows from the far end of the floor 1
// east hall. Faint while the doors are shut, growing while the player holds them in sight, dark for a while after they
// slam (exits.ts, `MainDoorsWatch.glow`). It fades with sanity (exits fade as sanity drops). Placeholder look.

export interface ExitView {
  object: THREE.Object3D;
  /** `level` (0 to 1) is how bright the street light is; `strength` (0 to 1) how much of it the player can still make out. */
  update(level: number, strength: number, seconds: number): void;
  dispose(): void;
}

export function createExitView(): ExitView {
  const root = new THREE.Group();
  root.name = "exit-glow";
  root.visible = false;
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.5, 0.55), fog: false, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
  const geo = new THREE.PlaneGeometry(2.4, 2.7);
  for (const d of MAIN_DOORS) {
    const m = new THREE.Mesh(geo, mat);
    // the doors are in the diagonal outer wall that faces south-east; the glow faces back into the lobby
    m.position.set(d.x, 1.4, -d.y);
    m.rotation.y = Math.atan2(-6, -5); // the wall's normal toward the lobby (north-west)
    m.renderOrder = 2; // after the outside glass (1), which turns opaque in the fog (materials.ts, fogGlass)
    root.add(m);
  }
  return {
    object: root,
    update(level, strength, seconds) {
      const k = level * strength;
      root.visible = k > 0.01;
      if (!root.visible) return;
      const flicker = k * (0.94 + 0.06 * Math.sin(seconds * 3.1)); // a sodium lamp's slow waver
      mat.color.setRGB(2.8 * flicker, 1.5 * flicker, 0.55 * flicker);
      mat.opacity = 0.3 + 0.65 * Math.min(1, level * 1.5); // faint, the street shows through; open, a solid wash of light
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      root.removeFromParent();
    },
  };
}
