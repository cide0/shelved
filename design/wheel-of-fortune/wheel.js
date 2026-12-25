/*
 * The wheel of fortune, brought over from music-hub
 * (public/js/daily-wheel.js): opened from the menu bar's wheel button, free
 * once a day, plus any respins won on it, which are kept for later. The
 * wheel itself is the button that spins it.
 *
 * The prize is drawn and booked by the store the moment the wheel is spun
 * (see store.js); the wheel is then only turned to land on it. Leaving the
 * page mid-spin therefore loses nothing.
 *
 *   startWheel(store, prizes)   once, after the page is there
 */
import { audioContext, play } from './sound.js';
import { coinSvg, drawCoin, flipWidth, fly, format, paint, prepareCoins, setBalance } from './coins.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// The coins flying up to the balance, by the amount won: [from amount,
// coins, how long they keep setting off (ms)] - more of them and for
// longer each step up, the jackpot pouring on and on.
const COIN_SHOWERS = [
  [0, 30, 900],
  [2500, 90, 2200],
  [5000, 140, 3400],
  [7500, 220, 6500],
];

// The spin: a little wind-back, then round and round, slowing down.
const WIND_UP_MS = 380;
const WIND_UP_DEGREES = 14;
const SPIN_MS = 6200;
const MIN_TURNS = 5;
// The flapper, knocked by each peg: how hard (degrees per second), the
// spring pulling it back and how much that's damped, and its furthest swing.
const FLAP_KICK = 700;
const FLAP_STIFFNESS = 520;
const FLAP_DAMPING = 38;
const FLAP_MAX = 24;
// How long a win's celebration plays, at least, by tier - the wheel can't
// be spun again until it's over and every coin has landed (fxSettled).
const WIN_SHOW_MS = { none: 2600, common: 2300, rare: 3000, epic: 5300, jackpot: 7800 };
// How long "Big win!" and "Jackpot!" stay up.
const BANNER_HOLD_MS = { epic: 4000, jackpot: 6500 };

const els = {};
let store = null;
let prizes = [];
// Each field's place, in degrees clockwise from the top.
let slices = [];
// The spins as the wheel shows them: { lastSpin, respins }.
let spins = { lastSpin: null, respins: 0 };
let rotation = 0;
let spinning = false;
// The win still playing out (a token per win); no spinning again till it's done.
let celebration = null;
let statusTimer = null;

/* -------------------------------------------------------------- helpers */

function el(tag, className, text) {
  var node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined && text !== null) {
    node.textContent = text;
  }
  return node;
}

function svg(tag, attributes, style) {
  var node = document.createElementNS(SVG_NS, tag);
  Object.keys(attributes || {}).forEach(function (name) {
    node.setAttribute(name, attributes[name]);
  });
  Object.keys(style || {}).forEach(function (name) {
    node.style[name] = style[name];
  });
  return node;
}

function reducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function wait(ms) {
  return new Promise(function (resolve) {
    window.setTimeout(resolve, ms);
  });
}

function between(min, max) {
  return min + Math.random() * (max - min);
}

function mod(value, by) {
  return ((value % by) + by) % by;
}

