// Placeholder sound: most effects are synthesized with Web Audio, no files. Positional, so a slam
// down a hall sounds like it comes from that hall. Swap for recorded samples later.
// From files: the score (public/soundtrack/, rules in music.ts) and the player's footsteps (public/sounds/).
// Every effect plays in the mall's acoustics: a send into one shared reverb (reverb.ts), wetter the farther away.

import { MUSIC, MUSIC_URLS, carveAmount, carveEq, duckLevel, layerLevels, loopOffset, syncAction } from "./music";
import { REVERB, inverseGain, mallImpulse, wetFor } from "./reverb";
import { newStride, nextStep } from "./footsteps";
import { SHADOW_SPACE, THROAT_DETUNE, cutShort, nextBreath, type BreathShape, type ShadowMood } from "./shadow-voice";

/** The player's footstep (from "ESM_GF_fx_concrete_one_shots_footstep_boots_running_dry_punchy_crispy_interior_2.wav",
 * Augusto's, made 48 kHz mono). */
const FOOTSTEP_URL = "./sounds/footstep_boots.wav";

/** The shadow's voice: a slow, heavy, grunting breath over a low rumble, following it. Silent until `update` gives it a level above 0. */
export interface ShadowSound {
  /** World position in meters, how present it is (0 to 1), and its mood (the breath quickens: shadow-voice.ts). */
  update(x: number, y: number, z: number, level: number, mood: ShadowMood): void;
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

/** A screen that came on by itself (screens.ts): static hissing from it, or a frozen picture's hum. */
export interface ScreenSound {
  /** How bright the picture is now (0 to 1): the sound follows it. */
  level(v: number): void;
  /** It goes off: with a click when it is cut, or fading out. */
  stop(click: boolean): void;
}

/** How far a running escalator carries (m, from the nearest point of its truss): full up to `full`, faded out
 *  smoothly by `zero`. The atrium column is 27 m wide with the trusses in the middle, so beyond the halls on either
 *  side, and a floor or two away, it is silent. */
const ESC_AUDIBLE = { full: 8, zero: 22 };

/** A running escalator (escalators.ts): a low motor hum and the rhythmic clack of its steps over the combs. */
export interface EscalatorSound {
  /** Every frame: how fast it runs (0 stopped to 1 full speed) and the frame time (s), for the clack's rhythm. */
  update(speed: number, dt: number): void;
  /** The motor's clunk as it starts or stops. */
  clunk(): void;
}

/** The background score: three layers in sync, mixed by sanity and stepping back while the shadow is about. */
/** An elevator's ride hum (elevators.ts): one, at the car the player rides. */
export interface ElevatorHum {
  /** Where the car is, and how loud (0 still, 1 travelling). */
  update(x: number, y: number, z: number, level: number): void;
}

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
  /** A screen coming on by itself at a world position: a relay click, then static (or a hum, for a frozen picture). */
  screen(x: number, y: number, z: number, frozen: boolean): ScreenSound;
  /** An escalator, from the world positions of its two ends (call once for each; silent while it is stopped). Heard
   *  from its nearest point, and only nearby: it fades out completely between ESC_AUDIBLE.full and ESC_AUDIBLE.zero. */
  escalator(a: readonly [number, number, number], b: readonly [number, number, number]): EscalatorSound;
  /** The elevators (elevators.ts): the arrival chime, the doors' motor, the stop, a button (dead: a sealed level's, or
   *  in a docked car), the alarm bell, and the ride's hum. */
  elevatorChime(x: number, y: number, z: number): void;
  elevatorDoors(x: number, y: number, z: number): void;
  elevatorClunk(x: number, y: number, z: number): void;
  elevatorButton(x: number, y: number, z: number, dead: boolean): void;
  elevatorAlarm(x: number, y: number, z: number): void;
  elevatorHum(): ElevatorHum;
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
  const sends = new WeakMap<PannerNode, { gain: GainNode; scale: number }>();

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
  function sendLevel(p: PannerNode, x: number, y: number, z: number, scale: number) {
    const d = Math.hypot(x - listener.x, y - listener.y, z - listener.z);
    return wetFor(inverseGain(d, p.refDistance, p.rolloffFactor)) * scale;
  }

