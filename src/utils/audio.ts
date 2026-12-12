import type { WarningCueId } from '../core/audioCues';

interface SynthBus {
  ctx: AudioContext;
  masterGain: GainNode;
  compressor: DynamicsCompressorNode;
  ambientSend: GainNode;
}

let synthBus: SynthBus | null = null;
let noiseBuffer: AudioBuffer | null = null;

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0.85;
  return Math.max(0, Math.min(1, volume));
}

function getSynthBus(): SynthBus | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (!synthBus) {
    try {
      const ctx = new Ctx();
      const masterGain = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      const ambientSend = ctx.createGain();
      const delay = ctx.createDelay(0.25);
      const delayFilter = ctx.createBiquadFilter();
      const delayFeedback = ctx.createGain();

      // Master dynamics protection so loud arena horns never clip speakers
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.14, ctx.currentTime);

      masterGain.gain.setValueAtTime(0.85, ctx.currentTime);

      // Subtle short tatami-room acoustic tail (38ms warm reflection)
      ambientSend.gain.setValueAtTime(0.22, ctx.currentTime);
      delay.delayTime.setValueAtTime(0.038, ctx.currentTime);
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(2200, ctx.currentTime);
      delayFeedback.gain.setValueAtTime(0.18, ctx.currentTime);

      ambientSend.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(masterGain);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delay);

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      synthBus = { ctx, masterGain, compressor, ambientSend };
    } catch {
      return null;
    }
  }
  return synthBus;
}

function getStrikeNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  try {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.03));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      // Deterministic quick percussive decay envelope
      const env = Math.pow(1 - i / length, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    noiseBuffer = buffer;
    return buffer;
  } catch {
    return null;
  }
}

function prepareBus(volume: number): SynthBus | null {
  const bus = getSynthBus();
  if (!bus) return null;
  if (bus.ctx.state === 'suspended') {
    bus.ctx.resume().catch(() => {
      // Ignore autoplay errors gracefully
    });
  }
  bus.masterGain.gain.setValueAtTime(clampVolume(volume), bus.ctx.currentTime);
  return bus;
}

/**
 * Unlocks the Web Audio API context strictly after a real user gesture.
 */
export function unlockAudioOnGesture(): void {
  const bus = getSynthBus();
  if (!bus) return;
  if (bus.ctx.state === 'suspended') {
    bus.ctx.resume().catch(() => {
      // Ignore autoplay errors gracefully
    });
  }
}

/**
 * Match Start ("Hajime") synthesizer chime:
 * Ceremonial rising dojo bell triad (D5 -> A5 -> D6 shimmer) with subtle metallic
 * overtone partial (2.756x) and soft mallet transient through short room acoustics.
 */
export function playMatchStartChime(enabled: boolean, volume: number = 0.85): void {
  if (!enabled || volume <= 0) return;
  const bus = prepareBus(volume);
  if (!bus) return;
  try {
    const { ctx, masterGain, ambientSend } = bus;
    const now = ctx.currentTime;

    const strikeBell = (offset: number, freq: number, duration: number, peak: number) => {
      const t0 = now + offset;
      const fundamental = ctx.createOscillator();
      const octave = ctx.createOscillator();
      const metallic = ctx.createOscillator();

      const mainGain = ctx.createGain();
      const octGain = ctx.createGain();
      const metGain = ctx.createGain();

      fundamental.type = 'sine';
      octave.type = 'triangle';
      metallic.type = 'sine';

      fundamental.frequency.setValueAtTime(freq, t0);
      octave.frequency.setValueAtTime(freq * 2, t0);
      // Classic bronze bell upper partial ratio (~2.756) for authentic chime sparkle
      metallic.frequency.setValueAtTime(freq * 2.756, t0);

      mainGain.gain.setValueAtTime(0.0001, t0);
      mainGain.gain.exponentialRampToValueAtTime(peak, t0 + 0.009);
      mainGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      octGain.gain.setValueAtTime(0.0001, t0);
      octGain.gain.exponentialRampToValueAtTime(peak * 0.28, t0 + 0.008);
      octGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.62);

      metGain.gain.setValueAtTime(0.0001, t0);
      metGain.gain.exponentialRampToValueAtTime(peak * 0.14, t0 + 0.006);
      metGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.28);

      fundamental.connect(mainGain);
      octave.connect(octGain);
      metallic.connect(metGain);
      octGain.connect(mainGain);
      metGain.connect(mainGain);

      mainGain.connect(masterGain);
      mainGain.connect(ambientSend);

      fundamental.start(t0);
      octave.start(t0);
      metallic.start(t0);
      const stopAt = t0 + duration + 0.03;
      fundamental.stop(stopAt);
      octave.stop(stopAt);
      metallic.stop(stopAt);

      // Subtle filtered percussive mallet click on strike
      const buf = getStrikeNoiseBuffer(ctx);
      if (buf) {
        const src = ctx.createBufferSource();
        const bp = ctx.createBiquadFilter();
        const clickGain = ctx.createGain();
        src.buffer = buf;
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(freq * 3.2, t0);
        bp.Q.setValueAtTime(2.5, t0);
        clickGain.gain.setValueAtTime(peak * 0.18, t0);
        clickGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);
        src.connect(bp);
        bp.connect(clickGain);
        clickGain.connect(masterGain);
        src.start(t0);
      }
    };

    // Rising ceremonial chime: D5 -> A5 -> D6 resonant tail
    strikeBell(0, 587.33, 0.34, 0.22);
    strikeBell(0.11, 880.0, 0.44, 0.24);
    strikeBell(0.22, 1174.66, 0.52, 0.16);
  } catch {
    // Audio playback is strictly optional
  }
}