function centreOf(node) {
  var rect = node.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/**
 * Today as "2026-09-27", in the user's own time zone: the free spin
 * comes back at their midnight.
 */
function localDay(date) {
  var now = date || new Date();
  return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
}

/* ----------------------------------------------------------- the wheel */

/** Gives every field its place: as wide as its chance. */
function layOut() {
  const total = prizes.reduce((sum, prize) => sum + prize.chance, 0);
  let start = 0;
  slices = prizes.map(function (prize) {
    const size = prize.chance / total * 360;
    const slice = { prize, start, end: start + size, size };
    start += size;
    return slice;
  });
}

function polar(radius, degrees) {
  var theta = (degrees - 90) * Math.PI / 180;
  return { x: radius * Math.cos(theta), y: radius * Math.sin(theta) };
}

function point(p) {
  return p.x.toFixed(2) + ' ' + p.y.toFixed(2);
}

function slicePath(radius, start, end) {
  return 'M0 0 L' + point(polar(radius, start))
    + ' A' + radius + ' ' + radius + ' 0 ' + (end - start > 180 ? 1 : 0) + ' 1 ' + point(polar(radius, end)) + ' Z';
}

function gradient(defs, id, kind, attributes, stops) {
  var node = svg(kind, Object.assign({ id: id }, attributes));
  stops.forEach(function (stop) {
    node.appendChild(svg('stop', { offset: String(stop[0]) }, { stopColor: stop[1], stopOpacity: stop[2] === undefined ? '1' : String(stop[2]) }));
  });
  defs.appendChild(node);
  return node;
}

/** The coin as a little <use> of #coin-icon. */
function coinIcon(x, y, size) {
  var use = svg('use', { href: '#coin-icon', x: x, y: y, width: size, height: size });
  return use;
}

// Every label the same size, fixed rather than scaled with the fields: the
// longest name fits inside a field down to 3%.
const LABEL_SIZE = 8.2;

/*
 * A gold field's turning frame: a conic gradient - deep gold, two bright
 * glints on opposite sides - that turns once every 2.4s. SVG has no conic
 * gradients, so it's painted once onto a canvas, and that picture turns
 * about the middle of the field, clipped to it.
 */
const FRAME_STOPS = [
  [0, 'deep'], [0.18, 'gold'], [0.25, 'shine'], [0.32, 'gold'], [0.5, 'deep'],
  [0.68, 'gold'], [0.75, 'shine'], [0.82, 'gold'], [1, 'deep'],
];
const FRAME_COLORS = { deep: '--color-gold-deep', gold: '--color-gold', shine: '--color-gold-shine' };
const FRAME_TURN_S = 2.4;

function goldFrame(defs, group, slice) {
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx || typeof ctx.createConicGradient !== 'function') {
    return;
  }
  var size = 256;
  canvas.width = size;
  canvas.height = size;
  var root = getComputedStyle(document.documentElement);
  // CSS conic gradients start at the top; canvas ones at 3 o'clock.
  var conic = ctx.createConicGradient(-Math.PI / 2, size / 2, size / 2);
  FRAME_STOPS.forEach(function (stop) {
    conic.addColorStop(stop[0], root.getPropertyValue(FRAME_COLORS[stop[1]]).trim());
  });
  ctx.fillStyle = conic;
  ctx.fillRect(0, 0, size, size);

  // Turning about the middle of the slice, big enough to cover all of it.
  var centre = polar(56, (slice.start + slice.end) / 2);
  var reach = 60;
  var frame = svg('g', { 'clip-path': 'url(#wheel-gold-clip)' });
  var picture = svg('image', {
    href: canvas.toDataURL(),
    x: (centre.x - reach).toFixed(2), y: (centre.y - reach).toFixed(2),
    width: reach * 2, height: reach * 2, preserveAspectRatio: 'none',
  });
  picture.style.transformBox = 'fill-box';
  picture.style.transformOrigin = '50% 50%';
  forever(picture, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], FRAME_TURN_S * 1000);
  frame.appendChild(picture);
  group.appendChild(frame);
}

function forever(node, keyframes, ms) {
  if (typeof node.animate === 'function') {
    node.animate(keyframes, { duration: ms, iterations: Infinity });
  }
}

