// Embedded KilledByAPixel ZzFX micro-engine with tunable SFX presets (zero external deps)

const zzfxV = 0.3;    // Base ZzFX master volume
const zzfxR = 44100;  // Default sample rate (Hz)
let zzfxX = null;     // Lazily created AudioContext
let masterGain = null; // Master GainNode for clean mute/unmute
let isMuted = false;  // Current mute state

// Top-level ZzFX sound parameter arrays (paste directly from ZzFX Sound Designer)
// Order: [volume, randomness, frequency, attack, sustain, release, shape, shapeCurve,
//         slide, deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise, modulation,
//         bitCrush, delay, sustainVolume, decay, tremolo, filter]
const SFX_PRESETS = {
  button: [1.1, , 340, .01, .02, .04, 1, 1.6, , , , , , .1, , .05, , .7, .02],
  score:  [1.2, , 587, .01, .06, .16, 1, 1.4, , , 294, .04, .03, , , , .08, .75, .04],
  hit:    [1.4, , 140, .01, .08, .22, 3, 2.2, -6, , , , , .9, 12, .3, , .6, .06],
  win:    [1.3, , 523, .02, .18, .35, 1, 1.2, , , 261, .07, .06, , , , .12, .8, .08],
};

// Lazily initializes and resumes AudioContext plus the master mute GainNode
function ensureAudio() {
  if (!zzfxX) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    zzfxX = new AudioCtor();
    masterGain = zzfxX.createGain();
    masterGain.gain.value = isMuted ? 0 : 1;
    masterGain.connect(zzfxX.destination);
  }
  if (zzfxX.state === 'suspended') {
    zzfxX.resume().catch(() => {});
  }
  return zzfxX;
}

// Plays one or more mono sample arrays through the Web Audio masterGain node
function zzfxP(...samples) {
  const ctx = ensureAudio();
  if (!ctx) return null;
  const buffer = ctx.createBuffer(samples.length, samples[0].length, zzfxR);
  samples.forEach((channelData, i) => buffer.getChannelData(i).set(channelData));
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(masterGain);
  source.start();
  return source;
}

// Computes normalized RBJ biquad filter coefficients (filter > 0 lowpass, < 0 highpass)
function getFilterCoeffs(filter, sampleRate) {
  const w = (Math.PI * 2 * Math.abs(filter) * 2) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / 4; // Q = 2
  const a0 = 1 + alpha;
  const isLP = filter > 0;
  const b0 = ((isLP ? 1 - cos : 1 + cos) / 2) / a0;
  return {
    b0,
    b1: (isLP ? 1 - cos : -(1 + cos)) / a0,
    b2: b0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  };
}

// Computes the raw oscillator sample for the selected ZzFX waveform shape (0-4)
function sampleShape(t, shape) {
  const PI2 = Math.PI * 2;
  if (shape === 1) return 1 - 4 * Math.abs(Math.round(t / PI2) - t / PI2); // triangle
  if (shape === 2) return 1 - ((((2 * t) / PI2) % 2) + 2) % 2;             // sawtooth
  if (shape === 3) return Math.max(Math.min(Math.tan(t), 1), -1);          // tan
  if (shape === 4) return Math.sin(t ** 3);                                // noise
  return Math.sin(t);                                                      // sine (0)
}

