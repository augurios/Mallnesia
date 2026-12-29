import * as THREE from "three";

// The flashlight's real-time shadow: one shadow map for the one spot light, on the medium and high presets
// (QualityPreset.torchShadow), off on low. The night's other light is baked (night-light.ts) and casts its shadows from
// the map. Two things make it read:
//   - the light is held a little to the right and below the eye (TORCH_SHADOW.held), the way a hand holds it: from the eye
//     itself every shadow would fall straight behind what casts it, out of sight;
//   - what casts and what receives is set on every mesh (`shadowFlags`) before the shader warm-up, since a mesh's
//     receiving is part of its program: setting it later would recompile mid-game.
// Opaque lit surfaces cast (cut-outs too: three's depth pass honours alphaTest); blended ones (glass, the girl in white,
// the shadow, the shutters' curtains, glows) and unlit ones do not, nor the kit pieces' far versions (props.ts: past the
// LOD distance a shadow is too faint to see, and they would double the pass's draw calls). `userData.noTorchShadow`
// opts a mesh out.
// The map is drawn only while the beam is lit (`updateTorchShadow`): the light keeps casting when it is off, since
// turning that off and on would recompile every shader each time the player clicks the flashlight.

export const TORCH_SHADOW = {
  /** Where the flashlight is held, from the eye (m, camera space: x right, y up), and how far ahead it aims at the
   *  middle of the view (so the beam still lands where the player looks). */
  held: new THREE.Vector3(0.22, -0.2, 0),
  aim: 12,
  near: 0.15,
  /** Against acne on the procedural surfaces and the large flat floors. */
  bias: -0.0005,
  normalBias: 0.03,
  /** PCF softening, in texels. */
  radius: 2.5,
} as const;

const LIT = (m: THREE.Material) => m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshPhongMaterial;

const seen = new WeakSet<THREE.Object3D>();

/** Sets castShadow and receiveShadow on every mesh under `root` not yet seen. Cheap to call again. */
export function shadowFlags(root: THREE.Object3D) {
  root.traverse((o) => {
    if (seen.has(o) || !(o instanceof THREE.Mesh)) return;
    seen.add(o);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const lit = mats.every((m) => LIT(m));
    o.receiveShadow = lit;
    o.castShadow = lit && !o.userData.noTorchShadow && !o.name.endsWith("_far") && mats.every((m) => !m.transparent && m.colorWrite !== false);
  });
}

/** Holds the flashlight in the hand (or at the eye, for `held` false) and aims it. */
export function holdTorch(torch: THREE.SpotLight, held: boolean) {
  const at = held ? TORCH_SHADOW.held : new THREE.Vector3();
  torch.position.copy(at);
  torch.target.position.set(0, 0, -(held ? TORCH_SHADOW.aim : 1));
}

/** Turns the flashlight's shadow on at `size` texels (0: off) over `distance` metres (its reach). */
export function setTorchShadow(torch: THREE.SpotLight, size: number, distance: number) {
  const on = size > 0;
  torch.castShadow = on;
  if (!on) return;
  const s = torch.shadow;
  if (s.mapSize.x !== size) {
    s.mapSize.set(size, size);
    s.map?.dispose();
    s.map = null;
  }
  s.camera.near = TORCH_SHADOW.near;
  s.camera.far = distance;
  s.camera.updateProjectionMatrix();
  s.bias = TORCH_SHADOW.bias;
  s.normalBias = TORCH_SHADOW.normalBias;
  s.radius = TORCH_SHADOW.radius;
}

/** Call once a frame before drawing: the shadow map is redrawn only while the flashlight gives light. */
export function updateTorchShadow(renderer: THREE.WebGLRenderer, torch: THREE.SpotLight) {
  renderer.shadowMap.autoUpdate = false;
  if (torch.castShadow && torch.intensity > 0) renderer.shadowMap.needsUpdate = true;
}
