/*
 * Coins: the coin itself, the balance in the menu bar, and won coins
 * flying up to it, counting it up as each one lands with a clink - the
 * bigger the win, the more coins fly. Brought over from music-hub
 * (public/js/wallet.js).
 *
 * Nothing is stored here. The page tells it the balance (setBalance);
 * fly() only shows coins that are in that balance already.
 */
import { clink, clinkLandings, spill } from './sound.js';

const FLY_MS = 1050;
// How long the coins of an ordinary shower keep setting off.
const MAX_LAUNCH_MS = 1800;
const MAX_FLYING_COINS = 90;
// At most this many clinks per shower; with more coins, not every one
// clinks - the ear can't count them anyway.
const MAX_CLINKS = 30;
// How much of a coin's flight is the burst out of where it was won.
const BURST_SHARE = 0.28;

// The stored balance, and the coins still in the air: the menu bar shows
// what's stored minus those until they land.
let balance = 0;
let inFlight = 0;

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function format(coins) {
  return Math.max(0, Math.round(coins)).toLocaleString('en-US');
}

/** The stored balance, whenever it changes. */
export function setBalance(coins) {
  balance = coins;
  showBalance();
}

function showBalance() {
  document.querySelectorAll('[data-coin-balance]').forEach(function (node) {
    node.textContent = format(balance - inFlight);
  });
}

/** A little hop of the balance as a coin lands in it. */
function bump() {
  if (reducedMotion()) {
    return;
  }
  Array.prototype.forEach.call(document.querySelectorAll('.coin-balance'), function (node) {
    if (node.animate) {
      // A hop at a time: a shower lands faster than one hop takes, so it
      // hops on and on while they pour in rather than piling hops up.
      if (node.coinHop && node.coinHop.playState === 'running') {
        return;
      }
      node.coinHop = node.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }],
        { duration: 220, easing: 'ease-out' },
      );
    }
  });
}

/* ------------------------------------------------------------- the coin */

/** The coin (#coin-icon in the page's sprite). */
export function coinSvg(className) {
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#coin-icon');
  svg.appendChild(use);
  return svg;
}

/** The balance's coin coins fly to: whichever balance is on screen. */
function target() {
  var candidates = document.querySelectorAll('[data-coin-target]');
  for (var i = 0; i < candidates.length; i += 1) {
    var rect = candidates[i].getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return candidates[i];
    }
  }
  return null;
}

// The balance lifted over an open dialog: { node, users }.
let lifted = null;

/**
 * Under an open dialog the menu bar's balance sits beneath the
 * backdrop, so a copy of it goes in `layer` right over the real one:
 * the coins are seen landing and counting up. Shared by showers in the
 * air at once; returns the function that lets it go again.
 */
function liftBalance(layer, coinTarget) {
  var chip = coinTarget.closest('.coin-balance');
  if (!chip) {
    return function () {};
  }
  if (!lifted) {
    var node = chip.cloneNode(true);
    node.removeAttribute('href');
    node.removeAttribute('title');
    node.setAttribute('aria-hidden', 'true');
    node.querySelector('[data-coin-target]').removeAttribute('data-coin-target');
    node.classList.add('coin-balance--lifted');
    // Kept right over the real one every frame until it's gone: the
    // number counting up widens the real balance - and on phones, where
    // it sits in the right-hand group, moves it and its coin leftwards -
    // so a copy measured once came apart from it. Its size comes unscaled
    // (offsetWidth): both hop as a coin lands (bump), each by itself, so
    // a size taken mid-hop would have the copy hop twice over.
    var follow = function () {
      var rect = chip.getBoundingClientRect();
      var width = chip.offsetWidth;
      var height = chip.offsetHeight;
      var scale = width ? rect.width / width : 1;
      node.style.left = (rect.left + rect.width / 2 - width / 2) + 'px';
      node.style.top = (rect.top + rect.height / 2 - height / 2) + 'px';
      node.style.width = width + 'px';
      node.style.height = height + 'px';
      node.style.setProperty('--lifted-coin', (coinTarget.getBoundingClientRect().width / scale) + 'px');
      if (node.isConnected) {
        window.requestAnimationFrame(follow);
      }
    };
    follow();
    layer.appendChild(node);
    window.requestAnimationFrame(follow);
    node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    lifted = { node: node, users: 0 };
  }
  var mine = lifted;
  mine.users += 1;
  return function () {
    mine.users -= 1;
    if (mine.users > 0) {
      return;
    }
    if (lifted === mine) {
      lifted = null;
    }
    mine.node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: 500, easing: 'ease-in', fill: 'forwards' })
      .onfinish = mine.node.remove.bind(mine.node);
  };
}