/**
 * Concise resonant chime when resuming a paused match clock.
 */
export function playMatchResumeChime(enabled: boolean, volume: number = 0.85): void {
  if (!enabled || volume <= 0) return;
  const bus = prepareBus(volume);
  if (!bus) return;
  try {
    const { ctx, masterGain, ambientSend } = bus;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oct = ctx.createOscillator();
    const gain = ctx.createGain();
    const octGain = ctx.createGain();

    osc.type = 'sine';
    oct.type = 'triangle';
    osc.frequency.setValueAtTime(783.99, now); // G5
    oct.frequency.setValueAtTime(1567.98, now); // G6

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

    octGain.gain.setValueAtTime(0.0001, now);
    octGain.gain.exponentialRampToValueAtTime(0.04, now + 0.007);
    octGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    oct.connect(octGain);
    octGain.connect(gain);
    gain.connect(masterGain);
    gain.connect(ambientSend);

    osc.start(now);
    oct.start(now);
    osc.stop(now + 0.22);
    oct.stop(now + 0.22);
  } catch {
    // Audio playback is strictly optional
  }
}

/**
 * Warning Alerts & Final 3-2-1 Countdown synthesizer:
 * - 'warning_15s' (Atoshi Baraku): crisp dual-pulse tatami alert (880 Hz + 5th harmonic).
 * - 'warning_10s' (10s Urgent): ascending high-clarity double warning (C6 -> E6).
 * - 'countdown_3s' / '2s' / '1s': precision rhythmic final countdown pips rising into 00:00.
 */
export function playWarningAlert(
  enabled: boolean,
  cue: WarningCueId = 'warning_15s',
  volume: number = 0.85
): void {
  if (!enabled || volume <= 0) return;
  const bus = prepareBus(volume);
  if (!bus) return;
  try {
    const { ctx, masterGain, ambientSend } = bus;
    const now = ctx.currentTime;

    const playAlertPulse = (
      offset: number,
      freq: number,
      duration: number,
      peak: number,
      bright: boolean
    ) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = bright ? 'triangle' : 'sine';
      harm.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      harm.frequency.setValueAtTime(freq * 1.5, t0);

      filter.type = 'peaking';
      filter.frequency.setValueAtTime(freq * 2, t0);
      filter.gain.setValueAtTime(bright ? 3.5 : 1.5, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      gain.gain.setValueAtTime(peak * 0.86, t0 + Math.max(0.02, duration - 0.024));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      osc.connect(filter);
      harm.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      gain.connect(ambientSend);

      osc.start(t0);
      harm.start(t0);
      const stopAt = t0 + duration + 0.02;
      osc.stop(stopAt);
      harm.stop(stopAt);
    };

    if (cue === 'warning_15s') {
      // Classic 15s Atoshi Baraku twin alert
      playAlertPulse(0, 880.0, 0.115, 0.18, true);
      playAlertPulse(0.16, 880.0, 0.14, 0.2, true);
    } else if (cue === 'warning_10s') {
      // Urgent 10s rising double chime (C6 -> E6)
      playAlertPulse(0, 1046.5, 0.105, 0.19, true);
      playAlertPulse(0.145, 1318.51, 0.15, 0.22, true);
    } else if (cue === 'countdown_3s') {
      playAlertPulse(0, 987.77, 0.075, 0.14, false); // B5
    } else if (cue === 'countdown_2s') {
      playAlertPulse(0, 1046.5, 0.075, 0.15, false); // C6
    } else if (cue === 'countdown_1s') {
      playAlertPulse(0, 1174.66, 0.095, 0.17, true); // D6
    }
  } catch {
    // Audio playback is strictly optional
  }
}

