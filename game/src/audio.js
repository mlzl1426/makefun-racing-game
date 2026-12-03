// Procedural sound: an engine note that follows the revs, a skid hiss while
// drifting, countdown beeps and a small finish jingle. No audio files — every
// sound is synthesised, and nothing starts until the player interacts.

export function createAudio() {
  let ctx = null;
  let engineOsc = null, engineGain = null, skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx || muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseLen = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1800;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    noise.connect(band).connect(skidGain).connect(ctx.destination);
    noise.start();
  }

  function beep(freq, seconds, gain = 0.12, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() {
      muted = !muted;
      if (ctx) { if (muted) ctx.suspend(); else ctx.resume(); }
      return muted;
    },
    get muted() { return muted; },
    engine(speedRatio, drifting, running) {
      if (!ctx || !engineOsc) return;
      const t = ctx.currentTime;
      const revs = 55 + speedRatio * 190;
      engineOsc.frequency.setTargetAtTime(revs, t, 0.05);
      engineGain.gain.setTargetAtTime(running ? 0.028 + speedRatio * 0.03 : 0, t, 0.08);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
    },
    countdown(final) { beep(final ? 880 : 440, final ? 0.4 : 0.15); },
    lap() { beep(660, 0.12); beep(990, 0.18, 0.12, 0.1); },
    scrape() { beep(140, 0.08, 0.08); },
    finish() { [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.22, 0.12, i * 0.12)); },
  };
}
