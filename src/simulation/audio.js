/**
 * 100% Procedural Web Audio API Sound Synthesizer (Zero External Audio Files)
 * Synthesizes cannon blast + rolling field echo, friction primer crack,
 * hollow wooden rammer thud, and elevating screw brass gear ticks.
 */

export function createCannonAudio() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playCannonBlast(chargeLb = 2.5) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const power = 0.55 + (chargeLb / 2.5) * 0.45;

    // 1. Sub-bass chest thump
    const osc = ac.createOscillator();
    const oscGain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.38);
    oscGain.gain.setValueAtTime(0.95 * power, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(oscGain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.68);

    // 2. Filtered black-powder crack + rolling field echo
    const dur = 2.1;
    const bufferSize = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.42));
    }

    const noise = ac.createBufferSource();
    noise.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 1.4);

    const nGain = ac.createGain();
    nGain.gain.setValueAtTime(0.85 * power, now);
    nGain.gain.exponentialRampToValueAtTime(0.002, now + dur);

    noise.connect(filter).connect(nGain).connect(ac.destination);
    noise.start(now);
  }

  function playRammerThud() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  function playPrimerClick() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.04);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  let lastTick = 0;
  function playScrewTick() {
    const t = performance.now();
    if (t - lastTick < 55) return;
    lastTick = t;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(gain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  return {
    playCannonBlast,
    playRammerThud,
    playPrimerClick,
    playScrewTick,
    setMuted: (val) => {
      muted = !!val;
    },
    isMuted: () => muted
  };
}
