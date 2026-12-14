export function createGameAudio() {
  let context: AudioContext | null = null;
  let enabled = true;

  function resumeFromGesture(): void {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
  }

  function playTone(
    frequency: number,
    duration: number,
    pan = 0,
    type: OscillatorType = 'sine'
  ): void {
    if (!enabled || !context) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const panner = context.createStereoPanner();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    oscillator.connect(gain);
    gain.connect(panner);
    panner.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function setEnabled(value: boolean): void {
    enabled = value;
  }

  return { resumeFromGesture, playTone, setEnabled };
}
