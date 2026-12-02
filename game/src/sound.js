// Tiny synthesized sounds: no audio files, just an oscillator and a gain envelope.
// The context is created on the first user gesture, so it never blocks the load.

let context = null;

function audio() {
  if (context === null) {
    try {
      const Constructor = window.AudioContext || window.webkitAudioContext;
      context = new Constructor();
    } catch {
      context = undefined;
    }
  }
  if (context && context.state === 'suspended') void context.resume();
  return context || null;
}

function blip(frequency, duration, type, volume, slideTo) {
  const ctx = audio();
  if (ctx === null) return;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
  if (slideTo !== undefined) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start();
  oscillator.stop(ctx.currentTime + duration);
}

export const sound = {
  /** Call from any gesture handler so the context exists before the game needs it. */
  unlock() { audio(); },
  flip() { blip(320, 0.09, 'square', 0.05, 640); },
  orb() { blip(880, 0.12, 'sine', 0.07, 1320); },
  riskOrb() { blip(660, 0.18, 'triangle', 0.08, 1760); },
  nearMiss() { blip(1240, 0.1, 'sine', 0.06, 1560); },
  hit() { blip(220, 0.3, 'sawtooth', 0.09, 55); },
  wave() { blip(520, 0.16, 'triangle', 0.06, 780); },
  over() { blip(330, 0.5, 'sawtooth', 0.08, 82); },
};
