export function getDistantFootstepPan(playerX: number, playerZ: number, cameraYaw: number, sourceX: number, sourceZ: number): number {
  if (![playerX, playerZ, cameraYaw, sourceX, sourceZ].every(Number.isFinite)) return 0;
  const dx = sourceX - playerX;
  const dz = sourceZ - playerZ;
  if (Math.hypot(dx, dz) < 0.001) return 0;
  const relativeBearing = Math.atan2(dx, -dz) - cameraYaw;
  return Math.max(-0.9, Math.min(0.9, Math.sin(relativeBearing) * 0.9));
}

export function getDistantFootstepDelay(randomValue: number, first = false): number {
  const value = Number.isFinite(randomValue) ? Math.max(0, Math.min(1, randomValue)) : 0.5;
  return first ? 5200 + value * 4200 : 16000 + value * 10000;
}

export function getRoomReturnAudioProfile(returnCount: number): { frequencyOffset: number; pan: number } {
  const count = Number.isFinite(returnCount) ? Math.max(0, Math.min(8, Math.floor(returnCount))) : 0;
  return { frequencyOffset: count * 0.22, pan: count * 0.0225 };
}

export function createGameAudio() {
  let context: AudioContext | null = null;
  let enabled = true;
  let ambientGain: GainNode | null = null;
  let ambientOscillator: OscillatorNode | null = null;
  let ambientSecondOscillator: OscillatorNode | null = null;
  let ambientPresenceOscillator: OscillatorNode | null = null;
  let ambientLfo: OscillatorNode | null = null;
  let ambientPanner: StereoPannerNode | null = null;
  let roomReturnLevel = 0;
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
      ambientSecondOscillator = context.createOscillator();
      ambientPresenceOscillator = context.createOscillator();
      ambientLfo = context.createOscillator();
      ambientGain = context.createGain();
      ambientPanner = context.createStereoPanner();
      const returnProfile = getRoomReturnAudioProfile(roomReturnLevel);
      const lowpass = context.createBiquadFilter();
      const secondGain = context.createGain();
      const presenceGain = context.createGain();
      const lfoDepth = context.createGain();
      ambientOscillator.type = 'sine';
      ambientOscillator.frequency.setValueAtTime(72, now);
      ambientSecondOscillator.type = 'triangle';
      ambientSecondOscillator.frequency.setValueAtTime(73.5, now);
      ambientPresenceOscillator.type = 'sine';
      ambientPresenceOscillator.frequency.setValueAtTime(147, now);
      if (returnProfile.frequencyOffset > 0) {
        ambientOscillator.frequency.setTargetAtTime(72 + returnProfile.frequencyOffset, now, 0.01);
        ambientSecondOscillator.frequency.setTargetAtTime(73.5 + returnProfile.frequencyOffset * 1.08, now, 0.01);
        ambientPresenceOscillator.frequency.setTargetAtTime(147 + returnProfile.frequencyOffset * 1.6, now, 0.01);
      }
      ambientLfo.type = 'sine';
      ambientLfo.frequency.setValueAtTime(0.11, now);
      lfoDepth.gain.setValueAtTime(0.42, now);
      ambientLfo.connect(lfoDepth);
      lfoDepth.connect(ambientOscillator.frequency);
      secondGain.gain.setValueAtTime(0.28, now);
      presenceGain.gain.setValueAtTime(0.22, now);
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(185, now);
      ambientGain.gain.setValueAtTime(0.0001, now);
      ambientGain.gain.exponentialRampToValueAtTime(0.018, now + 1.1);
      ambientOscillator.connect(lowpass);
      ambientSecondOscillator.connect(secondGain);
      ambientPresenceOscillator.connect(presenceGain);
      presenceGain.connect(lowpass);
      secondGain.connect(lowpass);
      lowpass.connect(ambientPanner);
      ambientPanner.pan.setValueAtTime(returnProfile.pan, now);
      ambientPanner.connect(ambientGain);
      ambientGain.connect(context.destination);
      ambientOscillator.start(now);
      ambientSecondOscillator.start(now);
      ambientPresenceOscillator.start(now);
      ambientLfo.start(now);
      if (!ambientEnabled) ambientGain.gain.setTargetAtTime(0.0001, now, 0.025);
    } catch {
      ambientOscillator = null;
      ambientGain = null;
    }
  }

  function setRoomReturnLevel(returnCount: number): void {
    const profile = getRoomReturnAudioProfile(returnCount);
    roomReturnLevel = Number.isFinite(returnCount) ? Math.max(0, Math.min(8, Math.floor(returnCount))) : 0;
    if (!context || !ambientOscillator || !ambientSecondOscillator || !ambientPresenceOscillator || !ambientPanner) return;
    const now = context.currentTime;
    ambientOscillator.frequency.setTargetAtTime(72 + profile.frequencyOffset, now, 1.4);
    ambientSecondOscillator.frequency.setTargetAtTime(73.5 + profile.frequencyOffset * 1.08, now, 1.6);
    ambientPresenceOscillator.frequency.setTargetAtTime(147 + profile.frequencyOffset * 1.6, now, 1.8);
    ambientPanner.pan.setTargetAtTime(profile.pan, now, 1.8);
  }

  function setAmbientEnabled(value: boolean): void {
    ambientEnabled = value;
    if (!context || !ambientGain) return;
    const now = context.currentTime;
    ambientGain.gain.cancelScheduledValues(now);
    ambientGain.gain.setTargetAtTime(value ? 0.018 : 0.0001, now, 0.045);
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
      gain.gain.exponentialRampToValueAtTime(0.03, now + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      oscillator.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(context.destination);
      oscillator.start(now); oscillator.stop(now + 0.22);
      oscillator.addEventListener('ended', () => { oscillator.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect(); }, { once: true });
    } catch { /* Audio is optional. */ }
  }

  function playDistantFootsteps(startPan = 0, endPan = startPan): void {
    if (!enabled || !context) return;
    try {
      const now = context.currentTime;
      const length = Math.floor(context.sampleRate * 0.38);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const fade = Math.pow(Math.max(0, 1 - i / length), 2.8);
        data[i] = (Math.random() * 2 - 1) * fade * 0.24;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(310, now);
      filter.Q.setValueAtTime(0.7, now);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.0055, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
      gain.gain.setValueAtTime(0.0001, now + 0.19);
      gain.gain.exponentialRampToValueAtTime(0.0042, now + 0.21);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      const panner = context.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, startPan)), now);
      panner.pan.linearRampToValueAtTime(Math.max(-0.9, Math.min(0.9, endPan)), now + 0.36);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(context.destination);
      source.start(now);
      source.stop(now + 0.38);
      source.addEventListener('ended', () => {
        source.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect();
      }, { once: true });
    } catch { /* Audio is optional. */ }
  }

  function playFootstepImpact(pan = 0, running = false): void {
    if (!enabled || !context) return;
    try {
      const now = context.currentTime;
      const length = Math.floor(context.sampleRate * (running ? 0.13 : 0.105));
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.6) * 0.55;
      const source = context.createBufferSource(); source.buffer = buffer;
      const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.setValueAtTime(running ? 520 : 390, now);
      const gain = context.createGain(); gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(running ? 0.018 : 0.013, now + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, now + (running ? 0.13 : 0.105));
      const panner = context.createStereoPanner(); panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      source.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(context.destination);
      source.start(now); source.stop(now + (running ? 0.14 : 0.115));
      source.addEventListener('ended', () => { source.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect(); }, { once: true });
    } catch { /* Audio is optional. */ }
  }

  function playDynamoCrank(): void {
    if (!enabled || !context) return;
    try {
      const now = context.currentTime;
      const length = Math.floor(context.sampleRate * 0.19);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(Math.max(0, Math.sin((i / length) * Math.PI * 5)), 2) * 0.38;
      const source = context.createBufferSource(); source.buffer = buffer;
      const filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.setValueAtTime(520, now); filter.Q.setValueAtTime(0.8, now);
      const gain = context.createGain(); gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(0.014, now + 0.012); gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      source.connect(filter); filter.connect(gain); gain.connect(context.destination);
      source.start(now); source.stop(now + 0.2);
      source.addEventListener('ended', () => { source.disconnect(); filter.disconnect(); gain.disconnect(); }, { once: true });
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
      gain.gain.linearRampToValueAtTime(0.04, now + 0.09);
      gain.gain.setValueAtTime(0.028, now + 0.34);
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
      band.frequency.setValueAtTime(300, now);
      band.frequency.exponentialRampToValueAtTime(720, now + 0.48);
      band.frequency.exponentialRampToValueAtTime(940, now + 0.78);
      band.frequency.exponentialRampToValueAtTime(260, now + 1.3);
      band.Q.setValueAtTime(1.15, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.018, now + 0.2);
      gain.gain.setValueAtTime(0.015, now + 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      source.connect(band); band.connect(gain); gain.connect(panner); panner.connect(context.destination);
      source.start(now); source.stop(now + 1.35);
      source.addEventListener('ended', () => { source.disconnect(); band.disconnect(); gain.disconnect(); panner.disconnect(); }, { once: true });
    } catch { /* Audio is optional. */ }
  }

  function playTick(strength = 1): void {
    if (!enabled || !context) return;
    const intensity = Number.isFinite(strength) ? Math.max(0, Math.min(1.5, strength)) : 1;
    const frequency = 760 + intensity * 125;
    const duration = 0.028 + intensity * 0.012;
    const peakGain = Math.min(0.044, 0.02 + intensity * 0.016);
    playTone(frequency, duration, 0, 'sine', peakGain);
  }

  function playTone(
    frequency: number,
    duration: number,
    pan = 0,
    type: OscillatorType = 'sine',
    peakGain = 0.045
  ): void {
    if (!enabled || !context || !Number.isFinite(frequency) || frequency <= 0
      || !Number.isFinite(duration) || duration <= 0) return;
    const safePeakGain = Math.max(0.0001, Math.min(0.045, Number.isFinite(peakGain) ? peakGain : 0.045));
    try {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const panner = context.createStereoPanner();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(safePeakGain, now + 0.012);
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
    resumeFromGesture, startAmbient, setAmbientEnabled, setRoomReturnLevel, playFootstepEcho, playDistantFootsteps, playFootstepImpact, playDynamoCrank, playDoorCreak, playWhisperCue, playTick, playTone,
    setEnabled: (value: boolean) => { enabled = value; },
    getEnabled: () => enabled,
    getAmbientEnabled: () => ambientEnabled
  };
}
