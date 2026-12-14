export function createGameAudio() {
  let context: AudioContext | null = null;
  let enabled = true;

  function resumeFromGesture(): void {
    try {
      if (!context) {
        if (!window.AudioContext) return;
        context = new window.AudioContext();
      }
      if (context.state === 'suspended') void context.resume().catch(() => undefined);
    } catch {
      context = null;
    }
  }

  function playTone(frequency: number, duration: number, pan = 0, type: OscillatorType = 'sine'): void {
    if (!enabled || !context || !Number.isFinite(frequency) || frequency <= 0
      || !Number.isFinite(duration) || duration <= 0) return;
    try {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const panner = context.createStereoPanner();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      oscillator.connect(gain);
      gain.connect(panner);
      panner.connect(context.destination);
      oscillator.addEventListener('ended', () => {
        oscillator.disconnect(); gain.disconnect(); panner.disconnect();
      }, { once: true });
      oscillator.start(now);
      oscillator.stop(now + duration + 0.02);
    } catch {
      // Audio failures are non-fatal and must never stop gameplay.
    }
  }
  return { resumeFromGesture, playTone, setEnabled: (value: boolean) => { enabled = value; } };
}
