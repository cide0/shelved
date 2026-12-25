/*
 * Every sound of the wheel, made in the browser with Web Audio: no audio
 * files. Brought over from music-hub (public/js/sfx.js, wallet.js and
 * daily-wheel.js).
 */

let audio = null;
let audioOut = null;

/** The audio context, made on the first click - null without Web Audio. */
export function audioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  if (!audio) {
    audio = new AudioCtx();
    // A limiter, so a shower of clinks landing together never clips.
    audioOut = audio.createDynamicsCompressor();
    audioOut.threshold.value = -6;
    audioOut.ratio.value = 12;
    audioOut.attack.value = 0.001;
    audioOut.release.value = 0.05;
    audioOut.connect(audio.destination);
  }
  if (audio.state === 'suspended') {
    audio.resume();
  }
  return audio;
}

/* --------------------------------------------------- tones, noise, bells */

/** A tone from `from` to `to` Hz, striking at `peak` and dying away over `decay` s. */
function tone(ctx, at, from, to, peak, decay, type) {
  var osc = ctx.createOscillator();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + decay);
  var gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  osc.connect(gain).connect(audioOut);
  osc.start(at);
  osc.stop(at + decay + 0.02);
}

/** `length` s of noise through a `type` filter, optionally sweeping to `sweepTo` Hz. */
function noise(ctx, at, length, type, frequency, q, peak, attack, sweepTo) {
  var buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * length)), ctx.sampleRate);
  var data = buffer.getChannelData(0);
  for (var i = 0; i < data.length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  var source = ctx.createBufferSource();
  source.buffer = buffer;
  var filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, at);
  if (sweepTo) {
    filter.frequency.exponentialRampToValueAtTime(sweepTo, at + length);
  }
  filter.Q.value = q;
  var gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + (attack || 0.003));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(audioOut);
  source.start(at);
  source.stop(at + length + 0.01);
}

/** A bright chord of little bells, rising. */
function chime(ctx, at, notes, peak) {
  notes.forEach(function (frequency, index) {
    var start = at + index * 0.07;
    tone(ctx, start, frequency, frequency, peak, 1.1);
    tone(ctx, start, frequency * 2.76, frequency * 2.76, peak * 0.3, 0.5);
  });
}

/* --------------------------------------------------- the wheel's sounds */

const SOUNDS = {
  // A peg knocking the flapper.
  tick: function (ctx, at, level) {
    noise(ctx, at, 0.018, 'highpass', 2800, 0.8, 0.28 * level, 0.001);
    tone(ctx, at, 1900, 1100, 0.07 * level, 0.03, 'triangle');
  },
  // The wheel set going.
  whoosh: function (ctx, at) {
    noise(ctx, at, 0.7, 'bandpass', 300, 1.2, 0.25, 0.2, 2600);
  },
  // Nothing: the sad trombone - four notes sliding down, the last one wobbling.
  nothing: function (ctx, at) {
    [[392, 370], [370, 349], [349, 330]].forEach(function (note, index) {
      tone(ctx, at + index * 0.32, note[0], note[1], 0.2, 0.3, 'triangle');
    });
    var last = at + 0.96;
    for (var i = 0; i < 6; i += 1) {
      tone(ctx, last + i * 0.13, 330 - i * 4, 318 - i * 5, 0.19 - i * 0.02, 0.16, 'triangle');
    }
  },
  common: function (ctx, at) {
    chime(ctx, at, [784, 988, 1175, 1568], 0.06);
  },
  // A little fanfare: a rising run, then the chord rings out.
  rare: function (ctx, at) {
    tone(ctx, at, 100, 45, 0.4, 0.5);
    [523, 659, 784, 1047].forEach(function (note, index) {
      tone(ctx, at + index * 0.09, note, note, 0.08, 0.35, 'triangle');
    });
    chime(ctx, at + 0.4, [1047, 1319, 1568, 2093], 0.06);
    sparkles(ctx, at + 0.7, 8);
  },
  // Big win: a brassy ta-da, a boom, and a shower of sparkles.
  epic: function (ctx, at) {
    tone(ctx, at, 90, 35, 0.55, 0.9);
    noise(ctx, at, 0.5, 'lowpass', 600, 0.7, 0.35, 0.004);
    [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.42]].forEach(function (note) {
      tone(ctx, at + note[1], note[0], note[0], 0.1, note[1] > 0.4 ? 1.2 : 0.3, 'sawtooth');
      tone(ctx, at + note[1], note[0] * 2, note[0] * 2, 0.04, 0.4, 'triangle');
    });
    chime(ctx, at + 0.45, [1047, 1319, 1568, 2093, 2637], 0.06);
    sparkles(ctx, at + 0.8, 16);
  },
  jackpot: function (ctx, at) {
    SOUNDS.epic(ctx, at);
    // ... and again, a fourth up, with bells ringing on.
    [[698, 1.1], [880, 1.22], [1047, 1.34], [1397, 1.5]].forEach(function (note) {
      tone(ctx, at + note[1], note[0], note[0], 0.09, note[1] > 1.45 ? 1.4 : 0.3, 'sawtooth');
    });
    for (var i = 0; i < 12; i += 1) {
      var bell = [1568, 2093, 2637, 3136][i % 4];
      tone(ctx, at + 1.6 + i * 0.1, bell, bell, 0.04, 0.5);
    }
    sparkles(ctx, at + 1.6, 24);
  },
};

