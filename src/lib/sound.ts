let audioCtx: AudioContext | null = null;
let soundEnabled = true;

try {
  const saved = localStorage.getItem('hca_sound_enabled');
  if (saved !== null) {
    soundEnabled = saved === 'true';
  }
} catch {
  // Ignore storage restrictions
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
  try {
    localStorage.setItem('hca_sound_enabled', String(enabled));
  } catch {
    // Ignore storage restrictions
  }
}

function getContext(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  delayMs = 0
): void {
  const ctx = getContext();
  if (!ctx) return;

  const start = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, start + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationMs / 1000 + 0.02);
}

export const soundFX = {
  tap(): void {
    playTone(520, 60, 'triangle', 0.05);
  },
  run(runs: number): void {
    if (runs >= 6) {
      playTone(523.25, 110, 'triangle', 0.08, 0);
      playTone(659.25, 110, 'triangle', 0.08, 80);
      playTone(783.99, 180, 'triangle', 0.09, 160);
    } else if (runs >= 4) {
      playTone(523.25, 110, 'triangle', 0.07, 0);
      playTone(659.25, 160, 'triangle', 0.08, 85);
    } else {
      playTone(587.33, 120, 'sine', 0.06, 0);
    }
  },
  wicket(): void {
    playTone(220, 140, 'sawtooth', 0.07, 0);
    playTone(146.83, 240, 'sawtooth', 0.07, 110);
  },
  victory(): void {
    playTone(523.25, 120, 'triangle', 0.08, 0);
    playTone(659.25, 120, 'triangle', 0.08, 100);
    playTone(783.99, 120, 'triangle', 0.08, 200);
    playTone(1046.5, 280, 'triangle', 0.09, 300);
  },
};