/** What paints the gold field: its gradients, and the function that makes its glare. */
function goldPaints(defs, golden) {
  var rim = polar(92, (golden.start + golden.end) / 2);
  var alongSlice = { gradientUnits: 'userSpaceOnUse', x1: '0', y1: '0', x2: rim.x.toFixed(2), y2: rim.y.toFixed(2) };
  gradient(defs, 'wheel-gold', 'linearGradient', alongSlice, [
    [0.2, 'var(--color-gold-deep)'], [0.4, 'var(--color-gold)'], [0.6, 'var(--color-gold-bright)'],
    [0.8, 'var(--color-gold)'], [1, 'var(--color-gold-deep)'],
  ]);
  // The frame and the glare stay inside the slice.
  var clip = svg('clipPath', { id: 'wheel-gold-clip' });
  clip.appendChild(svg('path', { d: slicePath(92, golden.start, golden.end) }));
  defs.appendChild(clip);
  gradient(defs, 'wheel-gold-glare', 'linearGradient', alongSlice, [
    [0.3, 'var(--color-gold-shine)', 0], [0.44, 'var(--color-gold-shine)', 0.85], [0.5, 'var(--color-gold-shine)', 1],
    [0.56, 'var(--color-gold-shine)', 0.85], [0.7, 'var(--color-gold-shine)', 0],
  ]);
  /*
   * The glare, carried from the middle out past the rim in `pass` of
   * every `seconds`, then off the slice for the rest: a sheet painted
   * with it, far bigger than the slice, sliding under the slice's clip
   * (the gradient moves with it).
   */
  return function (seconds, pass, reach) {
    var layer = svg('g', { 'clip-path': 'url(#wheel-gold-clip)' }, { mixBlendMode: 'screen' });
    var sheet = svg('rect', { x: -170, y: -170, width: 340, height: 340, fill: 'url(#wheel-gold-glare)' }, { stroke: 'none' });
    var from = 'translate(' + (-reach * rim.x).toFixed(2) + 'px, ' + (-reach * rim.y).toFixed(2) + 'px)';
    var to = 'translate(' + (reach * rim.x).toFixed(2) + 'px, ' + (reach * rim.y).toFixed(2) + 'px)';
    forever(sheet, [
      { transform: from, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' },
      { offset: pass, transform: to },
      { transform: to },
    ], seconds * 1000);
    layer.appendChild(sheet);
    return layer;
  };
}

/** The fields with their labels, the light over them and the pegs. */
function drawWheel() {
  var disc = els.disc;
  disc.textContent = '';
  var defs = svg('defs');
  disc.appendChild(defs);
  var golden = slices.filter(function (slice) {
    return slice.prize.fill === 'gold';
  })[0];
  // A gold field: a turning gold frame (goldFrame) under a white glare
  // that runs from the middle of the wheel out to the rim, starting and
  // ending fully off the field.
  var glare = golden ? goldPaints(defs, golden) : null;
  gradient(defs, 'wheel-shade', 'radialGradient', { cx: '0.5', cy: '0.5', r: '0.5' }, [
    [0, 'var(--color-text)', 0.16], [0.45, 'var(--color-text)', 0], [0.85, 'var(--color-black)', 0.12], [1, 'var(--color-black)', 0.4],
  ]);

  els.slices = slices.map(function (slice) {
    var prize = slice.prize;
    var group = svg('g');
    group.setAttribute('class', 'wheel__slice wheel__slice--' + prize.tier);
    var gold = prize.fill === 'gold';
    group.appendChild(svg('path', { d: slicePath(92, slice.start, slice.end) }, { fill: gold ? 'url(#wheel-gold)' : prize.fill }));
    if (gold) {
      goldFrame(defs, group, slice);
      group.appendChild(glare(1.5, 0.65, 0.7));
    }

    // The label runs along the slice's middle, reading outwards.
    var middle = (slice.start + slice.end) / 2;
    var label = svg('g', { transform: 'rotate(' + (middle - 90).toFixed(2) + ')' });
    label.setAttribute('class', 'wheel__label' + (gold ? ' wheel__label--dark' : ''));
    var size = LABEL_SIZE;
    var lines = prize.label ? [prize.label] : [format(prize.coins)];
    var end = prize.coins ? 74 : 86;
    lines.forEach(function (line, index) {
      var text = svg('text', {
        x: end, y: ((index - (lines.length - 1) / 2) * size * 1.05).toFixed(2),
        'text-anchor': 'end', 'dominant-baseline': 'central', 'font-size': size.toFixed(1),
      });
      text.textContent = line;
      label.appendChild(text);
    });
    if (prize.coins) {
      label.appendChild(coinIcon(76, -5.5, 11));
    }
    group.appendChild(label);
    disc.appendChild(group);
    return group;
  });

  disc.appendChild(svg('circle', { cx: 0, cy: 0, r: 92, fill: 'url(#wheel-shade)' }, { pointerEvents: 'none' }));

  // A peg at every boundary between two prizes.
  var pegs = svg('g');
  pegs.setAttribute('class', 'wheel__pegs');
  slices.forEach(function (slice) {
    var at = polar(90, slice.start);
    pegs.appendChild(svg('circle', { cx: at.x.toFixed(2), cy: at.y.toFixed(2), r: 2.1 }));
  });
  disc.appendChild(pegs);
}

/** The dark purple rim around it. */
function drawFrame() {
  els.frame.appendChild(svg('circle', { cx: 0, cy: 0, r: 95.5, fill: 'none', 'stroke-width': 8 }, { stroke: 'color-mix(in srgb, var(--color-purple-950) 50%, var(--color-purple-900))' }));
  els.frame.appendChild(svg('circle', { cx: 0, cy: 0, r: 91.8, fill: 'none', 'stroke-width': 1 }, { stroke: 'var(--color-purple-900)' }));
}

function setRotation(degrees) {
  rotation = degrees;
  els.disc.style.transform = 'rotate(' + degrees.toFixed(3) + 'deg)';
  els.glow.style.transform = els.disc.style.transform;
}

function sliceAt(degrees) {
  var at = mod(degrees, 360);
  for (var i = 0; i < slices.length; i += 1) {
    if (at >= slices[i].start && at < slices[i].end) {
      return i;
    }
  }
  return slices.length - 1;
}

/**
 * Turns the wheel until `prize`'s slice stops under the pointer, at a
 * random spot inside it, clear of the edges. Each edge knocks the
 * flapper aside - and ticks - as it passes. Resolves once it stands still.
 */
function spinTo(prize) {
  var slice = slices.filter(function (entry) {
    return entry.prize === prize;
  })[0];
  var margin = Math.min(2.5, slice.size * 0.2);
  var landing = slice.start + margin + Math.random() * (slice.size - 2 * margin);
  // The wheel at rotation R has the point at angle a under the pointer
  // when R + a is a whole number of turns.
  var from = rotation;
  var turns = MIN_TURNS + Math.floor(Math.random() * 2);
  var to = from + turns * 360 + mod(-(from + landing), 360);

  if (reducedMotion()) {
    setRotation(to);
    return wait(350);
  }

  play('whoosh');
  var windFrom = from - WIND_UP_DEGREES;
  var lastSlice = sliceAt(-from);
  var lastTick = 0;
  // The flapper's swing, in degrees, and how fast it's swinging.
  var flap = 0;
  var flapSpeed = 0;
  var previous = null;

  return new Promise(function (resolve) {
    var start = null;
    function frame(now) {
      start = start === null ? now : start;
      var elapsed = now - start;
      var dt = previous === null ? 16 : now - previous;
      previous = now;
      var angle;
      if (elapsed < WIND_UP_MS) {
        var w = elapsed / WIND_UP_MS;
        angle = from - WIND_UP_DEGREES * (0.5 - 0.5 * Math.cos(Math.PI * w));
      } else {
        var t = Math.min(1, (elapsed - WIND_UP_MS) / SPIN_MS);
        angle = windFrom + (to - windFrom) * (1 - Math.pow(1 - t, 4));
      }
      setRotation(angle);

      // A peg went past: tick, and knock the flapper (at most once a frame).
      var current = sliceAt(-angle);
      if (current !== lastSlice) {
        lastSlice = current;
        flapSpeed = Math.min(flapSpeed + FLAP_KICK, FLAP_KICK * 1.2);
        if (now - lastTick > 28) {
          lastTick = now;
          play('tick');
        }
      }
      // A spring pulls it back, a little underdamped: it swings aside
      // smoothly, then settles with the slightest bounce - in small
      // steps, so a slow frame can't make it jump.
      var remaining = Math.min(dt, 64) / 1000;
      while (remaining > 0) {
        var step = Math.min(remaining, 0.004);
        flapSpeed += (-FLAP_STIFFNESS * flap - FLAP_DAMPING * flapSpeed) * step;
        flap += flapSpeed * step;
        remaining -= step;
      }
      // Drawn through a soft limit: the swing eases into FLAP_MAX instead
      // of hitting it, so pegs coming thick and fast don't pin it there
      // juddering.
      var shown = FLAP_MAX * Math.tanh(flap / FLAP_MAX);
      els.pointer.style.transform = 'rotate(' + (-shown).toFixed(2) + 'deg)';

      if (elapsed < WIND_UP_MS + SPIN_MS || Math.abs(flap) > 0.2 || Math.abs(flapSpeed) > 4) {
        window.requestAnimationFrame(frame);
      } else {
        els.pointer.style.transform = '';
        resolve();
      }
    }
    window.requestAnimationFrame(frame);
  });
}

/** The won slice lit up, the others dimmed. */
function highlight(prize) {
  els.slices.forEach(function (group, index) {
    var won = slices[index].prize === prize;
    group.classList.toggle('wheel__slice--won', won);
    group.classList.toggle('wheel__slice--dim', !won);
    if (won) {
      els.glowSlice.setAttribute('d', slicePath(92, slices[index].start, slices[index].end));
    }
  });
  els.glow.classList.add('wheel__glow--on');
}

function clearHighlight() {
  els.slices.forEach(function (group) {
    group.classList.remove('wheel__slice--won', 'wheel__slice--dim');
  });
  els.glow.classList.remove('wheel__glow--on');
}

/* -------------------------------------------------------- celebrations */

/*
 * Confetti and raining coins go in a layer over everything - a popover,
 * shown over the open dialog - so they fly across the whole screen, not
 * just the dialog. Without popovers, inside the dialog.
 */
let overlay = null;

function fxLayer() {
  if (!overlay) {
    overlay = el('div', 'wheel-fx');
    overlay.setAttribute('aria-hidden', 'true');
    if (typeof overlay.showPopover === 'function') {
      overlay.setAttribute('popover', 'manual');
      document.body.appendChild(overlay);
    } else {
      overlay.classList.add('wheel-fx--inline');
      els.dialog.appendChild(overlay);
    }
  }
  if (overlay.hasAttribute('popover') && !overlay.matches(':popover-open')) {
    overlay.showPopover();
  }
  return overlay;
}

/**
 * The overlay, shown again so it's the newest thing in the top layer -
 * over the wheel, even if it was up before the wheel opened. Once when a
 * celebration starts, not for every burst: each re-show works out the
 * styles of everything in it again.
 */
function raiseFx() {
  var layer = fxLayer();
  if (layer.hasAttribute('popover')) {
    layer.hidePopover();
    layer.showPopover();
  }
  return layer;
}

/** Clears the celebration away - the won coins still on their way up fly on. */
function hideFx() {
  if (!overlay) {
    return;
  }
  clearSky();
  Array.prototype.forEach.call(overlay.querySelectorAll('.wheel-fx__flash'), function (node) {
    node.remove();
  });
  // Empty but for the (cleared) canvas: out of the way.
  if (!overlay.querySelector(':scope > :not(.wheel-fx__sky)') && overlay.hasAttribute('popover') && overlay.matches(':popover-open')) {
    overlay.hidePopover();
  }
}

/**
 * Where won coins fly (fly's `layer`): the overlay, over the open
 * wheel and its backdrop. Without popovers, the page as ever.
 */
function coinLayer() {
  if (!els.dialog.open || (overlay && !overlay.hasAttribute('popover')) || typeof HTMLElement.prototype.showPopover !== 'function') {
    return null;
  }
  return raiseFx();
}

/**
 * Resolves once everything still playing over the wheel has finished:
 * confetti, raining coins, the coins flying up to the balance, the "+500"
 * and the balance fading back down. (The coins' endless flip doesn't count.)
 */
function fxSettled() {
  if (!overlay || typeof overlay.getAnimations !== 'function') {
    return Promise.resolve();
  }
  var playing = overlay.getAnimations({ subtree: true }).filter(function (animation) {
    return animation.playState === 'running' && animation.effect && animation.effect.getComputedTiming().endTime !== Infinity;
  });
  if (!playing.length && !sky.pieces.length) {
    return Promise.resolve();
  }
  return Promise.all(playing.map(function (animation) {
    return animation.finished.catch(function () {});
  }).concat(skyClear())).then(fxSettled);
}

// Confetti colors for each tier.
const TIER_COLORS = {
  common: ['var(--color-purple-300)', 'var(--color-purple-500)', 'var(--color-gold-bright)', 'var(--color-text)'],
  rare: ['var(--color-blue)', 'var(--color-violet)', 'var(--color-pink)', 'var(--color-gold-bright)', 'var(--color-text)'],
  epic: ['var(--color-pink)', 'var(--color-gold)', 'var(--color-gold-bright)', 'var(--color-gold-shine)', 'var(--color-violet)'],
  jackpot: ['var(--color-gold)', 'var(--color-gold-bright)', 'var(--color-gold-shine)', 'var(--color-gold-deep)', 'var(--color-text)'],
};

/*
 * Confetti, sparkles and raining coins, drawn on one canvas over the whole
 * screen (.wheel-fx__sky) rather than an element each.
 */
const sky = { canvas: null, ctx: null, ratio: 1, pieces: [], frame: 0, idle: [] };
// The star sparkle's outline, 1px across - scaled to size as it's drawn.
const STAR_PATH = [[0.5, 0], [0.61, 0.39], [1, 0.5], [0.61, 0.61], [0.5, 1], [0.39, 0.61], [0, 0.5], [0.39, 0.39]];
const CONFETTI_GRAVITY = 520;

/** The canvas, on the overlay, sized to the screen. */
function skyCanvas() {
  var layer = fxLayer();
  if (!sky.canvas) {
    sky.canvas = el('canvas', 'wheel-fx__sky');
    sky.ctx = sky.canvas.getContext('2d');
  }
  if (sky.canvas.parentNode !== layer) {
    layer.insertBefore(sky.canvas, layer.firstChild);
  }
  sky.ratio = Math.min(window.devicePixelRatio || 1, 2);
  var width = Math.round(window.innerWidth * sky.ratio);
  var height = Math.round(window.innerHeight * sky.ratio);
  if (sky.canvas.width !== width || sky.canvas.height !== height) {
    sky.canvas.width = width;
    sky.canvas.height = height;
  }
  return sky.canvas;
}

/**
 * `count` pieces of confetti bursting out of `from` ({x, y}) and falling
 * away under gravity, tumbling as they go. `options.stars`: sparkles
 * rather than paper.
 */
function confetti(count, from, colors, options) {
  if (reducedMotion() || !skyCanvas().getContext) {
    return;
  }
  var power = (options && options.power) || 1;
  var now = performance.now();
  for (var i = 0; i < count; i += 1) {
    var angle = (options && options.angle !== undefined ? options.angle : -Math.PI / 2) + (Math.random() - 0.5) * ((options && options.spread) || Math.PI * 1.6);
    var speed = between(320, 820) * power;
    sky.pieces.push({
      shape: options && options.stars ? 'star' : i % 3 === 0 ? 'round' : 'strip',
      color: paint(colors[i % colors.length]),
      x: from.x,
      y: from.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      spin: between(-900, 900),
      wobble: i,
      start: now + Math.random() * 120,
      duration: between(1600, 2800),
    });
  }
  if (!sky.frame) {
    sky.frame = window.requestAnimationFrame(drawSky);
  }
}

/** One frame of every piece in the air - and the next, while any are. */
function drawSky(now) {
  var ctx = sky.ctx;
  var ratio = sky.ratio;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, sky.canvas.width, sky.canvas.height);
  sky.pieces = sky.pieces.filter(function (piece) {
    var elapsed = now - piece.start;
    if (elapsed > piece.duration) {
      return false;
    }
    if (elapsed < 0) {
      return true;
    }
    if (piece.shape === 'coin') {
      var p = elapsed / piece.duration;
      ctx.globalAlpha = 1;
      drawCoin(ctx, ratio, piece.x + piece.drift * p, -40 + (window.innerHeight + 80) * fallen(p), piece.scale, flipWidth(p * piece.flips));
      return true;
    }
    var t = elapsed / 1000;
    // Air drag slows it down, gravity pulls it down.
    var drag = (1 - Math.exp(-2.2 * t)) / 2.2;
    var x = piece.x + piece.vx * drag + Math.sin(t * 6 + piece.wobble) * 12;
    var y = piece.y + piece.vy * drag + CONFETTI_GRAVITY * t * t * 0.5;
    // Turning in the screen's plane, tumbling end over end (the flip
    // squashing it top to bottom), and fading over its last quarter.
    var turn = piece.spin * t * Math.PI / 180;
    var tumble = Math.cos(piece.spin * t * 1.7 * Math.PI / 180);
    var cos = Math.cos(turn);
    var sin = Math.sin(turn);
    var left = elapsed / piece.duration;
    ctx.globalAlpha = left > 0.75 ? (1 - left) * 4 : 1;
    ctx.fillStyle = piece.color;
    ctx.setTransform(ratio * cos, ratio * sin, -ratio * sin * tumble, ratio * cos * tumble, x * ratio, y * ratio);
    ctx.beginPath();
    if (piece.shape === 'star') {
      STAR_PATH.forEach(function (point, index) {
        ctx[index ? 'lineTo' : 'moveTo']((point[0] - 0.5) * 14, (point[1] - 0.5) * 14);
      });
    } else if (piece.shape === 'round') {
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    } else {
      ctx.rect(-4.5, -7, 9, 14);
    }
    ctx.fill();
    return true;
  });
  ctx.globalAlpha = 1;
  if (sky.pieces.length) {
    sky.frame = window.requestAnimationFrame(drawSky);
    return;
  }
  sky.frame = 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, sky.canvas.width, sky.canvas.height);
  var waiting = sky.idle;
  sky.idle = [];
  waiting.forEach(function (resolve) {
    resolve();
  });
}