/**
 * Final Buzzer ("Yame") when timer hits 00:00 or match finishes:
 * Layered arena scoreboard horn with detuned brassy sawtooth unison, sub-octave body,
 * fifth resonance, and resonant lowpass sculpting through the master compressor.
 */
export function playFinalBuzzer(enabled: boolean, volume: number = 0.85): void {
  if (!enabled || volume <= 0) return;
  const bus = prepareBus(volume);
  if (!bus) return;
  try {
    const { ctx, masterGain, ambientSend } = bus;
    const now = ctx.currentTime;

    const playHornBlast = (offset: number, duration: number, baseFreq: number, peak: number) => {
      const t0 = now + offset;
      const oscMain = ctx.createOscillator();
      const oscDetune = ctx.createOscillator();
      const oscFifth = ctx.createOscillator();
      const oscSub = ctx.createOscillator();

      const lowpass = ctx.createBiquadFilter();
      const bodyBoost = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const fifthGain = ctx.createGain();
      const subGain = ctx.createGain();

      oscMain.type = 'sawtooth';
      oscDetune.type = 'sawtooth';
      oscFifth.type = 'square';
      oscSub.type = 'triangle';

      // Slight horn pitch settle on attack for realistic brassy punch
      oscMain.frequency.setValueAtTime(baseFreq * 1.015, t0);
      oscMain.frequency.exponentialRampToValueAtTime(baseFreq, t0 + 0.03);

      oscDetune.frequency.setValueAtTime(baseFreq * 1.005, t0);
      oscFifth.frequency.setValueAtTime(baseFreq * 1.498, t0);
      oscSub.frequency.setValueAtTime(baseFreq * 0.5, t0);

      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(1850, t0);
      lowpass.frequency.exponentialRampToValueAtTime(1450, t0 + duration);
      lowpass.Q.setValueAtTime(1.6, t0);

      bodyBoost.type = 'peaking';
      bodyBoost.frequency.setValueAtTime(860, t0);
      bodyBoost.Q.setValueAtTime(1.2, t0);
      bodyBoost.gain.setValueAtTime(4.0, t0);

      fifthGain.gain.setValueAtTime(0.28, t0);
      subGain.gain.setValueAtTime(0.55, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
      gain.gain.setValueAtTime(peak, t0 + Math.max(0.04, duration - 0.07));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      oscMain.connect(lowpass);
      oscDetune.connect(lowpass);
      oscFifth.connect(fifthGain);
      fifthGain.connect(lowpass);
      oscSub.connect(subGain);
      subGain.connect(lowpass);

      lowpass.connect(bodyBoost);
      bodyBoost.connect(gain);
      gain.connect(masterGain);
      gain.connect(ambientSend);

      oscMain.start(t0);
      oscDetune.start(t0);
      oscFifth.start(t0);
      oscSub.start(t0);

      const stopAt = t0 + duration + 0.03;
      oscMain.stop(stopAt);
      oscDetune.stop(stopAt);
      oscFifth.stop(stopAt);
      oscSub.stop(stopAt);
    };

    // Commanding tatami double-blast final horn (short alert + sustained final blast)
    playHornBlast(0, 0.22, 415.3, 0.2);
    playHornBlast(0.27, 0.72, 369.99, 0.25);
  } catch {
    // Audio playback is strictly optional
  }
}

export const playEndOfMatchSound = playFinalBuzzer;
