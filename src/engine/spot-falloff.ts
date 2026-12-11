import * as THREE from "three";

// three.js lights a surface with 1 / d^decay (decay 2 for the flashlight): a wall 0.4 m away gets ~56 times the light of
// one 3 m away, and the tone mapper turns it plain white. Real eyes adapt; the game can't, so the spot lights' falloff is
// softened instead to 1 / (d^decay + r^decay), as if the light came from a source r meters across: far away it is the
// same as before, and close up it levels off near what a surface r meters away gets. The flashlight is the only spot
// light in the game. Patches three's shader source, so it must run before any material compiles.
const USE = "light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );";
const BEFORE = "#if NUM_SPOT_LIGHTS > 0";

let patched = false;

/** Softens the near falloff of every spot light; `radius` in meters (0 leaves three's own falloff). Call once, early. */
export function softenSpotFalloff(radius: number) {
  if (patched || !(radius > 0)) return;
  const chunk = THREE.ShaderChunk.lights_pars_begin;
  if (!chunk.includes(USE) || !chunk.includes(BEFORE)) {
    console.warn("spot-falloff: three's lights_pars_begin changed; the flashlight keeps its plain falloff");
    return;
  }
  const fn = `
float getSoftSpotAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / ( pow( lightDistance, decayExponent ) + pow( ${radius.toFixed(3)}, decayExponent ) );
	if ( cutoffDistance > 0.0 ) distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	return distanceFalloff;
}
`;
  THREE.ShaderChunk.lights_pars_begin = chunk
    .replace(BEFORE, fn + BEFORE)
    .replace(USE, "light.color *= getSoftSpotAttenuation( lightDistance, spotLight.distance, spotLight.decay );");
  patched = true;
}