// Generates a ZzFX mono sample array supporting all 21 ZzFX synthesis parameters
function zzfxG(
  volume = 1, randomness = .05, frequency = 220, attack = 0, sustain = 0,
  release = .1, shape = 0, shapeCurve = 1, slide = 0, deltaSlide = 0,
  pitchJump = 0, pitchJumpTime = 0, repeatTime = 0, noise = 0, modulation = 0,
  bitCrush = 0, delay = 0, sustainVolume = 1, decay = 0, tremolo = 0, filter = 0
) {
  const PI2 = Math.PI * 2;
  const sr = zzfxR;
  let startSlide = (slide *= (500 * PI2) / sr / sr);
  let startFreq = (frequency *= ((1 + randomness * 2 * Math.random() - randomness) * PI2) / sr);
  const fCoeff = filter ? getFilterCoeffs(filter, sr) : null;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;

  attack = attack * sr + 9; // Minimum attack avoids click on start
  decay *= sr;
  sustain *= sr;
  release *= sr;
  delay *= sr;
  deltaSlide *= (500 * PI2) / sr ** 3;
  modulation *= PI2 / sr;
  pitchJump *= PI2 / sr;
  pitchJumpTime *= sr;
  repeatTime = (repeatTime * sr) | 0;
  volume *= zzfxV;

  const total = (attack + decay + sustain + release + delay) | 0;
  const crushStep = (bitCrush * 100) | 0;
  const out = new Array(total);
  let t = 0, tm = 0, c = 0, j = 1, r = 0, s = 0;

  for (let i = 0; i < total; out[i++] = s * volume) {
    if (!crushStep || !(++c % crushStep)) {
      const raw = sampleShape(t, shape);
      const env = i < attack
        ? i / attack
        : i < attack + decay
          ? 1 - ((i - attack) / decay) * (1 - sustainVolume)
          : i < attack + decay + sustain
            ? sustainVolume
            : i < total - delay
              ? (release > 0 ? ((total - i - delay) / release) * sustainVolume : 0)
              : 0;
      const trem = repeatTime ? 1 - tremolo + tremolo * Math.sin((PI2 * i) / repeatTime) : 1;
      s = trem * (raw < 0 ? -1 : 1) * (Math.abs(raw) ** shapeCurve) * env;

      if (delay && volume) {
        const echo = delay > i ? 0 : ((i < total - delay ? 1 : (total - i) / delay) * out[(i - delay) | 0]) / volume;
        s = (s + echo) / 2;
      }
      if (fCoeff) {
        const filtered = fCoeff.b0 * s + fCoeff.b1 * x1 + fCoeff.b2 * x2 - fCoeff.a1 * y1 - fCoeff.a2 * y2;
        x2 = x1; x1 = s; y2 = y1; y1 = filtered; s = filtered;
      }
    }

    const freqMod = (frequency += slide += deltaSlide) * Math.cos(modulation * tm++);
    t += freqMod + freqMod * noise * Math.sin(i ** 5);

    if (j && ++j > pitchJumpTime) {
      frequency += pitchJump;
      startFreq += pitchJump;
      j = 0;
    }
    if (repeatTime && !(++r % repeatTime)) {
      frequency = startFreq;
      slide = startSlide;
      j = j || 1;
    }
  }
  return out;
}

// Convenience wrapper that synthesizes and immediately plays a ZzFX parameter array
function zzfx(...parameters) {
  return zzfxP(zzfxG(...parameters));
}

// Toggles global mute state cleanly and returns the new muted boolean
window.toggleMute = function toggleMute() {
  isMuted = !isMuted;
  if (masterGain && zzfxX) {
    masterGain.gain.setTargetAtTime(isMuted ? 0 : 1, zzfxX.currentTime, 0.015);
  }
  return isMuted;
};

// Plays a named SFX preset from SFX_PRESETS (scales 'score' pitch slightly with combo)
window.playSFX = function playSFX(type, combo = 1) {
  if (isMuted) return;
  const preset = SFX_PRESETS[type];
  if (!preset) {
    console.warn(`Unknown SFX type: ${type}`);
    return;
  }
  const params = [...preset];
  if (type === 'score') {
    const clamped = Math.max(1, Math.min(Number(combo) || 1, 12));
    const scale = Math.pow(2, ((clamped - 1) * 1.5) / 12);
    params[2] = (params[2] != null ? params[2] : 220) * scale;
    if (params[10]) params[10] *= scale;
  }
  zzfx(...params);
};