function sparkles(ctx, at, count) {
  for (var i = 0; i < count; i += 1) {
    var note = [3136, 3951, 4699, 5274][Math.floor(Math.random() * 4)];
    tone(ctx, at + i * 0.07 + Math.random() * 0.04, note, note, 0.02, 0.25);
  }
}

/**
 * Plays one of SOUNDS. A sound that fails is only logged, so it never
 * stops the spin it was played along with.
 */
export function play(name, level = 1) {
  const ctx = audioContext();
  if (!ctx) {
    return;
  }
  try {
    SOUNDS[name](ctx, ctx.currentTime, level);
  } catch (err) {
    console.warn(`Could not play the sound "${name}"`, err);
  }
}

/* ----------------------------------------------------------- coin clinks */

/*
 * Coins get their own bus, only the harshest top trimmed: metal needs
 * its brightness and its ring to sound like metal at all.
 */
let coinBus = null;

function coinOutput(ctx) {
  if (!coinBus) {
    coinBus = ctx.createGain();
    var trim = ctx.createBiquadFilter();
    trim.type = 'lowpass';
    trim.frequency.value = 11000;
    coinBus.connect(trim).connect(audioOut);
  }
  return coinBus;
}

/** A sine that strikes and rings out into `out`: one mode of a ringing coin. */
function ring(ctx, out, at, frequency, peak, decay) {
  var osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  var gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + 0.001);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + decay + 0.02);
}

let clickNoise = null;

/** The strike itself: a few milliseconds of hard, bright contact. */
function strikeClick(ctx, out, at, peak) {
  if (!clickNoise) {
    clickNoise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.1), ctx.sampleRate);
    var data = clickNoise.getChannelData(0);
    for (var i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  var source = ctx.createBufferSource();
  source.buffer = clickNoise;
  var filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 3500;
  var gain = ctx.createGain();
  gain.gain.setValueAtTime(peak, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.006);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, Math.random() * 0.09);
  source.stop(at + 0.01);
}

/*
 * A coin rings the way a thin metal disc does: its modes sit at these
 * uneven multiples of the lowest, and each one is really two tones a
 * hair apart (a coin is never perfectly round), which beat against each
 * other - the shimmer that makes it sound like metal. Each row:
 * [ratio, level, seconds to die away].
 */
const COIN_MODES = [
  [1, 0.05, 0.55],
  [1.73, 0.035, 0.4],
  [2.33, 0.03, 0.32],
  [3.91, 0.018, 0.2],
  [4.11, 0.016, 0.18],
];

/** One coin struck once: `base` is its lowest mode, `loud` 0-1. */
function strike(ctx, out, at, base, loud) {
  strikeClick(ctx, out, at, 0.22 * loud);
  COIN_MODES.forEach(function (mode) {
    var frequency = base * mode[0];
    // The pair a few hertz apart, beating slightly differently every coin.
    var split = 1 + 0.003 + Math.random() * 0.005;
    ring(ctx, out, at, frequency, mode[1] * loud, mode[2]);
    ring(ctx, out, at, frequency * split, mode[1] * 0.8 * loud, mode[2] * 0.9);
  });
}

/**
 * One coin dropping onto the pile: it strikes, bounces once or twice
 * - quicker and quieter each time, ringing at its own pitch - and
 * knocks a neighbour, which rings at another.
 */
function dropCoin(ctx, out, at, loud) {
  var base = 2450 + Math.random() * 950;
  strike(ctx, out, at, base, loud);
  var gap = 0.07 + Math.random() * 0.04;
  strike(ctx, out, at + gap, base, 0.45 * loud);
  if (Math.random() < 0.7) {
    strike(ctx, out, at + gap * 1.6, base, 0.2 * loud);
  }
  if (Math.random() < 0.5) {
    strike(ctx, out, at + 0.02 + Math.random() * 0.06, 2350 + Math.random() * 1250, 0.3 * loud);
  }
}

