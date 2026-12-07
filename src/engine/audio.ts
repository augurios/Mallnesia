// Placeholder sound: most effects are synthesized with Web Audio, no files. Positional, so a slam
// down a hall sounds like it comes from that hall. Swap for recorded samples later.
// From files: the score (public/soundtrack/, rules in music.ts) and the player's footsteps (public/sounds/).
// Every effect plays in the mall's acoustics: a send into one shared reverb (reverb.ts), wetter the farther away.

import { MUSIC, MUSIC_URLS, carveAmount, carveEq, duckLevel, layerLevels, loopOffset, syncAction } from "./music";
import { REVERB, inverseGain, mallImpulse, wetFor } from "./reverb";
import { newStride, nextStep } from "./footsteps";

/** The player's footstep (from "ESM_GF_fx_concrete_one_shots_footstep_boots_running_dry_punchy_crispy_interior_2.wav",
 * Augusto's, made 48 kHz mono). */
const FOOTSTEP_URL = "./sounds/footstep_boots.wav";

/** The shadow's voice: a low rumble and a breathy hiss that follow it. Silent until `update` gives it a level above 0. */
export interface ShadowSound {
  /** World position in meters, how present it is (0 to 1), and whether it is hunting (louder, higher, faster). */
  update(x: number, y: number, z: number, level: number, hunting: boolean): void;
  dispose(): void;
}

/** The girl in white's voice: a soft sob that follows her, and a wailing call. */
export interface GirlSound {
  /** World position in meters, and how present she is (0 to 1). */
  update(x: number, y: number, z: number, level: number): void;
  /** A wailing "ma-má": two falling notes with a quaver. */
  call(): void;
  dispose(): void;
}

/** The background score: three layers in sync, mixed by sanity and stepping back while the shadow is about. */
export interface Music {
  /** Starts it (from a user gesture, with `Audio.resume`); harmless if it is already playing. */
  start(): void;
  /** Every frame: sanity (0 to 1), how present the shadow is (0 absent to 1 fully in), whether it hunts, frame time (s). */
  update(sanity: number, shadowPresence: number, hunting: boolean, dt: number): void;
  dispose(): void;
}

export interface Audio {
  /** Call from a user gesture (the click that locks the pointer); browsers keep audio suspended until then. */
  resume(): void;
  /** Listener position in world meters and facing direction (yaw, radians). */
  setListener(x: number, y: number, z: number, yaw: number): void;
  creak(x: number, y: number, z: number): void;
  slam(x: number, y: number, z: number): void;
  /** A locked door being tried. */
  rattle(x: number, y: number, z: number): void;
  /** Starts the girl in white's voice: a child sobbing, with calls for her mother. Silent until `update` gives it a level above 0. */
  girl(): GirlSound;
  /** The guard's cues, positional: a ring of keys, a radio crackle with a squelch of voice, a footstep. `gain` scales them. */
  keys(x: number, y: number, z: number, gain: number): void;
  radio(x: number, y: number, z: number, gain: number): void;
  step(x: number, y: number, z: number, gain: number): void;
  /** A payphone ringing, far off: two short bursts of a bell tone. */
  ring(x: number, y: number, z: number): void;
  /** Something hard hitting the floor (a chair, a bin): `strength` 0 to 1 is how hard. */
  clatter(x: number, y: number, z: number, strength: number): void;
  /** Something dragged across the floor for `seconds`. */
  scrape(x: number, y: number, z: number, seconds: number): void;
  /** Starts the shadow's continuous voice (call once; the returned handle is moved every frame). */
  shadow(): ShadowSound;
  /** A low hit, in the head, for the moment the shadow notices the player. */
  sting(): void;
  /** One of the player's own footsteps: `loudness` 0 to 1 (a slow walk to a sprint). */
  footstep(loudness: number): void;
  /** The background score (call once). */
  music(): Music;
  dispose(): void;
}

