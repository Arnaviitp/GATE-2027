let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playNotes(
  enabled: boolean,
  notes: Array<{ freq: number; delay: number; dur?: number; gain?: number; type?: OscillatorType }>
): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const dur = n.dur ?? 0.24;
      const peak = n.gain ?? 0.1;
      osc.type = n.type ?? 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.delay);
      gainNode.gain.setValueAtTime(0.001, now + n.delay);
      gainNode.gain.exponentialRampToValueAtTime(peak, now + n.delay + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + n.delay + dur);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + dur + 0.02);
    }
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

export function playCorrectSound(enabled: boolean): void {
  // Crisp festive sleigh-bell chime (E5 -> G#5 -> B5)
  playNotes(enabled, [
    { freq: 659.25, delay: 0, dur: 0.2, gain: 0.1 },
    { freq: 830.61, delay: 0.07, dur: 0.22, gain: 0.1 },
    { freq: 987.77, delay: 0.14, dur: 0.3, gain: 0.09 },
  ]);
}

export function playStreakFanfare(enabled: boolean): void {
  // Cheerful "Jingle Bells" 6-note motif (E5-E5-E5, E5-G5-C5-D5-E5)
  playNotes(enabled, [
    { freq: 659.25, delay: 0, dur: 0.13, gain: 0.09 },
    { freq: 659.25, delay: 0.11, dur: 0.13, gain: 0.09 },
    { freq: 659.25, delay: 0.22, dur: 0.22, gain: 0.11 },
    { freq: 783.99, delay: 0.36, dur: 0.14, gain: 0.09 },
    { freq: 523.25, delay: 0.47, dur: 0.14, gain: 0.09 },
    { freq: 587.33, delay: 0.58, dur: 0.14, gain: 0.09 },
    { freq: 659.25, delay: 0.7, dur: 0.35, gain: 0.11 },
  ]);
}

export function playGiftUnwrapSound(enabled: boolean): void {
  // Magical glockenspiel sparkle arpeggio (C5 -> E5 -> G5 -> C6)
  playNotes(enabled, [
    { freq: 523.25, delay: 0, dur: 0.2, gain: 0.09 },
    { freq: 659.25, delay: 0.06, dur: 0.2, gain: 0.09 },
    { freq: 783.99, delay: 0.12, dur: 0.22, gain: 0.1 },
    { freq: 1046.5, delay: 0.19, dur: 0.38, gain: 0.11 },
  ]);
}

export function playTreeChime(enabled: boolean, pitchIndex = 0): void {
  // Pentatonic holiday bell scale so clicking different ornaments plays a melody
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
  const f = scale[Math.abs(pitchIndex) % scale.length];
  playNotes(enabled, [
    { freq: f, delay: 0, dur: 0.35, gain: 0.1 },
    { freq: f * 2, delay: 0.01, dur: 0.22, gain: 0.035 },
  ]);
}

export function playBulbClickSound(enabled: boolean, idx = 0): void {
  const scale = [659.25, 783.99, 880.0, 987.77, 1046.5];
  const f = scale[Math.abs(idx) % scale.length];
  playNotes(enabled, [{ freq: f, delay: 0, dur: 0.16, gain: 0.07 }]);
}

export function playIncorrectSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.18);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.1, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // Ignore audio errors
  }
}
