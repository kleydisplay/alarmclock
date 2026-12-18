let sharedAudioCtx: AudioContext | null = null;
let activeInterval: number | null = null;
let activeGain: GainNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
  }
  return sharedAudioCtx;
}

export async function unlockAudioContext(): Promise<void> {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Ignore if gesture wasn't sufficient
    }
  }
}

export function startBackupAlarmTone(gradual: boolean): void {
  stopBackupAlarmTone();
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const master = ctx.createGain();
  master.gain.setValueAtTime(gradual ? 0.02 : 0.28, ctx.currentTime);
  if (gradual) {
    master.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 12);
  }
  master.connect(ctx.destination);
  activeGain = master;

  const playPulse = () => {
    if (!sharedAudioCtx || !activeGain) return;
    const now = sharedAudioCtx.currentTime;
    const freqs = [523.25, 659.25, 783.99]; // C5-E5-G5 warm chime

    freqs.forEach((freq, idx) => {
      if (!sharedAudioCtx || !activeGain) return;
      const osc = sharedAudioCtx.createOscillator();
      const env = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      env.gain.setValueAtTime(0.0001, now + idx * 0.14);
      env.gain.exponentialRampToValueAtTime(0.35, now + idx * 0.14 + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.55);

      osc.connect(env);
      env.connect(activeGain);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.6);
    });
  };

  playPulse();
  activeInterval = window.setInterval(playPulse, 2200);
}

export function stopBackupAlarmTone(): void {
  if (activeInterval !== null) {
    window.clearInterval(activeInterval);
    activeInterval = null;
  }
  if (activeGain) {
    try {
      activeGain.disconnect();
    } catch {
      // ignore
    }
    activeGain = null;
  }
}
