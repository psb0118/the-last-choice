export function createGameAudio() {
  let context: AudioContext | null = null;
  let enabled = true;
  let ambientGain: GainNode | null = null;
  let ambientOscillator: OscillatorNode | null = null;
  let ambientEnabled = true;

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

  function startAmbient(): void {
    resumeFromGesture();
    if (!context || ambientOscillator) return;
    try {
      const now = context.currentTime;
      ambientOscillator = context.createOscillator();
      ambientGain = context.createGain();
      const lowpass = context.createBiquadFilter();
      ambientOscillator.type = 'sine';
      ambientOscillator.frequency.setValueAtTime(72, now);
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(150, now);
      ambientGain.gain.setValueAtTime(0.0001, now);
      ambientGain.gain.exponentialRampToValueAtTime(0.006, now + 0.8);
      ambientOscillator.connect(lowpass);
      lowpass.connect(ambientGain);
      ambientGain.connect(context.destination);
      ambientOscillator.start(now);
      if (!ambientEnabled) ambientGain.gain.setTargetAtTime(0.0001, now, 0.025);
    } catch {
      ambientOscillator = null;
      ambientGain = null;
    }
  }

  function setAmbientEnabled(value: boolean): void {
    ambientEnabled = value;
    if (!context || !ambientGain) return;
    const now = context.currentTime;
    ambientGain.gain.cancelScheduledValues(now);
    ambientGain.gain.setTargetAtTime(value ? 0.006 : 0.0001, now, 0.018);
  }

  function playFootstepEcho(pan = 0): void {
    if (!enabled || !context) return;
    try {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      const panner = context.createStereoPanner();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(48, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(115, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.018, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      oscillator.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(context.destination);
      oscillator.start(now); oscillator.stop(now + 0.22);
      oscillator.addEventListener('ended', () => { oscillator.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect(); }, { once: true });
    } catch { /* Audio is optional. */ }
  }

  function playDoorCreak(pan = -0.75): void {
    if (!enabled || !context) return;
    try {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      const panner = context.createStereoPanner();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(176, now);
      oscillator.frequency.exponentialRampToValueAtTime(82, now + 0.62);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      filter.Q.setValueAtTime(2.2, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.022, now + 0.09);
      gain.gain.setValueAtTime(0.016, now + 0.34);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      oscillator.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(context.destination);
      oscillator.start(now); oscillator.stop(now + 0.75);
      oscillator.addEventListener('ended', () => {
        oscillator.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect();
      }, { once: true });
    } catch { /* Audio is optional. */ }
  }

  function playWhisperCue(pan = -0.85): void {
    if (!enabled || !context) return;
    try {
      const now = context.currentTime;
      const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 1.35), context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.22;
      const source = context.createBufferSource();
      const band = context.createBiquadFilter();
      const gain = context.createGain();
      const panner = context.createStereoPanner();
      source.buffer = buffer;
      band.type = 'bandpass';
      band.frequency.setValueAtTime(420, now);
      band.Q.setValueAtTime(0.7, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.009, now + 0.18);
      gain.gain.setValueAtTime(0.009, now + 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      source.connect(band); band.connect(gain); gain.connect(panner); panner.connect(context.destination);
      source.start(now); source.stop(now + 1.35);
      source.addEventListener('ended', () => { source.disconnect(); band.disconnect(); gain.disconnect(); panner.disconnect(); }, { once: true });
    } catch { /* Audio is optional. */ }
  }

  function playTick(strength = 1): void {
    if (!enabled || !context) return;
    playTone(880, 0.035, 0, 'sine');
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
  return {
    resumeFromGesture, startAmbient, setAmbientEnabled, playFootstepEcho, playDoorCreak, playWhisperCue, playTick, playTone,
    setEnabled: (value: boolean) => { enabled = value; },
    getEnabled: () => enabled,
    getAmbientEnabled: () => ambientEnabled
  };
}