/** Resolves once the last piece of confetti has fallen. */
function skyClear() {
  if (!sky.pieces.length) {
    return Promise.resolve();
  }
  return new Promise(function (resolve) {
    sky.idle.push(resolve);
  });
}

/** Every piece gone at once - a new spin. */
function clearSky() {
  sky.pieces = [];
  if (sky.frame) {
    window.cancelAnimationFrame(sky.frame);
    sky.frame = 0;
  }
  if (sky.ctx) {
    sky.ctx.setTransform(1, 0, 0, 1, 0, 0);
    sky.ctx.clearRect(0, 0, sky.canvas.width, sky.canvas.height);
  }
  var waiting = sky.idle;
  sky.idle = [];
  waiting.forEach(function (resolve) {
    resolve();
  });
}

/** Coins raining down the whole screen, flipping as they fall - on the confetti's canvas. */
function coinRain(count) {
  if (reducedMotion() || !skyCanvas().getContext) {
    return;
  }
  var now = performance.now();
  for (var i = 0; i < count; i += 1) {
    var duration = between(1300, 2300);
    sky.pieces.push({
      shape: 'coin',
      x: Math.random() * window.innerWidth,
      drift: between(-60, 60),
      scale: between(0.7, 1.5),
      flips: duration / between(260, 520),
      start: now + Math.random() * 1500,
      duration: duration,
    });
  }
  if (!sky.frame) {
    sky.frame = window.requestAnimationFrame(drawSky);
  }
}