function centreOf(from) {
  if (from && typeof from.getBoundingClientRect === 'function') {
    var rect = from.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }
  if (from && typeof from.x === 'number') {
    return from;
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/** "+50" rising out of where the coins came from. */
function floatLabel(amount, at, layer) {
  var label = document.createElement('div');
  label.className = 'coin-float';
  label.appendChild(coinSvg('coin'));
  label.appendChild(document.createTextNode('+' + format(amount)));
  label.style.left = at.x + 'px';
  label.style.top = at.y + 'px';
  (layer || document.body).appendChild(label);
  var animation = label.animate(
    [
      { opacity: 0, transform: 'translate(-50%, -30%) scale(0.6)' },
      { opacity: 1, transform: 'translate(-50%, -90%) scale(1.1)', offset: 0.2 },
      { opacity: 1, transform: 'translate(-50%, -130%) scale(1)', offset: 0.7 },
      { opacity: 0, transform: 'translate(-50%, -170%) scale(1)' },
    ],
    { duration: 1600, easing: 'ease-out' },
  );
  animation.onfinish = function () {
    label.remove();
  };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * How wide a spinning coin shows, `turns` half-turns into its spin: full
 * face on, a sliver edge on.
 */
export function flipWidth(turns) {
  return 0.12 + 0.88 * Math.abs(Math.cos(Math.PI * turns));
}

// Palette colours as a canvas takes them: "var(--coin-bright)",
// "color-mix(...)" and the like, worked out once to rgb().
let paints = {};

export function paint(color) {
  if (!paints[color]) {
    var probe = document.createElement('span');
    probe.style.color = color;
    document.body.appendChild(probe);
    paints[color] = getComputedStyle(probe).color;
    probe.remove();
  }
  return paints[color];
}

/*
 * The coin for showers drawn on a canvas: the page's #coin-icon with a soft
 * glow round it, drawn once, big enough to stay sharp scaled up. COIN_SIZE
 * across (the coin), COIN_SPRITE_SIZE with the glow.
 */
const COIN_SIZE = 26;
const COIN_SPRITE_SIZE = 42;
const COIN_SPRITE_SCALE = 3;
let sprite = null;

function coinSprite() {
  if (sprite) {
    return sprite;
  }
  sprite = document.createElement('canvas');
  sprite.width = sprite.height = COIN_SPRITE_SIZE * COIN_SPRITE_SCALE;
  const ctx = sprite.getContext('2d');
  const centre = sprite.width / 2;
  // The glow, out to 7px past the rim.
  const glow = ctx.createRadialGradient(centre, centre, 0, centre, centre, (COIN_SIZE / 2 + 7) * COIN_SPRITE_SCALE);
  glow.addColorStop(0.35, paint('color-mix(in srgb, var(--coin-bright) 60%, transparent)'));
  glow.addColorStop(0.55, paint('color-mix(in srgb, var(--coin-bright) 22%, transparent)'));
  glow.addColorStop(0.7, paint('transparent'));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, sprite.width, sprite.height);

  // The coin itself, as a picture of the page's own: it takes a moment to load.
  const size = COIN_SIZE * COIN_SPRITE_SCALE;
  const picture = new Image(size, size);
  picture.onload = function () {
    ctx.drawImage(picture, centre - size / 2, centre - size / 2, size, size);
  };
  picture.src = coinPicture(size);
  return sprite;
}

/** #coin-icon as an address for a picture, the colors of the stylesheet written into it. */
function coinPicture(size) {
  const source = document.getElementById('coin-sprite');
  const copy = source.cloneNode(true);
  const originals = source.querySelectorAll('*');
  copy.querySelectorAll('*').forEach(function (node, index) {
    const style = getComputedStyle(originals[index]);
    ['stop-color', 'fill', 'stroke', 'stroke-width', 'opacity'].forEach(function (name) {
      node.style.setProperty(name, style.getPropertyValue(name));
    });
  });
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#coin-icon');
  copy.append(use);
  copy.setAttribute('viewBox', '0 0 24 24');
  copy.setAttribute('width', size);
  copy.setAttribute('height', size);
  return `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
}

/** Gets the flying coins ready, before the first win. */
export function prepareCoins() {
  coinSprite();
}

/**
 * Draws the coin sprite centred on `x`, `y` (page pixels) on `ctx`,
 * `scale` times its size, flipped to `width` of its face.
 */
export function drawCoin(ctx, ratio, x, y, scale, width) {
  ctx.setTransform(ratio * scale * width, 0, 0, ratio * scale, x * ratio, y * ratio);
  ctx.drawImage(coinSprite(), -COIN_SPRITE_SIZE / 2, -COIN_SPRITE_SIZE / 2, COIN_SPRITE_SIZE, COIN_SPRITE_SIZE);
}

/*
 * Coins in the air, drawn on a canvas over the page - or in earn's
 * `layer` - rather than an element each: a big shower was hundreds of
 * layers for the graphics card to put together every frame. One canvas
 * for each place they fly in, there only while coins are.
 */
let skies = [];

function skyIn(parent) {
  var sky = skies.filter(function (each) {
    return each.parent === parent;
  })[0];
  if (!sky) {
    var canvas = document.createElement('canvas');
    canvas.className = 'coin-shower';
    sky = { parent: parent, canvas: canvas, ctx: canvas.getContext('2d'), coins: [], frame: 0, ratio: 1 };
    skies.push(sky);
  }
  if (!sky.canvas.isConnected) {
    parent.appendChild(sky.canvas);
  }
  sky.ratio = Math.min(window.devicePixelRatio || 1, 2);
  var width = Math.round(window.innerWidth * sky.ratio);
  var height = Math.round(window.innerHeight * sky.ratio);
  if (sky.canvas.width !== width || sky.canvas.height !== height) {
    sky.canvas.width = width;
    sky.canvas.height = height;
  }
  return sky;
}

/** Where a coin is `t` of the way through its flight (0-1), and how big. */
function coinAt(coin, t) {
  if (t <= BURST_SHARE) {
    var u = 1 - Math.pow(1 - t / BURST_SHARE, 2);
    return { x: lerp(coin.from.x, coin.burst.x, u), y: lerp(coin.from.y, coin.burst.y, u), scale: lerp(0.3, 1.15, u) };
  }
  // Ease in: it lingers at the top of the burst, then gets pulled in.
  var v = Math.pow((t - BURST_SHARE) / (1 - BURST_SHARE), 1.7);
  var a = (1 - v) * (1 - v);
  var b = 2 * (1 - v) * v;
  var c = v * v;
  return {
    x: a * coin.burst.x + b * coin.control.x + c * coin.to.x,
    y: a * coin.burst.y + b * coin.control.y + c * coin.to.y,
    scale: lerp(1.15, 0.6, v),
  };
}

/** One frame of a sky's coins - landing any that have got there - and the next, while any fly. */
function drawCoins(sky, now) {
  var ctx = sky.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, sky.canvas.width, sky.canvas.height);
  var landing = [];
  // Each shower's goal follows its balance's coin, measured once a frame.
  sky.coins.forEach(function (coin) {
    if (coin.to.node && coin.to.at !== now) {
      coin.to.at = now;
      var rect = coin.to.node.getBoundingClientRect();
      // Gone from view meanwhile: they fly on to where it was.
      if (rect.width > 0 && rect.height > 0) {
        coin.to.x = rect.left + rect.width / 2;
        coin.to.y = rect.top + rect.height / 2;
      }
    }
  });
  sky.coins = sky.coins.filter(function (coin) {
    var elapsed = now - coin.start;
    if (elapsed >= coin.duration) {
      landing.push(coin);
      return false;
    }
    if (elapsed < 0) {
      return true;
    }
    var t = elapsed / coin.duration;
    var at = coinAt(coin, t);
    ctx.globalAlpha = t < 1 / 16 ? t * 16 : t > 0.97 ? 0.4 : 1;
    drawCoin(ctx, sky.ratio, at.x, at.y, at.scale, flipWidth(t * coin.flips));
    return true;
  });
  ctx.globalAlpha = 1;
  landing.forEach(function (coin) {
    coin.landed();
  });
  if (sky.coins.length) {
    sky.frame = window.requestAnimationFrame(function (time) {
      drawCoins(sky, time);
    });
    return;
  }
  sky.frame = 0;
  sky.canvas.remove();
}

/**
 * The way coins fly:
 * from `from` out to a random spot `reach` px away, mostly upwards, then
 * along a curve bowing to one side towards `to`.
 */
function flightPath(from, to, reach) {
  // Out and mostly up, like coins spilling from an opened chest.
  var angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
  var burst = { x: from.x + Math.cos(angle) * reach, y: from.y + Math.sin(angle) * reach };
  // The curve bows away from the straight line, to one side or the other.
  var side = Math.random() < 0.5 ? -1 : 1;
  return {
    from: from,
    burst: burst,
    control: {
      x: lerp(burst.x, to.x, 0.5) + side * (60 + Math.random() * 120),
      y: Math.min(burst.y, to.y) + (lerp(burst.y, to.y, 0.5) - Math.min(burst.y, to.y)) * 0.3,
    },
    to: to,
  };
}

/**
 * One coin's flight: a burst out to a random spot around where it was
 * won, then a curve up to the balance, speeding up as it goes, flipping
 * all the way. `showerSize` is how many fly with it. Calls `landed`
 * when it gets there; returns when that will be (performance.now()).
 */
function flyCoin(sky, from, to, delay, showerSize, landed) {
  // A bigger shower spreads wider, so it doesn't bunch into one clump.
  var path = flightPath(from, to, (45 + Math.random() * 85) * (1 + Math.min(showerSize, MAX_FLYING_COINS) / 90));
  var duration = FLY_MS + Math.random() * 250;
  var start = performance.now() + delay;
  sky.coins.push({
    from: path.from,
    burst: path.burst,
    control: path.control,
    to: to,
    start: start,
    duration: duration,
    flips: duration / (280 + Math.random() * 220),
    landed: landed,
  });
  if (!sky.frame) {
    sky.frame = window.requestAnimationFrame(function (time) {
      drawCoins(sky, time);
    });
  }
  return start + duration;
}

/**
 * Shows `amount` won coins, which are stored already, flying from `from`
 * (an element) up to the balance. `coins`: how many fly. `launchMs`: how
 * long they keep setting off, for a shower that runs longer the bigger the
 * win. `layer`: where they fly instead of the page, e.g. a popover over an
 * open dialog - the balance is then lifted up there with them. Resolves
 * once the last coin has landed.
 */
export function fly(amount, { from, coins, launchMs, layer = null }) {
  balance += amount;
  const to = target();
  if (reducedMotion() || !to) {
    showBalance();
    bump();
    clink(1);
    clink(0.6, 0.12);
    return Promise.resolve();
  }

  inFlight += amount;
  const start = centreOf(from);
  floatLabel(amount, start, layer);
  // A longer shower clinks on for longer, as thickly.
  const clinks = Math.min(coins, Math.round(MAX_CLINKS * Math.max(1, launchMs / MAX_LAUNCH_MS)));
  // A little jingle as they burst out.
  spill(coins);

  // Shared by this shower's coins, and kept on the balance's coin as it
  // moves (drawCoins): counting up widens the balance.
  const goal = centreOf(to);
  goal.node = to;
  const letGo = layer ? liftBalance(layer, to) : function () {};
  // After the lifted balance, so the coins fly in over it.
  const sky = skyIn(layer || document.body);
  // Each coin carries an equal share; the last one tops it up to the exact amount.
  const share = Math.floor(amount / coins);
  let landed = 0;
  return new Promise(function (resolve) {
    const landings = [];
    for (let i = 0; i < coins; i += 1) {
      landings.push(flyCoin(sky, start, goal, i * launchMs / coins, coins, function () {
        landed += 1;
        inFlight -= landed === coins ? amount - share * (coins - 1) : share;
        showLanding();
        if (landed === coins) {
          letGo();
          resolve();
        }
      }));
    }
    clinkLandings(landings, clinks, Math.max(0.35, 1 - clinks * 0.025));
  });
}

// A frame's landings shown at once: the count and the hop, once a frame
// however many coins came in, rather than a layout for every coin.
let landingFrame = 0;

function showLanding() {
  if (landingFrame) {
    return;
  }
  landingFrame = window.requestAnimationFrame(function () {
    landingFrame = 0;
    showBalance();
    bump();
  });
}
