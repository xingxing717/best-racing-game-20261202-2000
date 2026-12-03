// Tiny WebAudio sound: an engine hum whose pitch follows speed, plus beeps for
// the countdown, laps and the finish. Everything is synthesised — no audio
// files, no network. Sound starts only after a user gesture (browser policy);
// in shot/auto modes it stays silent.
export function createAudio(enabled) {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;

  function ensure() {
    if (!enabled || ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineGain = ctx.createGain();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
    } catch {
      ctx = null;
    }
  }

  function beep(freq, seconds, when = 0, type = 'square', volume = 0.12) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setEngine(speedPercent, racing) {
      if (!ctx || !engineOsc || !engineGain) return;
      const target = racing ? 0.05 + speedPercent * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      engineOsc.frequency.setTargetAtTime(50 + speedPercent * 165, ctx.currentTime, 0.08);
    },
    countBeep(final) { beep(final ? 880 : 440, final ? 0.34 : 0.14, 0, 'square', 0.14); },
    lapChime() { beep(660, 0.1, 0, 'triangle', 0.12); beep(990, 0.16, 0.09, 'triangle', 0.12); },
    finishFanfare() {
      beep(523, 0.14, 0, 'triangle', 0.13);
      beep(659, 0.14, 0.13, 'triangle', 0.13);
      beep(784, 0.3, 0.26, 'triangle', 0.15);
    },
    bump() { beep(90, 0.12, 0, 'sawtooth', 0.16); },
  };
}