  /** `wetScale` scales its send into the room: below 1 for a sound that must be placed by ear (the room has no direction). */
  function panner(c: AudioContext, x: number, y: number, z: number, refDistance = 3, rolloff = 1.3, wetScale = 1) {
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
      send.gain.value = sendLevel(p, x, y, z, wetScale);
      p.connect(send).connect(roomIn);
      sends.set(p, { gain: send, scale: wetScale });
    }
    return p;
  }

  /** Moves a positional sound (smoothly) and re-levels its send into the room. */
  function place(c: AudioContext, p: PannerNode, x: number, y: number, z: number) {
    const t = c.currentTime;
    p.positionX.setTargetAtTime(x, t, 0.05);
    p.positionY.setTargetAtTime(y, t, 0.05);
    p.positionZ.setTargetAtTime(z, t, 0.05);
    const send = sends.get(p);
    send?.gain.gain.setTargetAtTime(sendLevel(p, x, y, z, send.scale), t, 0.2);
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
    escalator(a, b) {
      // Made the first time it runs with the sound on: the motor (two low tones under a lowpass, rising with its speed),
      // the chain's rumble (filtered noise), and a soft clack each time a step passes the comb.
      let nodes: { out: PannerNode; level: GainNode; motor: OscillatorNode; hum: OscillatorNode } | null = null;
      let steps = 0;
      let speedNow = 0;
      let fadeNow = 0;
      // the point on the truss nearest the listener, and how far it is
      const near: [number, number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const nearest = () => {
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
        const len2 = dx * dx + dy * dy + dz * dz;
        const k = len2 > 0 ? Math.min(1, Math.max(0, ((listener.x - a[0]) * dx + (listener.y - a[1]) * dy + (listener.z - a[2]) * dz) / len2)) : 0;
        near[0] = a[0] + dx * k;
        near[1] = a[1] + dy * k;
        near[2] = a[2] + dz * k;
        return Math.hypot(listener.x - near[0], listener.y - near[1], listener.z - near[2]);
      };
      const audible = (d: number) => {
        const u = Math.min(1, Math.max(0, (d - ESC_AUDIBLE.full) / (ESC_AUDIBLE.zero - ESC_AUDIBLE.full)));
        return 1 - u * u * (3 - 2 * u);
      };
      const make = (c: AudioContext) => {
        nearest();
        const out = panner(c, near[0], near[1], near[2], 4, 1.2);
        const level = c.createGain();
        level.gain.value = 0;
        level.connect(out);
        const lp = c.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 220;
        lp.connect(level);
        const motor = c.createOscillator();
        motor.type = "sawtooth";
        motor.frequency.value = 30;
        const mg = c.createGain();
        mg.gain.value = 0.35;
        motor.connect(mg).connect(lp);
        const hum = c.createOscillator();
        hum.type = "sine";
        hum.frequency.value = 100;
        const hg = c.createGain();
        hg.gain.value = 0.25;
        hum.connect(hg).connect(level);
        const rumble = c.createBufferSource();
        rumble.buffer = noiseBuffer(c);
        rumble.loop = true;
        const band = c.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 380;
        band.Q.value = 0.8;
        const rg = c.createGain();
        rg.gain.value = 0.18;
        rumble.connect(band).connect(rg).connect(level);
        motor.start();
        hum.start();
        rumble.start(0, Math.random() * 1.5);
        return { out, level, motor, hum };
      };
      const clack = (c: AudioContext, out: AudioNode, gain: number) => {
        const t = c.currentTime;
        const src = c.createBufferSource();
        src.buffer = noiseBuffer(c);
        const bp = c.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1500 + Math.random() * 600;
        bp.Q.value = 2.5;
        const g = c.createGain();
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        src.connect(bp).connect(g).connect(out);
        src.start(t, Math.random());
        src.stop(t + 0.06);
      };
      return {
        update(speed, dt) {
          const c = ready();
          if (!c) return;
          if (!nodes && speed <= 0) return;
          nodes ??= make(c);
          const t = c.currentTime;
          const fade = audible(nearest());
          place(c, nodes.out, near[0], near[1], near[2]);
          if (Math.abs(fade - fadeNow) > 0.01 || (fade === 0) !== (fadeNow === 0)) {
            nodes.level.gain.setTargetAtTime(0.32 * speed * fade, t, 0.25);
            fadeNow = fade;
          }
          if (Math.abs(speed - speedNow) > 0.01 || (speed === 0) !== (speedNow === 0)) {
            nodes.level.gain.setTargetAtTime(0.32 * speed * fadeNow, t, 0.25);
            nodes.motor.frequency.setTargetAtTime(22 + 28 * speed, t, 0.3);
            nodes.hum.frequency.setTargetAtTime(70 + 30 * speed, t, 0.3);
            speedNow = speed;
          }
          // a step passes the comb every pitch / speed seconds (0.8 s at full speed)
          steps += (speed * 0.5 * dt) / 0.4;
          if (steps >= 1) {
            steps -= Math.floor(steps);
            if (fadeNow > 0) clack(c, nodes.out, 0.12 * speed * fadeNow);
          }
        },
        clunk() {
          const c = ready();
          if (!c) return;
          nodes ??= make(c);
          const fade = audible(nearest());
          if (fade <= 0) return;
          place(c, nodes.out, near[0], near[1], near[2]);
          const t = c.currentTime;
          // a heavy contactor and the brake letting go (or catching): a low thump and a metallic knock
          const o = c.createOscillator();
          o.type = "sine";
          o.frequency.setValueAtTime(85, t);
          o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
          const g = c.createGain();
          g.gain.setValueAtTime(0.9 * fade, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
          o.connect(g).connect(nodes.out);
          o.start(t);
          o.stop(t + 0.4);
          clack(c, nodes.out, 0.6 * fade);
        },
      };
    },
    elevatorChime(x, y, z) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z, 4);
      // one bell stroke: the note, its inharmonic partials dying faster, a soft strike on top
      for (const [f, gain, len] of [[988, 0.2, 1.8], [988 * 2.76, 0.05, 0.6], [988 * 5.4, 0.02, 0.25], [494, 0.05, 1.2]] as const) {
        const o = c.createOscillator();
        o.type = "sine";
        o.frequency.value = f;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0005, t + len);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    },
    elevatorDoors(x, y, z) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z, 3);
      // the operator's motor whining up and down under the rumble of the leaves on their track, a thud at the end
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      const band = c.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 520;
      band.Q.value = 1.4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.25);
      g.gain.setValueAtTime(0.11, t + 1.0);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.35);
      src.connect(band).connect(g).connect(out);
      src.start(t, Math.random());
      src.stop(t + 1.4);
      const motor = c.createOscillator();
      motor.type = "sawtooth";
      motor.frequency.setValueAtTime(70, t);
      motor.frequency.linearRampToValueAtTime(140, t + 0.6);
      motor.frequency.linearRampToValueAtTime(60, t + 1.3);
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 300;
      const mg = c.createGain();
      mg.gain.setValueAtTime(0.0001, t);
      mg.gain.linearRampToValueAtTime(0.07, t + 0.2);
      mg.gain.exponentialRampToValueAtTime(0.0005, t + 1.35);
      motor.connect(lp).connect(mg).connect(out);
      motor.start(t);
      motor.stop(t + 1.4);
      const thud = c.createOscillator();
      thud.frequency.setValueAtTime(120, t + 1.3);
      thud.frequency.exponentialRampToValueAtTime(50, t + 1.5);
      const tg = c.createGain();
      tg.gain.setValueAtTime(0.0001, t + 1.29);
      tg.gain.linearRampToValueAtTime(0.25, t + 1.3);
      tg.gain.exponentialRampToValueAtTime(0.0005, t + 1.55);
      thud.connect(tg).connect(out);
      thud.start(t + 1.28);
      thud.stop(t + 1.6);
    },
    elevatorClunk(x, y, z) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z, 3);
      // the brake catching: a low knock through the car's floor and a short metallic ring
      const o = c.createOscillator();
      o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.3);
      const g = c.createGain();
      g.gain.setValueAtTime(0.8, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.45);
      const ring = c.createOscillator();
      ring.type = "triangle";
      ring.frequency.value = 1730;
      const rg = c.createGain();
      rg.gain.setValueAtTime(0.03, t);
      rg.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
      ring.connect(rg).connect(out);
      ring.start(t);
      ring.stop(t + 0.4);
    },
    elevatorButton(x, y, z, dead) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z, 1.5);
      // a plastic click; a live one also beeps
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = dead ? 1400 : 3200;
      bp.Q.value = 3;
      const g = c.createGain();
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      src.connect(bp).connect(g).connect(out);
      src.start(t, Math.random());
      src.stop(t + 0.04);
      if (dead) return;
      const beep = c.createOscillator();
      beep.type = "square";
      beep.frequency.value = 2200;
      const bg = c.createGain();
      bg.gain.setValueAtTime(0.0001, t + 0.02);
      bg.gain.linearRampToValueAtTime(0.025, t + 0.025);
      bg.gain.setValueAtTime(0.025, t + 0.1);
      bg.gain.exponentialRampToValueAtTime(0.0005, t + 0.13);
      beep.connect(bg).connect(out);
      beep.start(t + 0.02);
      beep.stop(t + 0.15);
    },
    elevatorAlarm(x, y, z) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const out = panner(c, x, y, z, 3);
      // an electric bell: a clapper at 22 strokes a second on a ringing gong, for a second and a half
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.value = 1350;
      const clapper = c.createOscillator();
      clapper.type = "square";
      clapper.frequency.value = 22;
      const depth = c.createGain();
      depth.gain.value = 0.5;
      const g = c.createGain();
      g.gain.value = 0;
      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.14, t + 0.02);
      env.gain.setValueAtTime(0.14, t + 1.4);
      env.gain.exponentialRampToValueAtTime(0.0005, t + 1.7);
      const bias = c.createConstantSource();
      bias.offset.value = 0.5;
      clapper.connect(depth).connect(g.gain);
      bias.connect(g.gain);
      o.connect(g).connect(env).connect(out);
      for (const n of [o, clapper, bias]) {
        n.start(t);
        n.stop(t + 1.75);
      }
    },
    elevatorHum() {
      // Made on first use: a low rumble of the car on its guides and the motor's mains hum, positioned at the car.
      let nodes: { out: PannerNode; level: GainNode; motor: OscillatorNode } | null = null;
      let now = -1;
      return {
        update(x, y, z, level) {
          const c = ready();
          if (!c) return;
          if (!nodes && level <= 0) return;
          if (!nodes) {
            const out = panner(c, x, y, z, 2, 1);
            const lv = c.createGain();
            lv.gain.value = 0;
            lv.connect(out);
            const rumble = c.createBufferSource();
            rumble.buffer = noiseBuffer(c);
            rumble.loop = true;
            const lp = c.createBiquadFilter();
            lp.type = "lowpass";
            lp.frequency.value = 160;
            const rg = c.createGain();
            rg.gain.value = 0.6;
            rumble.connect(lp).connect(rg).connect(lv);
            const motor = c.createOscillator();
            motor.type = "sine";
            motor.frequency.value = 60;
            const mg = c.createGain();
            mg.gain.value = 0.18;
            motor.connect(mg).connect(lv);
            const whine = c.createOscillator();
            whine.type = "sine";
            whine.frequency.value = 410;
            const wg = c.createGain();
            wg.gain.value = 0.012;
            whine.connect(wg).connect(lv);
            rumble.start(0, Math.random() * 1.5);
            motor.start();
            whine.start();
            nodes = { out, level: lv, motor };
          }
          place(c, nodes.out, x, y, z);
          if (Math.abs(level - now) > 0.02) {
            nodes.level.gain.setTargetAtTime(0.3 * level, c.currentTime, 0.15);
            nodes.motor.frequency.setTargetAtTime(52 + 10 * level, c.currentTime, 0.3);
            now = level;
          }
        },
      };
    },
    screen(x, y, z, frozen) {
      const c = ready();
      if (!c) return { level() {}, stop() {} };
      const t = c.currentTime;
      const out = panner(c, x, y, z, 3.5);
      const click = (at: number, gain: number) => {
        const src = c.createBufferSource();
        src.buffer = noiseBuffer(c);
        const hp = c.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 2500;
        const g = c.createGain();
        g.gain.setValueAtTime(gain, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.03);
        src.connect(hp).connect(g).connect(out);
        src.start(at, Math.random());
        src.stop(at + 0.04);
      };
      click(t, 0.9); // the set's relay
      const level = c.createGain();
      level.gain.value = 0;
      level.connect(out);
      // static: broad hiss with a crackle in it; a frozen picture is near silent, a mains hum and a faint hiss
      const hiss = c.createBufferSource();
      hiss.buffer = noiseBuffer(c);
      hiss.loop = true;
      const band = c.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 4200;
      band.Q.value = 0.45;
      const hissGain = c.createGain();
      hissGain.gain.value = frozen ? 0.03 : 0.22;
      hiss.connect(band).connect(hissGain).connect(level);
      const crackle = c.createOscillator();
      crackle.type = "square";
      crackle.frequency.value = 7.3;
      const crackleDepth = c.createGain();
      crackleDepth.gain.value = frozen ? 0 : 0.06;
      crackle.connect(crackleDepth).connect(hissGain.gain);
      const hum = c.createOscillator();
      hum.type = "sawtooth";
      hum.frequency.value = 60; // the mains here
      const humLow = c.createBiquadFilter();
      humLow.type = "lowpass";
      humLow.frequency.value = 380;
      const humGain = c.createGain();
      humGain.gain.value = frozen ? 0.13 : 0.04;
      hum.connect(humLow).connect(humGain).connect(level);
      const sources = [hiss, crackle, hum];
      for (const n of sources) n.start(t);
      let stopped = false;
      return {
        level(v) {
          if (!stopped) level.gain.setTargetAtTime(v, c.currentTime, 0.03);
        },
        stop(withClick) {
          if (stopped) return;
          stopped = true;
          const now = c.currentTime;
          if (withClick) click(now, 0.7);
          level.gain.cancelScheduledValues(now);
          level.gain.setTargetAtTime(0, now, withClick ? 0.008 : 0.25);
          for (const n of sources) n.stop(now + (withClick ? 0.1 : 1.5));
        },
      };
    },
    shadow() {
      // Timing and shape of each breath are in shadow-voice.ts; here is the sound: a heavy, grunting breath. The hiss
      // is broad noise with an "uh" mouth colour (wide bumps, a soft low-pass: nothing narrow, nothing wobbling); the
      // grunt is a low voice (two saw tones a hair apart, for a rough throat) through the same kind of mouth. Under it
      // all a low rumble, high enough to be heard on small speakers.
      type Nodes = {
        out: PannerNode;
        level: GainNode;
        rumbleGain: GainNode;
        rumbleFilter: BiquadFilterNode;
        breath: GainNode;
        mouth: BiquadFilterNode;
        grunt: GainNode;
        throat: OscillatorNode;
        throat2: OscillatorNode;
        sources: AudioScheduledSourceNode[];
      };
      let nodes: Nodes | null = null;
      let nextAt = 0; // context time of the next breath
      let mood: ShadowMood = "calm";
      /** An "uh" mouth: two wide, soft vowel bumps. */
      const uh = (c: AudioContext, input: AudioNode) => {
        const a = c.createBiquadFilter();
        a.type = "peaking";
        a.frequency.value = 600;
        a.Q.value = 1;
        a.gain.value = 5;
        const b = c.createBiquadFilter();
        b.type = "peaking";
        b.frequency.value = 1100;
        b.Q.value = 1;
        b.gain.value = 3;
        return input.connect(a).connect(b);
      };
      const build = (c: AudioContext): Nodes => {
        // carries far (it is the one threat the player must hear coming), and mostly dry so it can be placed by ear
        const out = panner(c, 0, 0, 0, 6, 0.8, SHADOW_SPACE.WET_SCALE);
        const level = c.createGain();
        level.gain.value = 0;
        level.connect(out);
        const noise = c.createBufferSource();
        noise.buffer = noiseBuffer(c);
        noise.loop = true;
        // the rumble
        const rumbleFilter = c.createBiquadFilter();
        rumbleFilter.type = "lowpass";
        rumbleFilter.frequency.value = 180;
        const rumbleGain = c.createGain();
        rumbleGain.gain.value = SHADOW_SPACE.RUMBLE;
        noise.connect(rumbleFilter).connect(rumbleGain).connect(level);
        // the hiss
        const chest = c.createBiquadFilter();
        chest.type = "highpass";
        chest.frequency.value = 150;
        chest.Q.value = 0.5;
        const mouth = c.createBiquadFilter();
        mouth.type = "lowpass";
        mouth.Q.value = 0.3;
        mouth.frequency.value = 1500;
        const breath = c.createGain();
        breath.gain.value = 0.0001;
        uh(c, noise.connect(chest).connect(mouth)).connect(breath).connect(level);
        // the grunt: a low voice, rough, softened and shaped like the hiss
        const throat = c.createOscillator();
        throat.type = "sawtooth";
        throat.frequency.value = 100;
        const throat2 = c.createOscillator();
        throat2.type = "sawtooth";
        throat2.frequency.value = 100 * THROAT_DETUNE;
        const voice = c.createBiquadFilter();
        voice.type = "lowpass";
        voice.frequency.value = 1400;
        voice.Q.value = 0.4;
        throat.connect(voice);
        throat2.connect(voice);
        const grunt = c.createGain();
        grunt.gain.value = 0.0001;
        uh(c, voice).connect(grunt).connect(level);
        for (const n of [noise, throat, throat2]) n.start();
        return { out, level, rumbleGain, rumbleFilter, breath, mouth, grunt, throat, throat2, sources: [noise, throat, throat2] };
      };
      /** Stops what is planned from `t` on, holding the value there (no jump). */
      const hold = (p: AudioParam, t: number) => {
        if (typeof p.cancelAndHoldAtTime === "function") p.cancelAndHoldAtTime(t);
        else p.cancelScheduledValues(t);
      };
      const breathe = (n: Nodes, t0: number, b: BreathShape) => {
        const te = t0 + b.inhale + b.hold; // the out-breath starts
        const tEnd = te + b.exhale;
        for (const p of [n.breath.gain, n.grunt.gain, n.mouth.frequency, n.throat.frequency, n.throat2.frequency]) p.cancelScheduledValues(t0);
        // in: the hiss rises, holds, and fades
        n.breath.gain.setValueAtTime(0.0001, t0);
        n.breath.gain.linearRampToValueAtTime(b.inLevel, t0 + b.inhale * 0.3);
        n.breath.gain.setValueAtTime(b.inLevel, t0 + b.inhale * 0.7);
        n.breath.gain.linearRampToValueAtTime(0.0001, t0 + b.inhale);
        n.mouth.frequency.setValueAtTime(b.inBright, t0);
        n.grunt.gain.setValueAtTime(0.0001, t0);
        // out: a grunt on the push, then the hiss tails off, darker
        n.breath.gain.setValueAtTime(0.0001, te);
        n.breath.gain.linearRampToValueAtTime(b.outLevel, te + 0.06);
        n.breath.gain.exponentialRampToValueAtTime(0.0001, tEnd);
        n.mouth.frequency.setValueAtTime(b.outBright, te);
        n.mouth.frequency.exponentialRampToValueAtTime(b.outBright * 0.7, tEnd);
        n.grunt.gain.setValueAtTime(0.0001, te);
        n.grunt.gain.linearRampToValueAtTime(b.grunt, te + 0.03);
        n.grunt.gain.exponentialRampToValueAtTime(0.0001, te + b.gruntTime);
        n.throat.frequency.setValueAtTime(b.gruntFrom, te);
        n.throat.frequency.exponentialRampToValueAtTime(b.gruntTo, te + b.gruntTime);
        n.throat2.frequency.setValueAtTime(b.gruntFrom * THROAT_DETUNE, te);
        n.throat2.frequency.exponentialRampToValueAtTime(b.gruntTo * THROAT_DETUNE, te + b.gruntTime);
      };
      return {
        update(x, y, z, lvl, m) {
          const c = ready();
          if (!c) return;
          const now = c.currentTime;
          if (!nodes) {
            nodes = build(c);
            nextAt = now + 0.5;
          }
          const n = nodes;
          place(c, n.out, x, y, z);
          n.level.gain.setTargetAtTime(lvl, now, 0.4);
          const hunting = m === "hunting";
          n.rumbleGain.gain.setTargetAtTime(hunting ? SHADOW_SPACE.RUMBLE_HUNTING : SHADOW_SPACE.RUMBLE, now, 0.4);
          n.rumbleFilter.frequency.setTargetAtTime(hunting ? 320 : 180, now, 0.6);
          if (m !== mood) {
            // more urgent and the next breath is far off: cut this one short and breathe now
            if (cutShort(nextAt - now, m)) {
              for (const p of [n.breath.gain, n.grunt.gain]) {
                hold(p, now);
                p.linearRampToValueAtTime(0.0001, now + 0.08);
              }
              nextAt = now + 0.1;
            }
            mood = m;
          }
          if (now >= nextAt - 0.15) {
            const t0 = Math.max(nextAt, now + 0.02);
            const b = nextBreath(mood);
            breathe(n, t0, b);
            nextAt = t0 + b.period;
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
          // the duck comes in at DUCK_IN and goes back at DUCK_OUT
          const wantDuck = duckLevel(presence, hunting);
          const kd = dt > 0 ? 1 - Math.exp(-dt / (wantDuck < duck ? MUSIC.DUCK_IN : MUSIC.DUCK_OUT)) : 0;
          duck += (wantDuck - duck) * kd;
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
