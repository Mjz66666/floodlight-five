export function createAudio() {
  let context;
  function activate() {
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      // Audio availability does not affect the match.
    }
  }
  function note(frequency, duration, delay = 0, type = 'sine', volume = .085, endFrequency = frequency) {
    const time = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, time);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + .012);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(time);
    oscillator.stop(time + duration + .015);
  }
  function play(event) {
    if (context?.state !== 'running') return;
    if (event === 'pass') note(290, .10, 0, 'triangle', .11, 115);
    if (event === 'shot') note(170, .19, 0, 'triangle', .19, 48);
    if (event === 'whistle') {
      note(1250, .18, 0, 'sine', .07, 1530);
      note(1380, .22, .20, 'triangle', .05, 1190);
    }
    if (event === 'goal') {
      [392, 494, 587, 784, 988].forEach((pitch, i) => note(pitch, .35, i * .09, 'triangle'));
      [56, 67, 79, 92].forEach((pitch, i) => note(pitch, .65, i * .025, 'sawtooth', .035, pitch * 1.4));
    }
  }
  return { activate, play };
}
