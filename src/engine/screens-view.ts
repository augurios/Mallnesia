import * as THREE from "three";
import type { ScreenShow, ScreenSpot } from "./screens";

// The picture of a screen that has come on by itself (screens.ts has the when and the where). One overlay quad, laid
// a few millimetres in front of whichever screen is on (the kit pieces' own screens stay black), drawn with a small
// shader: rolling static, or a frozen picture in grey with scanlines and a tear. The frozen picture is the room seen
// from the screen at the moment it came on, rendered once into a small target (`capture`). A dim cold light in front
// of it lights the room a little; it stays in the scene at intensity 0 while every screen is off, so the light count,
// and the shaders, never change.

const PICTURE = { width: 256, height: 144, fov: 62 };
/** The light's strength at full brightness, by what the screen shows, its reach, and where it sits: out in front of
 *  the screen and below it, so it lights the floor and the tables more than the ceiling (meters). */
const LIGHT = { static: 2.6, frozen: 1.7, distance: 8, ahead: 0.8, below: 0.7 };

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const fragmentShader = /* glsl */ `
uniform float uTime;
uniform float uLevel;
uniform float uFrozen;
uniform sampler2D uPicture;
varying vec2 vUv;
float hash(vec2 p) { // (sin-based hashes streak diagonally at these coordinates)
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 uv = vUv;
  float frame = floor(uTime * 24.0);
  // a tear: a thin band that slides slowly down the picture and shifts it sideways
  float tearY = fract(1.0 - uTime * 0.09);
  float tear = smoothstep(0.035, 0.0, abs(uv.y - tearY));
  uv.x += tear * 0.025 * (hash(vec2(frame, 3.0)) - 0.5);
  float grain = hash(floor(uv * vec2(192.0, 108.0)) + frame * vec2(17.0, 31.0));
  vec3 col;
  if (uFrozen > 0.5) {
    vec3 p = texture2D(uPicture, uv).rgb;
    float l = dot(p, vec3(0.2126, 0.7152, 0.0722));
    l = 1.0 - exp(-l * 7.0); // the camera's gain: the night is dark
    l = mix(l, grain, 0.18);
    l *= 0.86 + 0.14 * sin(uv.y * 340.0); // scanlines
    col = vec3(l) * vec3(0.82, 0.92, 0.9);
  } else {
    float roll = 0.8 + 0.2 * sin((uv.y + uTime * 0.6) * 18.0);
    col = vec3(grain * roll) * vec3(0.82, 0.88, 1.0);
  }
  col += tear * 0.2;
  // the panel is darker toward its edges
  vec2 e = abs(vUv - 0.5) * 2.0;
  col *= 1.0 - 0.35 * pow(max(e.x, e.y), 3.0);
  gl_FragColor = vec4(col * uLevel * 1.6, 1.0);
}`;

export interface ScreensView {
  object: THREE.Mesh;
  light: THREE.PointLight;
  /** Puts the picture on a screen (plan spot; `floorHeight` is one floor's height). */
  show(spot: ScreenSpot, show: ScreenShow, floorHeight: number): void;
  /** Every frame while one is on: brightness 0 to 1 and the time (seconds). */
  update(level: number, seconds: number): void;
  hide(): void;
  /**
   * Renders the room as seen from the screen, looking at `target` (world), into the frozen picture. `target` is the
   * render target the frames draw into (post's), whose settings it copies so no shader has to compile for it; null
   * when the frames draw straight to the screen: then there is no picture, and false is returned.
   */
  capture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, spot: ScreenSpot, floorHeight: number, look: THREE.Vector3, like: THREE.WebGLRenderTarget | null, before?: (cam: THREE.Camera) => void): boolean;
  dispose(): void;
}

export function createScreensView(): ScreensView {
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uTime: { value: 0 }, uLevel: { value: 0 }, uFrozen: { value: 0 }, uPicture: { value: null } },
    toneMapped: true,
  });
  material.name = "screen_on";
  const object = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  object.name = "screen-on";
  object.visible = false;
  object.frustumCulled = false;
  const light = new THREE.PointLight(0xc4d6ff, 0, LIGHT.distance, 2);
  light.name = "screen-light";
  let target: THREE.WebGLRenderTarget | null = null;
  let strength = 0;
  const camera = new THREE.PerspectiveCamera(PICTURE.fov, PICTURE.width / PICTURE.height, 0.1, 40);
  const normal = new THREE.Vector3();

  /** The screen's centre (world) and the way its face looks (world, unit). */
  const place = (spot: ScreenSpot, floorHeight: number, centre: THREE.Vector3) => {
    const [c, s] = [Math.cos(spot.heading), Math.sin(spot.heading)];
    normal.set(c * Math.cos(spot.tilt), -Math.sin(spot.tilt), -s * Math.cos(spot.tilt));
    centre.set(spot.x, spot.floor * floorHeight + spot.z, -spot.y);
  };

  return {
    object,
    light,
    show(spot, show, floorHeight) {
      place(spot, floorHeight, object.position);
      object.position.addScaledVector(normal, 0.004); // just in front of the black screen
      object.lookAt(object.position.clone().add(normal));
      object.scale.set(spot.width, spot.height, 1);
      object.visible = true;
      material.uniforms.uFrozen.value = show === "frozen" && target ? 1 : 0;
      material.uniforms.uPicture.value = target?.texture ?? null;
      light.position.copy(object.position).addScaledVector(normal, LIGHT.ahead);
      light.position.y -= LIGHT.below;
      strength = show === "frozen" ? LIGHT.frozen : LIGHT.static;
    },
    update(level, seconds) {
      material.uniforms.uLevel.value = level;
      material.uniforms.uTime.value = seconds;
      light.intensity = strength * level;
    },
    hide() {
      object.visible = false;
      light.intensity = 0;
      material.uniforms.uFrozen.value = 0;
    },
    capture(renderer, scene, spot, floorHeight, look, like, before) {
      if (!like) return false;
      target ??= new THREE.WebGLRenderTarget(PICTURE.width, PICTURE.height, { type: like.texture.type, colorSpace: like.texture.colorSpace as THREE.ColorSpace, depthBuffer: true });
      place(spot, floorHeight, camera.position);
      camera.position.addScaledVector(normal, 0.08);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      before?.(camera);
      const was = renderer.getRenderTarget();
      const shown = object.visible;
      object.visible = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(was);
      object.visible = shown;
      return true;
    },
    dispose() {
      target?.dispose();
      material.dispose();
      object.geometry.dispose();
      object.removeFromParent();
      light.removeFromParent();
    },
  };
}
