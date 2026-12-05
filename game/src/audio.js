// Sound from code only: a few WebAudio oscillator blips (scan tick, discovery chime, impact
// thud, flare alarm). No audio files, no network. Everything is best-effort — if the browser
// blocks audio, the game plays silent.

export function createAudio() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, seconds, type, gainValue, when) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const start = ctx.currentTime + (when || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainValue || 0.08, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.05);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    /** Short tick while the scan beam runs. */
    tick() {
      tone(880, 0.06, 'sine', 0.03);
    },
    /** Two-note chime when a discovery lands. */
    discovery() {
      tone(523, 0.16, 'sine', 0.09);
      tone(784, 0.24, 'sine', 0.09, 0.1);
    },
    /** Low thud on an asteroid hit or a flare strike. */
    thud() {
      tone(90, 0.25, 'triangle', 0.14);
    },
    /** Rising alarm when a flare warning starts. */
    alarm() {
      tone(440, 0.14, 'square', 0.05);
      tone(587, 0.14, 'square', 0.05, 0.15);
    },
    /** Small fanfare when the mission completes. */
    fanfare() {
      tone(523, 0.18, 'sine', 0.09);
      tone(659, 0.18, 'sine', 0.09, 0.14);
      tone(784, 0.34, 'sine', 0.1, 0.28);
    },
  };
}
