// Page-turning sound, made from filtered noise.
let audio;
function pageSound(ctx = (audio ||= new (window.AudioContext || window.webkitAudioContext)())) {
  if (ctx.state === 'suspended') ctx.resume();
  const t = ctx.currentTime + 0.01, rate = ctx.sampleRate, len = Math.floor(rate * 0.7);
  const buffer = ctx.createBuffer(1, len, rate), d = buffer.getChannelData(0);
  let rustle = 0;
  for (let i = 0; i < len; i++) {
    if (Math.random() < 0.004) rustle = 0.4 + Math.random() * 0.8;
    rustle *= 0.9965;
    d[i] = (Math.random() * 2 - 1) * (0.35 + rustle);
  }
  const layer = (type, q, freqs, gains) => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buffer; f.type = type; f.Q.value = q;
    freqs.forEach(([at, v], i) => i ? f.frequency.exponentialRampToValueAtTime(v, t + at) : f.frequency.setValueAtTime(v, t));
    gains.forEach(([at, v], i) => i ? g.gain.linearRampToValueAtTime(v, t + at) : g.gain.setValueAtTime(v, t));
    src.connect(f).connect(g).connect(ctx.destination); src.start(t); src.stop(t + 0.7);
  };
  layer('bandpass', 0.8, [[0, 1100], [0.22, 4200], [0.55, 1900]], [[0, 0], [0.07, 0.45], [0.2, 0.6], [0.36, 0.2], [0.62, 0]]);
  layer('lowpass', 0.5, [[0, 500], [0.6, 260]], [[0, 0], [0.4, 0], [0.43, 0.75], [0.58, 0]]);
}