export function createAudio(): Audio {
  let ctx: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  try {
    ctx = new AudioContext();
  } catch {
    // No Web Audio: the game stays silent.
  }

  const ready = () => (ctx && ctx.state === "running" ? ctx : null);

  // The buses: effects go dry to `sfx` and, through a send, to the room (`roomIn`, the reverb).
  let sfx: AudioNode | null = null;
  let roomIn: AudioNode | null = null;
  if (ctx) {
    const c = ctx;
    sfx = c.destination;
    const room = c.createConvolver();
    const ir = mallImpulse(c.sampleRate);
    const buf = c.createBuffer(2, ir[0].length, c.sampleRate);
    ir.forEach((ch, i) => buf.copyToChannel(ch as Float32Array<ArrayBuffer>, i));
    room.buffer = buf;
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = REVERB.RETURN_HIGHPASS;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = REVERB.RETURN_LOWPASS;
    room.connect(hp).connect(lp).connect(c.destination);
    roomIn = room;
  }
  const listener = { x: 0, y: 0, z: 0 };
  /** Each positional sound's send into the room, so a moving one can be re-levelled as it moves. */
  const sends = new WeakMap<PannerNode, GainNode>();

  let footstepBuffer: AudioBuffer | null = null;
  let stride = newStride(); // which foot lands next, and how the force is wandering (footsteps.ts)
  if (ctx) {
    const c = ctx;
    fetch(FOOTSTEP_URL)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => c.decodeAudioData(data))
      .then((b) => {
        footstepBuffer = b;
      })
      .catch(() => {
        // no footsteps: the game plays on without them
      });
  }

  function noiseBuffer(c: AudioContext) {
    if (!noise) {
      noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return noise;
  }

  /** The send level for a source here: the room carries what the direct sound loses with distance. */
  function sendLevel(p: PannerNode, x: number, y: number, z: number) {
    const d = Math.hypot(x - listener.x, y - listener.y, z - listener.z);
    return wetFor(inverseGain(d, p.refDistance, p.rolloffFactor));
  }

  function panner(c: AudioContext, x: number, y: number, z: number, refDistance = 3, rolloff = 1.3) {
    const p = c.createPanner();
    p.panningModel = "HRTF";
    p.distanceModel = "inverse";
    p.refDistance = refDistance;
    p.maxDistance = 80;
    p.rolloffFactor = rolloff;
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
    p.connect(sfx ?? c.destination);
    if (roomIn) {
      const send = c.createGain();
      send.gain.value = sendLevel(p, x, y, z);
      p.connect(send).connect(roomIn);
      sends.set(p, send);
    }
    return p;
  }

  /** Moves a positional sound (smoothly) and re-levels its send into the room. */
  function place(c: AudioContext, p: PannerNode, x: number, y: number, z: number) {
    const t = c.currentTime;
    p.positionX.setTargetAtTime(x, t, 0.05);
    p.positionY.setTargetAtTime(y, t, 0.05);
    p.positionZ.setTargetAtTime(z, t, 0.05);
    sends.get(p)?.gain.setTargetAtTime(sendLevel(p, x, y, z), t, 0.2);
  }

  return {
    resume() {
      void ctx?.resume();
    },
    setListener(x, y, z, yaw) {
      const c = ready();
      if (!c) return;
      listener.x = x;
      listener.y = y;
      listener.z = z;
      const l = c.listener;
      l.positionX.value = x;
      l.positionY.value = y;
      l.positionZ.value = z;
      l.forwardX.value = -Math.sin(yaw);
      l.forwardY.value = 0;
      l.forwardZ.value = -Math.cos(yaw);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    },
    creak(x, y, z) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z);
      // A saw whose pitch wobbles and wanders, through a narrow band: reads as a dry hinge.
      const osc = c.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.linearRampToValueAtTime(240, t + 0.7);
      osc.frequency.linearRampToValueAtTime(170, t + 1.6);
      const vibrato = c.createOscillator();
      vibrato.frequency.value = 9;
      const vibratoDepth = c.createGain();
      vibratoDepth.gain.value = 18;
      vibrato.connect(vibratoDepth).connect(osc.frequency);
      const band = c.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 700;
      band.Q.value = 6;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.35, t + 0.25);
      gain.gain.linearRampToValueAtTime(0.2, t + 1.1);
      gain.gain.linearRampToValueAtTime(0, t + 1.7);
      osc.connect(band).connect(gain).connect(out);
      osc.start(t);
      vibrato.start(t);
      osc.stop(t + 1.8);
      vibrato.stop(t + 1.8);
    },
    slam(x, y, z) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z);
      // Thump (falling sine) plus a short noise crack.
      const thump = c.createOscillator();
      thump.frequency.setValueAtTime(110, t);
      thump.frequency.exponentialRampToValueAtTime(35, t + 0.3);
      const thumpGain = c.createGain();
      thumpGain.gain.setValueAtTime(1.2, t);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      thump.connect(thumpGain).connect(out);
      thump.start(t);
      thump.stop(t + 0.6);
      const crack = c.createBufferSource();
      crack.buffer = noiseBuffer(c);
      const low = c.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 2200;
      const crackGain = c.createGain();
      crackGain.gain.setValueAtTime(0.9, t);
      crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      crack.connect(low).connect(crackGain).connect(out);
      crack.start(t);
      crack.stop(t + 0.4);
    },
    rattle(x, y, z) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z);
      // Three short, dull knocks of filtered noise.
      for (const at of [0, 0.11, 0.2]) {
        const src = c.createBufferSource();
        src.buffer = noiseBuffer(c);
        const band = c.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 400;
        band.Q.value = 1.5;
        const g = c.createGain();
        g.gain.setValueAtTime(0.5, t + at);
        g.gain.exponentialRampToValueAtTime(0.001, t + at + 0.07);
        src.connect(band).connect(g).connect(out);
        src.start(t + at);
        src.stop(t + at + 0.08);
      }
    },
    girl() {
      let nodes: { out: PannerNode; level: GainNode; sources: AudioScheduledSourceNode[] } | null = null;
      const build = (c: AudioContext) => {
        const out = panner(c, 0, 0, 0, 4);
        const level = c.createGain();
        level.gain.value = 0;
        level.connect(out);
        // The sob: breathy noise in a vowel band, gated by a slow, uneven pulse (a breath in, a shudder out).
        const src = c.createBufferSource();
        src.buffer = noiseBuffer(c);
        src.loop = true;
        const band = c.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 1500;
        band.Q.value = 3;
        const sob = c.createGain();
        sob.gain.value = 0;
        const pulse = c.createOscillator();
        pulse.frequency.value = 0.75; // in step with the sobs of her cry clip (GIRL_SOB_HZ in girl-view.ts)
        const pulseDepth = c.createGain();
        pulseDepth.gain.value = 0.16;
        pulse.connect(pulseDepth).connect(sob.gain);
        const bias = c.createConstantSource();
        bias.offset.value = 0.17;
        bias.connect(sob.gain);
        src.connect(band).connect(sob).connect(level);
        // A thin voiced whimper under it, wobbling in pitch.
        const tone = c.createOscillator();
        tone.type = "triangle";
        tone.frequency.value = 520;
        const wobble = c.createOscillator();
        wobble.frequency.value = 5.5;
        const wobbleDepth = c.createGain();
        wobbleDepth.gain.value = 22;
        wobble.connect(wobbleDepth).connect(tone.frequency);
        const toneGain = c.createGain();
        toneGain.gain.value = 0;
        const toneDepth = c.createGain();
        toneDepth.gain.value = 0.035;
        pulse.connect(toneDepth).connect(toneGain.gain);
        tone.connect(toneGain).connect(level);
        for (const n of [src, pulse, bias, tone, wobble]) n.start();
        return { out, level, sources: [src, pulse, bias, tone, wobble] };
      };
      return {
        update(x, y, z, lvl) {
          const c = ready();
          if (!c) return;
          nodes ??= build(c);
          place(c, nodes.out, x, y, z);
          nodes.level.gain.setTargetAtTime(lvl, c.currentTime, 0.3);
        },
        call() {
          const c = ready();
          if (!c || !nodes) return;
          const t = c.currentTime;
          // Two falling notes ("ma-má"), each a sawtooth through a vowel band, with a quaver.
          for (const [at, from, to, len] of [[0, 640, 560, 0.5], [0.62, 700, 470, 0.9]] as const) {
            const o = c.createOscillator();
            o.type = "sawtooth";
            o.frequency.setValueAtTime(from, t + at);
            o.frequency.linearRampToValueAtTime(to, t + at + len);
            const q = c.createOscillator();
            q.frequency.value = 6.5;
            const qd = c.createGain();
            qd.gain.value = 14;
            q.connect(qd).connect(o.frequency);
            const vowel = c.createBiquadFilter();
            vowel.type = "bandpass";
            vowel.frequency.value = 1050;
            vowel.Q.value = 4;
            const g = c.createGain();
            g.gain.setValueAtTime(0.0001, t + at);
            g.gain.linearRampToValueAtTime(0.14, t + at + 0.08);
            g.gain.exponentialRampToValueAtTime(0.001, t + at + len);
            o.connect(vowel).connect(g).connect(nodes.level);
            o.start(t + at);
            q.start(t + at);
            o.stop(t + at + len + 0.05);
            q.stop(t + at + len + 0.05);
          }
        },
        dispose() {
          nodes?.sources.forEach((src) => {
            try {
              src.stop();
            } catch {
              // already stopped
            }
          });
          nodes?.out.disconnect();
          nodes = null;
        },
      };
    },
    keys(x, y, z, gain) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z);
      // a handful of tiny metal ticks at jittery times, each a short ringing high partial
      for (let k = 0; k < 7; k++) {
        const at = t + k * 0.06 + Math.random() * 0.04;
        const osc = c.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = 2400 + Math.random() * 2600;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.09 * gain, at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0005, at + 0.16);
        osc.connect(g).connect(out);
        osc.start(at);
        osc.stop(at + 0.18);
      }
    },
    radio(x, y, z, gain) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z);
      // a click, a burst of band-limited static, a squelch of 'voice' (a wobbling tone) and a closing click
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      const band = c.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 1800;
      band.Q.value = 1.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16 * gain, t + 0.02);
      g.gain.setValueAtTime(0.1 * gain, t + 0.7);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.95);
      src.connect(band).connect(g).connect(out);
      src.start(t);
      src.stop(t + 1);
      const voice = c.createOscillator();
      voice.type = "sawtooth";
      voice.frequency.setValueAtTime(190, t + 0.1);
      voice.frequency.linearRampToValueAtTime(240, t + 0.35);
      voice.frequency.linearRampToValueAtTime(170, t + 0.65);
      const vb = c.createBiquadFilter();
      vb.type = "bandpass";
      vb.frequency.value = 1100;
      vb.Q.value = 3;
      const vg = c.createGain();
      vg.gain.setValueAtTime(0.0001, t + 0.1);
      vg.gain.linearRampToValueAtTime(0.05 * gain, t + 0.2);
      vg.gain.linearRampToValueAtTime(0.0001, t + 0.7);
      voice.connect(vb).connect(vg).connect(out);
      voice.start(t + 0.1);
      voice.stop(t + 0.75);
    },
    step(x, y, z, gain) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z);
      const thump = c.createOscillator();
      thump.frequency.setValueAtTime(95, t);
      thump.frequency.exponentialRampToValueAtTime(48, t + 0.1);
      const g = c.createGain();
      g.gain.setValueAtTime(0.22 * gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      thump.connect(g).connect(out);
      thump.start(t);
      thump.stop(t + 0.16);
      const tick = c.createBufferSource();
      tick.buffer = noiseBuffer(c);
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 2200;
      const tg = c.createGain();
      tg.gain.setValueAtTime(0.07 * gain, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      tick.connect(hp).connect(tg).connect(out);
      tick.start(t);
      tick.stop(t + 0.06);
    },
    ring(x, y, z) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z, 6, 1.0); // it carries down the whole garage: it is the way to go
      for (const at of [0, 0.5]) {
        for (const f of [1330, 1670]) {
          const osc = c.createOscillator();
          osc.type = "square";
          osc.frequency.value = f;
          const g = c.createGain();
          const lfo = c.createOscillator(); // the bell's warble
          lfo.frequency.value = 22;
          const depth = c.createGain();
          depth.gain.value = 0.05;
          lfo.connect(depth).connect(g.gain);
          g.gain.setValueAtTime(0.0001, t + at);
          g.gain.linearRampToValueAtTime(0.07, t + at + 0.02);
          g.gain.setValueAtTime(0.07, t + at + 0.38);
          g.gain.linearRampToValueAtTime(0.0001, t + at + 0.42);
          osc.connect(g).connect(out);
          osc.start(t + at);
          lfo.start(t + at);
          osc.stop(t + at + 0.45);
          lfo.stop(t + at + 0.45);
        }
      }
    },
    clatter(x, y, z, strength) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z);
      const k = Math.max(0.15, Math.min(1, strength));
      // A short bright crack of noise, then a hollow plastic/metal ring that dies away.
      const crack = c.createBufferSource();
      crack.buffer = noiseBuffer(c);
      const band = c.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 1500;
      band.Q.value = 0.7;
      const crackGain = c.createGain();
      crackGain.gain.setValueAtTime(1.1 * k, t);
      crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      crack.connect(band).connect(crackGain).connect(out);
      crack.start(t);
      crack.stop(t + 0.2);
      for (const [f, len] of [[310, 0.5], [740, 0.3], [1260, 0.18]] as const) {
        const ring = c.createOscillator();
        ring.type = "triangle";
        ring.frequency.setValueAtTime(f * (1 + 0.04 * Math.random()), t);
        const g = c.createGain();
        g.gain.setValueAtTime(0.3 * k, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + len * (0.6 + k * 0.6));
        ring.connect(g).connect(out);
        ring.start(t);
        ring.stop(t + len * 1.3);
      }
    },
    scrape(x, y, z, seconds) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z);
      // Noise through a narrow band that slides down as it slows, shuddering like plastic feet on tile.
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      src.loop = true;
      const band = c.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 3;
      band.frequency.setValueAtTime(1300, t);
      band.frequency.exponentialRampToValueAtTime(420, t + seconds);
      const shudder = c.createOscillator();
      shudder.frequency.value = 34;
      const depth = c.createGain();
      depth.gain.value = 0.25;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.06);
      g.gain.linearRampToValueAtTime(0.0001, t + seconds);
      shudder.connect(depth).connect(g.gain);
      src.connect(band).connect(g).connect(out);
      src.start(t);
      shudder.start(t);
      src.stop(t + seconds + 0.05);
      shudder.stop(t + seconds + 0.05);
    },
    shadow() {
      let nodes: { out: PannerNode; rumbleGain: GainNode; hissGain: GainNode; rumbleFilter: BiquadFilterNode; sources: AudioScheduledSourceNode[] } | null = null;
      const build = (c: AudioContext) => {
        const out = panner(c, 0, 0, 0, 5); // carries farther than a door: it is a presence, not a noise
        const loop = (filter: BiquadFilterNode) => {
          const src = c.createBufferSource();
          src.buffer = noiseBuffer(c);
          src.loop = true;
          src.connect(filter);
          src.start();
          return src;
        };
        const rumbleFilter = c.createBiquadFilter();
        rumbleFilter.type = "lowpass";
        rumbleFilter.frequency.value = 130;
        const rumbleGain = c.createGain();
        rumbleGain.gain.value = 0;
        rumbleFilter.connect(rumbleGain).connect(out);
        const hissFilter = c.createBiquadFilter();
        hissFilter.type = "bandpass";
        hissFilter.frequency.value = 1100;
        hissFilter.Q.value = 5;
        const hissGain = c.createGain();
        hissGain.gain.value = 0;
        const breath = c.createGain(); // the breath swells and falls on a slow wave
        breath.gain.value = 0;
        const lfo = c.createOscillator();
        lfo.frequency.value = 0.23;
        const lfoDepth = c.createGain();
        lfoDepth.gain.value = 0.5;
        lfo.connect(lfoDepth).connect(breath.gain);
        const bias = c.createConstantSource();
        bias.offset.value = 0.5;
        bias.connect(breath.gain);
        hissFilter.connect(breath).connect(hissGain).connect(out);
        lfo.start();
        bias.start();
        return { out, rumbleGain, hissGain, rumbleFilter, sources: [loop(rumbleFilter), loop(hissFilter), lfo, bias] };
      };
      return {
        update(x, y, z, level, hunting) {
          const c = ready();
          if (!c) return;
          nodes ??= build(c);
          const t = c.currentTime;
          place(c, nodes.out, x, y, z);
          nodes.rumbleGain.gain.setTargetAtTime(level * (hunting ? 1.6 : 1.0), t, 0.4);
          nodes.hissGain.gain.setTargetAtTime(level * (hunting ? 0.5 : 0.22), t, 0.4);
          nodes.rumbleFilter.frequency.setTargetAtTime(hunting ? 240 : 130, t, 0.6);
        },
        dispose() {
          nodes?.sources.forEach((s) => {
            try {
              s.stop();
            } catch {
              // already stopped
            }
          });
          nodes?.out.disconnect();
          nodes = null;
        },
      };
    },
    sting() {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      // A deep sine falling away under a swell of low noise: felt more than heard.
      const tone = c.createOscillator();
      tone.frequency.setValueAtTime(70, t);
      tone.frequency.exponentialRampToValueAtTime(32, t + 1.3);
      const toneGain = c.createGain();
      toneGain.gain.setValueAtTime(0.0001, t);
      toneGain.gain.exponentialRampToValueAtTime(0.9, t + 0.06);
      toneGain.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      const sting = c.createGain(); // in the head, but it still fills the room
      sting.connect(c.destination);
      if (roomIn) {
        const send = c.createGain();
        send.gain.value = REVERB.WET;
        sting.connect(send).connect(roomIn);
      }
      tone.connect(toneGain).connect(sting);
      tone.start(t);
      tone.stop(t + 1.6);
      const hiss = c.createBufferSource();
      hiss.buffer = noiseBuffer(c);
      const band = c.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 500;
      band.Q.value = 0.8;
      const hissGain = c.createGain();
      hissGain.gain.setValueAtTime(0.0001, t);
      hissGain.gain.exponentialRampToValueAtTime(0.35, t + 0.25);
      hissGain.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
      hiss.connect(band).connect(hissGain).connect(sting);
      hiss.start(t);
      hiss.stop(t + 1.3);
    },
    footstep(loudness) {
      const c = ready();
      if (!c || !footstepBuffer) return;
      // Never the same step twice, and uneven like a real run: footsteps.ts decides the level, speed and tone.
      const step = nextStep(loudness, stride);
      stride = step.state;
      const src = c.createBufferSource();
      src.buffer = footstepBuffer;
      src.playbackRate.value = step.rate;
      const g = c.createGain();
      g.gain.value = step.gain;
      const tone = c.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = step.cutoff;
      tone.Q.value = 0.5;
      src.connect(tone).connect(g).connect(sfx ?? c.destination);
      if (roomIn) {
        // taken before the low-pass: the room answers the whole step, so even a soft one rings down the hall
        const send = c.createGain();
        send.gain.value = REVERB.FOOTSTEP_WET * step.gain;
        src.connect(send).connect(roomIn);
      }
      src.start(c.currentTime);
    },
    music() {
      // Streamed, not decoded: three 3-minute layers decoded would hold about 200 MB. Media elements drift apart a
      // little, so every SYNC_EVERY seconds each layer is checked against the loudest one and eased (or, if far off,
      // moved) back to it.
      const c = ctx;
      const layers: { el: HTMLAudioElement; gain: GainNode | null; mix: number }[] = MUSIC_URLS.map((url) => {
        const el = new window.Audio(url);
        el.loop = true;
        el.preload = "auto";
        el.preservesPitch = false; // a speed change for sync is a tiny pitch change, not time-stretching
        let gain: GainNode | null = null;
        if (c) {
          gain = c.createGain();
          gain.gain.value = 0;
          c.createMediaElementSource(el).connect(gain);
        } else el.volume = 0; // no Web Audio: the elements play on their own
        return { el, gain, mix: 0 };
      });
      let master: GainNode | null = null;
      // The carve (music.ts): a low shelf under the shadow's rumble, a dip at its breath, a darkening low-pass.
      let eq: { low: BiquadFilterNode; mid: BiquadFilterNode; lowpass: BiquadFilterNode } | null = null;
      if (c) {
        master = c.createGain();
        master.gain.value = MUSIC.VOLUME;
        const low = c.createBiquadFilter();
        low.type = "lowshelf";
        low.frequency.value = MUSIC.CARVE_LOW_HZ;
        low.gain.value = 0;
        const mid = c.createBiquadFilter();
        mid.type = "peaking";
        mid.frequency.value = MUSIC.CARVE_MID_HZ;
        mid.Q.value = MUSIC.CARVE_MID_Q;
        mid.gain.value = 0;
        const lowpass = c.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.frequency.value = 20000;
        lowpass.Q.value = 0.5; // no resonant bump at the cutoff
        master.connect(low).connect(mid).connect(lowpass).connect(c.destination);
        eq = { low, mid, lowpass };
        for (const l of layers) l.gain?.connect(master);
      }
      let duck = 1;
      let carve = 0;
      let lastSync = 0;
      let started = false;
      const sync = () => {
        let lead = layers[0];
        for (const l of layers) if (l.mix > lead.mix) lead = l;
        if (lead.el.paused || lead.el.seeking) return;
        for (const l of layers) {
          if (l === lead) {
            l.el.playbackRate = 1;
            continue;
          }
          if (l.el.seeking) continue;
          const off = loopOffset(l.el.currentTime, lead.el.currentTime, lead.el.duration);
          const act = syncAction(off, l.mix > MUSIC.AUDIBLE_ABOVE);
          if (act.seek) l.el.currentTime = lead.el.currentTime;
          l.el.playbackRate = act.rate;
        }
      };
      return {
        start() {
          started = true;
          for (const l of layers) void l.el.play().catch(() => {
            // blocked or not loaded yet: the next start (the next click) tries again
          });
        },
        update(sanity, presence, hunting, dt) {
          if (!started) return;
          const want = layerLevels(sanity);
          const k = dt > 0 ? 1 - Math.exp(-dt / MUSIC.MIX_TIME) : 0;
          const kd = dt > 0 ? 1 - Math.exp(-dt / MUSIC.DUCK_TIME) : 0;
          duck += (duckLevel(presence, hunting) - duck) * kd;
          carve += (carveAmount(presence, hunting) - carve) * kd;
          if (eq && c) {
            const q = carveEq(carve);
            const t = c.currentTime;
            eq.low.gain.setTargetAtTime(q.lowDb, t, 0.05);
            eq.mid.gain.setTargetAtTime(q.midDb, t, 0.05);
            eq.lowpass.frequency.setTargetAtTime(q.lowpassHz, t, 0.05);
          }
          layers.forEach((l, i) => {
            l.mix += (want[i] - l.mix) * k;
            const level = l.mix * duck;
            if (l.gain && c) l.gain.gain.setTargetAtTime(level, c.currentTime, 0.05);
            else if (!c) l.el.volume = Math.min(1, level * MUSIC.VOLUME);
          });
          const now = performance.now() / 1000; // wall time: the layers keep playing (and drifting) while paused
          if (now - lastSync >= MUSIC.SYNC_EVERY) {
            lastSync = now;
            sync();
          }
        },
        dispose() {
          for (const l of layers) {
            l.el.pause();
            l.el.removeAttribute("src");
            l.el.load();
          }
          master?.disconnect();
        },
      };
    },
    dispose() {
      void ctx?.close();
    },
  };
}