/*
 * A clink is some forty oscillators: a shower's worth of them, live, was
 * more than the audio thread could keep up with, and it stuttered. So a
 * handful are rendered once, off the page, and each landing plays one
 * back - a single node - a touch faster or slower for a pitch of its own.
 */
const CLINK_VARIANTS = 10;
// Long enough for the last bounce to ring out.
const CLINK_SECONDS = 0.8;
let clinkBank = null;
let clinkBuffers = null;
let lastVariant = -1;

/** Renders the clinks, once; resolves to them (null without offline rendering). */
function renderClinks(ctx) {
  if (!clinkBank) {
    var Offline = window.OfflineAudioContext;
    var renders = [];
    for (var i = 0; Offline && i < CLINK_VARIANTS; i += 1) {
      var offline = new Offline(1, Math.ceil(ctx.sampleRate * CLINK_SECONDS), ctx.sampleRate);
      dropCoin(offline, offline.destination, 0, 1);
      renders.push(offline.startRendering());
    }
    clinkBank = Promise.all(renders)
      .then(function (buffers) {
        clinkBuffers = buffers.length ? buffers : null;
        return clinkBuffers;
      })
      .catch(function () {
        return null;
      });
  }
  return clinkBank;
}

/** One coin landing at `at` on the audio clock, `loud` 0-1: a rendered clink, or live without them. */
function playClink(ctx, at, loud) {
  if (!clinkBuffers) {
    dropCoin(ctx, coinOutput(ctx), at, loud);
    return;
  }
  // Never the same one twice running.
  var variant = Math.floor(Math.random() * (clinkBuffers.length - 1));
  variant = variant >= lastVariant ? variant + 1 : variant;
  lastVariant = variant;
  var source = ctx.createBufferSource();
  source.buffer = clinkBuffers[variant];
  source.playbackRate.value = 0.95 + Math.random() * 0.1;
  var gain = ctx.createGain();
  gain.gain.value = loud;
  source.connect(gain).connect(coinOutput(ctx));
  source.start(at);
}

export function clink(level, delay) {
  var ctx = audioContext();
  if (!ctx) {
    return;
  }
  playClink(ctx, ctx.currentTime + (delay || 0), level === undefined ? 1 : level);
  renderClinks(ctx);
}

/** The audio clock's time for `time` on the page's clock (performance.now()), heard then. */
function audioTimeAt(ctx, time) {
  var stamp = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
  var at = stamp && stamp.performanceTime
    ? stamp.contextTime + (time - stamp.performanceTime) / 1000
    : ctx.currentTime + (time - performance.now()) / 1000;
  return Math.max(ctx.currentTime, at);
}

// Clinks closer together than this are spaced out to it: on top of each
// other they'd only sound like one coin stuttering.
const MIN_CLINK_GAP_MS = 25;

/**
 * A shower's clinks, set on the audio clock for the moment each coin
 * lands - not struck when a frame gets round to landing it, which a
 * busy frame held back and bunched up. `clinks` of them, spread evenly
 * over `landings` (page-clock times), none right on top of another.
 */
export function clinkLandings(landings, clinks, loud) {
  var ctx = audioContext();
  if (!ctx) {
    return;
  }
  var times = landings.slice().sort(function (a, b) {
    return a - b;
  });
  var picked = [];
  times.forEach(function (time, index) {
    var due = Math.floor((index + 1) * clinks / times.length) > Math.floor(index * clinks / times.length);
    if (due) {
      picked.push(picked.length ? Math.max(time, picked[picked.length - 1] + MIN_CLINK_GAP_MS) : time);
    }
  });
  // The first coin lands a second out: plenty of time to render the clinks.
  renderClinks(ctx).then(function () {
    picked.forEach(function (time) {
      playClink(ctx, audioTimeAt(ctx, time), loud);
    });
  });
}

/** Coins spilling out where they were won: a quick, soft jingle. */
export function spill(count) {
  var ctx = audioContext();
  if (!ctx) {
    return;
  }
  var taps = Math.min(6, 2 + Math.floor(count / 4));
  for (var i = 0; i < taps; i += 1) {
    var at = ctx.currentTime + i * 0.035 + Math.random() * 0.02;
    strike(ctx, coinOutput(ctx), at, 2350 + Math.random() * 1250, 0.3 + Math.random() * 0.15);
  }
}
