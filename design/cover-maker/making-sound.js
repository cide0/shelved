/* The sounds of the book making, all made from noise and simple tones. */
let audio, noise;
function setup() {
  audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume();
  if (!noise) { noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return audio.currentTime + 0.01;
}
/** Call this in the click that starts the animation, or phones stay silent. */
export function wake() { try { setup(); } catch { /* no sound on this device */ } }
const ramp = (param, points, t) => points.forEach(([at, v], i) => (i ? param.linearRampToValueAtTime(v, t + at) : param.setValueAtTime(v, t + at)));
function hiss(type, q, freqs, gains) {
  const t = setup(), src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), end = gains.at(-1)[0];
  src.buffer = noise; src.loop = true; f.type = type; f.Q.value = q; ramp(f.frequency, freqs, t); ramp(g.gain, gains, t);
  src.connect(f).connect(g).connect(audio.destination); src.start(t, Math.random()); src.stop(t + end + 0.05);
}
function tone(from, to, long, loud, wave = 'sine', wait = 0) {
  const t = setup() + wait, o = audio.createOscillator(), g = audio.createGain(); o.type = wave;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + long + 0.05);
}
const SOUNDS = {
  cut: () => hiss('bandpass', 1.6, [[0, 2200], [0.28, 3600]], [[0, 0], [0.04, 0.22], [0.24, 0.28], [0.32, 0]]),
  part: () => { tone(160, 70, 0.12, 0.25); hiss('lowpass', 0.6, [[0, 900]], [[0, 0], [0.01, 0.25], [0.12, 0]]); },
  roll: () => hiss('lowpass', 1.2, [[0, 420], [0.45, 760], [0.95, 420]], [[0, 0], [0.08, 0.4], [0.8, 0.4], [0.95, 0]]),
  stamp: () => { tone(150, 55, 0.14, 0.4); hiss('lowpass', 0.7, [[0, 1500], [0.08, 300]], [[0, 0], [0.004, 0.4], [0.1, 0]]); },
  slide: () => hiss('bandpass', 0.7, [[0, 900], [0.3, 1700], [0.5, 700]], [[0, 0], [0.12, 0.22], [0.45, 0]]),
  glue: () => hiss('bandpass', 0.9, [[0, 500], [0.13, 900], [0.26, 500], [0.4, 850]], [[0, 0], [0.07, 0.26], [0.18, 0.1], [0.28, 0.26], [0.44, 0]]),
  thud: () => { tone(110, 42, 0.26, 0.55); hiss('lowpass', 0.7, [[0, 700], [0.15, 160]], [[0, 0], [0.005, 0.45], [0.2, 0]]); },
  done: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f, 0.9, 0.11, 'triangle', i * 0.09)),
};
export function play(name) { try { SOUNDS[name](); } catch { /* no sound on this device */ } }