/**
 * How far down a falling coin is, `p` of the way through its fall: the
 * old cubic-bezier(0.4, 0, 1, 1) - slow to start, then dropping fast.
 */
function fallen(p) {
  var low = 0;
  var high = 1;
  for (var i = 0; i < 14; i += 1) {
    var mid = (low + high) / 2;
    var x = 3 * (1 - mid) * (1 - mid) * mid * 0.4 + 3 * (1 - mid) * mid * mid + mid * mid * mid;
    if (x < p) {
      low = mid;
    } else {
      high = mid;
    }
  }
  var s = (low + high) / 2;
  return 3 * (1 - s) * s * s + s * s * s;
}

/** The whole screen lighting up for a moment. */
function flash(strength) {
  if (reducedMotion() || !document.body.animate) {
    return;
  }
  var layer = fxLayer();
  var light = el('span', 'wheel-fx__flash');
  layer.appendChild(light);
  light.animate([{ opacity: strength || 0.85 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' }).onfinish = light.remove.bind(light);
}

function shake(node, strength) {
  if (reducedMotion() || !node.animate) {
    return;
  }
  var s = strength || 6;
  node.animate([
    { transform: 'translate(0, 0)' },
    { transform: 'translate(' + -s + 'px, ' + s / 2 + 'px) rotate(-0.6deg)' },
    { transform: 'translate(' + s + 'px, ' + -s / 2 + 'px) rotate(0.6deg)' },
    { transform: 'translate(' + -s / 2 + 'px, ' + s / 3 + 'px)' },
    { transform: 'translate(' + s / 2 + 'px, 0)' },
    { transform: 'translate(0, 0)' },
  ], { duration: 450, easing: 'ease-out' });
}

/** "BIG WIN!" or "JACKPOT!" slamming onto the wheel. */
function banner(text, holdMs) {
  els.banner.style.setProperty('--banner-hold', holdMs + 'ms');
  // The lettering, and its hard gold shadow on a still layer of its own
  // underneath: a filter on the moving, shining text would be worked out
  // again every frame.
  els.banner.textContent = '';
  els.banner.appendChild(el('span', 'wheel__banner-shadow', text));
  els.banner.appendChild(el('span', 'wheel__banner-text', text));
  els.banner.classList.remove('wheel__banner--show');
  // Restart its animation.
  void els.banner.offsetWidth;
  els.banner.classList.add('wheel__banner--show');
}

/** What was won, under the wheel. */
function showResult(prize) {
  const line = el('span', 'wheel__result-line');
  let note = null;
  if (prize.coins) {
    line.append(coinSvg('coin'), el('span', null, `+${format(prize.coins)} coins`));
  } else if (prize.respins) {
    line.textContent = `+${prize.respins} respins!`;
    note = 'Saved for whenever you like.';
  } else {
    line.textContent = 'Nothing this time';
    note = 'Better luck next spin.';
  }
  setResult(prize.tier, line, note);
}

function setResult(tier, line, note) {
  els.result.className = `wheel__result wheel__result--${tier} wheel__result--shown`;
  els.result.replaceChildren(line);
  if (note) {
    els.result.append(el('span', 'wheel__result-note', note));
  }
}

function clearResult() {
  els.result.className = 'wheel__result';
  els.result.textContent = '';
}

/** Everything a win brings with it, by its tier. */
function celebrate(prize) {
  const tier = prize.tier;
  const from = centreOf(els.machine);
  const big = tier === 'epic' || tier === 'jackpot';
  els.dialog.dataset.win = tier;
  raiseFx();
  highlight(prize);
  showResult(prize);
  play(tier === 'none' ? 'nothing' : tier);

  if (tier === 'none') {
    els.dialog.classList.add('wheel--sad');
  } else if (tier === 'common') {
    confetti(34, from, TIER_COLORS.common, { power: 0.7 });
  } else if (tier === 'rare') {
    els.dialog.classList.add('wheel--rays');
    shake(els.machine, 4);
    confetti(90, from, TIER_COLORS.rare);
  } else if (big) {
    const jackpot = tier === 'jackpot';
    const colors = TIER_COLORS[tier];
    els.dialog.classList.add('wheel--rays');
    flash(jackpot ? 0.9 : 0.6);
    shake(els.dialog, jackpot ? 10 : 7);
    banner(jackpot ? 'Jackpot!' : 'Big win!', BANNER_HOLD_MS[tier]);
    confetti(jackpot ? 160 : 110, from, colors, { power: 1.2 });
    // Cannons from both bottom corners.
    confetti(50, { x: 0, y: window.innerHeight }, colors, { angle: -Math.PI / 3, spread: 0.7, power: 1.5 });
    confetti(50, { x: window.innerWidth, y: window.innerHeight }, colors, { angle: -Math.PI * 2 / 3, spread: 0.7, power: 1.5 });
    coinRain(jackpot ? 70 : 36);
    if (jackpot) {
      window.setTimeout(function () {
        confetti(80, from, colors, { stars: true, power: 1.1 });
      }, 900);
    }
  }
}

function resetCelebration() {
  delete els.dialog.dataset.win;
  els.dialog.classList.remove('wheel--rays', 'wheel--sad');
  els.banner.classList.remove('wheel__banner--show');
  clearHighlight();
}

/* ---------------------------------------------------------------- spin */

/** Whether today's free spin is still there. */
function freeSpin() {
  return spins.lastSpin !== localDay();
}

async function spin() {
  if (spinning || celebration || spinsLeft() < 1) {
    return;
  }
  spinning = true;
  audioContext();
  hideFx();
  resetCelebration();
  clearResult();

  let result;
  try {
    result = await store.spin(prizes);
  } catch (err) {
    console.error('Could not spin the wheel', err);
    spinning = false;
    setResult('none', el('span', 'wheel__result-line', 'That didn’t work'), 'Your spin is still there. Try again.');
    render();
    return;
  }

  const prize = prizes.find((entry) => entry.id === result.prizeId);
  // Won respins only show once the wheel has stopped.
  spins = { lastSpin: result.lastSpin, respins: result.respins - (prize.respins || 0) };
  render();
  await spinTo(prize);

  spins = { lastSpin: result.lastSpin, respins: result.respins };
  spinning = false;
  const token = {};
  celebration = token;
  celebrate(prize);
  render();
  // Coins fly straight out of the wheel's middle up to the balance.
  const landed = prize.coins ? showerCoins(prize.coins) : null;
  els.machine.focus({ preventScroll: true });
  // The wheel stays out of reach until the whole celebration has played.
  await Promise.all([wait(reducedMotion() ? 600 : WIN_SHOW_MS[prize.tier]), landed]);
  await fxSettled();
  if (celebration === token) {
    celebration = null;
    render();
  }
}

function showerCoins(amount) {
  const [, coins, launchMs] = COIN_SHOWERS.filter((step) => amount >= step[0]).pop();
  return fly(amount, { from: els.disc, coins, launchMs, layer: coinLayer() });
}

/* -------------------------------------------------------------- render */

function spinsLeft() {
  return (freeSpin() ? 1 : 0) + spins.respins;
}

/** How long until midnight, when the free spin comes back: "5h 04m 09s". */
function countdown() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const seconds = Math.max(0, Math.ceil((midnight - now) / 1000));
  const hours = Math.floor(seconds / 3600);
  const pad = (value) => String(value).padStart(2, '0');
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${hours}h ${pad(minutes)}m` : `${minutes}m`} ${pad(seconds % 60)}s`;
}

/** The menu bar's button, the count in the wheel's middle and the countdown. */
function render() {
  const free = freeSpin();
  const count = spinsLeft();
  const canSpin = !spinning && !celebration && count > 0;
  els.button.classList.toggle('wheel-button--ready', count > 0);
  els.count.textContent = String(count);
  els.countLabel.textContent = count === 1 ? 'spin' : 'spins';
  els.machine.setAttribute('aria-disabled', String(!canSpin));
  els.machine.setAttribute('aria-label', `Spin the wheel - ${count} ${count === 1 ? 'spin' : 'spins'} left`);
  // No spins left - and no win still showing on it: greyed out, out of reach.
  const empty = count < 1 && !spinning && !els.dialog.dataset.win;
  els.machine.classList.toggle('wheel__machine--empty', empty);
  els.machine.tabIndex = empty ? -1 : 0;
  els.close.disabled = spinning;
  // Until the free spin comes back, a countdown in the header.
  els.status.classList.toggle('wheel__status--off', free);
  els.timer.textContent = free ? '' : countdown();
}

/* -------------------------------------------------------- open and close */

function open() {
  if (els.dialog.open) {
    return;
  }
  resetCelebration();
  clearResult();
  render();
  els.dialog.showModal();
  // Warms up the audio on this click, so the first tick isn't lost.
  audioContext();
  if (spinsLeft() > 0) {
    els.machine.focus({ preventScroll: true });
  }
  statusTimer = window.setInterval(render, 1000);
}

/** The X, Escape and a click beside the overlay - but never mid-spin. */
function close() {
  if (!spinning) {
    els.dialog.close();
  }
}

function onClosed() {
  window.clearInterval(statusTimer);
  // The celebration went with the wheel.
  celebration = null;
  resetCelebration();
  clearResult();
  // Confetti still falling may finish; the layer goes once it's empty.
  window.setTimeout(function () {
    if (!els.dialog.open && !sky.pieces.length) {
      hideFx();
    }
  }, 3200);
  render();
  els.button.focus();
}

/* --------------------------------------------------------------- start */

/** Draws the wheel with `list`, the fields clockwise from the top. */
function setPrizes(list) {
  prizes = list;
  layOut();
  drawWheel();
  setRotation(-(slices[0].size / 2));
  render();
}

/** Reads the spins and the balance afresh from the store. */
export async function refresh() {
  const state = await store.read();
  spins = { lastSpin: state.lastSpin, respins: state.respins };
  setBalance(state.coins);
  render();
}

export function startWheel(theStore, list) {
  store = theStore;
  const names = {
    button: 'wheel-open', dialog: 'wheel-dialog', close: 'wheel-close', machine: 'wheel-machine',
    disc: 'wheel-disc', frame: 'wheel-frame', glow: 'wheel-glow', pointer: 'wheel-pointer',
    banner: 'wheel-banner', result: 'wheel-result', status: 'wheel-status', timer: 'wheel-timer',
    count: 'wheel-count', countLabel: 'wheel-count-label',
  };
  Object.keys(names).forEach(function (name) {
    els[name] = document.getElementById(names[name]);
  });
  els.glowSlice = els.glow.querySelector('path');
  // The pointer's band of light (SMIL, out of CSS's reach) stays parked with reduced motion.
  if (reducedMotion()) {
    els.pointer.querySelectorAll('animateTransform').forEach((node) => node.remove());
  }

  prepareCoins();
  drawFrame();
  setPrizes(list);

  els.button.addEventListener('click', open);
  els.close.addEventListener('click', close);
  els.machine.addEventListener('click', spin);
  els.machine.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      spin();
    }
  });
  els.dialog.addEventListener('cancel', function (event) {
    event.preventDefault();
    close();
  });
  els.dialog.addEventListener('close', onClosed);
  // A click beside the overlay: pressed and let go on the backdrop.
  let pressedBeside = false;
  const beside = function (event) {
    const box = els.dialog.getBoundingClientRect();
    return event.target === els.dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
  };
  els.dialog.addEventListener('pointerdown', function (event) {
    pressedBeside = beside(event);
  });
  els.dialog.addEventListener('click', function (event) {
    if (pressedBeside && beside(event)) {
      close();
    }
  });
  // Midnight passing: the free spin comes back.
  document.addEventListener('visibilitychange', render);
  window.setInterval(render, 60000);
  return refresh();
}
