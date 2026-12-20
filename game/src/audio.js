// audio.js — fully synthesised sound: prop engine, wind, chimes, thumps.
// No audio files; everything is oscillators and filtered noise.
export function createAudio() {
  let ctx = null, master = null, engine = null, engineGain = null;
  let windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 640;
    engine = [ctx.createOscillator(), ctx.createOscillator()];
    engine[0].type = 'sawtooth'; engine[1].type = 'square';
    engine[0].frequency.value = 58; engine[1].frequency.value = 117;
    engine.forEach((o) => { o.connect(filter); o.start(); });
    filter.connect(engineGain); engineGain.connect(master);
    // Wind: looping noise buffer, gain follows airspeed.
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp); bp.connect(windGain); windGain.connect(master); src.start();
    return true;
  }

  function tone(freq, dur = 0.18, type = 'sine', vol = 0.22, when = 0, slide = 0) {
    if (!ensure()) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(master); osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    unlock: ensure,
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    get muted() { return muted; },
    update(throttle, knots, flying) {
      if (!ctx) return;
      const rpm = 52 + throttle * 128;
      engine[0].frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engine[1].frequency.setTargetAtTime(rpm * 2.02, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.1 : 0, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.16, knots / 900) : 0, ctx.currentTime, 0.15);
    },
    ring(streak = 1) { tone(880 + streak * 90, 0.22, 'sine', 0.24); tone(1320 + streak * 90, 0.3, 'sine', 0.16, 0.07); },
    drop() { tone(520, 0.35, 'triangle', 0.18, 0, -320); },
    delivered() { [660, 880, 1100].forEach((f, i) => tone(f, 0.24, 'triangle', 0.2, i * 0.09)); },
    thump(hard = false) { tone(hard ? 62 : 88, 0.32, 'sine', 0.4, 0, -30); },
    warning() { tone(1175, 0.12, 'square', 0.07); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.42, 'triangle', 0.22, i * 0.13)); },
    click() { tone(740, 0.07, 'triangle', 0.12); },
  };
}
