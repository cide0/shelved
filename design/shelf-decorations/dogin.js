
  // The wiener dog: sleeps in its bed on the floor in front of the shelf, gets up now and then, strolls around and can be pet.
  const DOG = /*DOGINFO*/, FLOOR = 88, LANE = 17, BACK = 34, base0 = el.firstElementChild, padWas = parseFloat(getComputedStyle(base0).paddingBottom);
  const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
  let pup = null; const STEP = 64.7, TURN = [...Array(84).keys()];
  const cell = (n, sheet, i) => { const q = DOG[sheet]; n.style.backgroundPosition = (q.cols > 1 ? i % q.cols / (q.cols - 1) * 100 : 0) + '% ' + (q.rows > 1 ? Math.floor(i / q.cols) / (q.rows - 1) * 100 : 0) + '%'; };
  const sprite = (sheet, cls) => { const q = DOG[sheet], n = document.createElement('span'); n.className = 'dg ' + cls; n.setAttribute('aria-hidden', 'true'); n.style.cssText = 'width:' + q.w + 'px;height:' + q.h + 'px;margin-left:' + -q.w / 2 + 'px;margin-bottom:' + -q.base + 'px;background-size:' + q.cols * 100 + '% ' + q.rows * 100 + '%'; return n; };
  const newPup = (d, visiting) => {
    const lay = document.createElement('div'); lay.className = 'dg-l'; el.append(lay);
    const bed = sprite('bed', 'dg-bed'), dogEl = sprite('dog', 'dg-dog'), rim = sprite('bed', 'dg-bed'), holdBed = document.createElement('button'), petBt = document.createElement('button');
    rim.style.clipPath = DOG.rim; cell(rim, 'bed', DOG.bed.at.bed); holdBed.type = petBt.type = 'button'; holdBed.className = 'dg-h'; petBt.className = 'dg-p'; holdBed.setAttribute('aria-label', 'Dog bed'); petBt.setAttribute('aria-label', 'Pet the dog'); lay.append(bed, holdBed, dogEl, rim, petBt);
    if (visiting) holdBed.style.display = 'none';
    const S = { x: d.x, dx: 0, y: 0, dir: 1, inBed: true, alive: true, petting: 0, busy: false, mood: 'sleep' }, wide = () => 1100 + PART * house().parts;
    const place = () => {
      for (const n of [bed, rim]) { n.style.left = S.x + 'px'; n.style.bottom = LANE + BACK + 'px'; } holdBed.style.left = S.x - 178 + 'px'; holdBed.style.bottom = LANE - 4 + 'px';
      dogEl.style.left = S.dx + 'px'; dogEl.style.bottom = LANE + 'px'; dogEl.style.transform = 'translateY(' + -S.y + 'px) scaleX(' + S.dir + ')'; dogEl.style.display = S.inBed ? 'none' : ''; rim.style.display = S.behind ? '' : 'none';
      petBt.style.left = (S.inBed ? S.x + 5 : S.dx) - 165 + 'px'; petBt.style.bottom = (S.inBed ? LANE + 36 : LANE - 4) + 'px'; petBt.style.height = S.inBed ? '92px' : '150px';
    };
    const inBed = (k, i) => cell(bed, 'bed', DOG.bed.at[k] + i), out4 = (k, i) => cell(dogEl, 'dog', DOG.dog.at[k] + i);
    const ok = () => S.alive && lay.isConnected, awake = async () => { while (ok() && document.hidden) await nap(700); return ok(); };
    const play = async (f, k, list, ms) => { for (const i of list) { if (!ok()) return false; f(k, i); await nap(ms); } return ok(); };
    const heart = () => {
      const h = document.createElement('span'), at4 = S.inBed ? S.x + 110 : S.dx + S.dir * 100; h.className = 'dg-heart'; h.innerHTML = svg('<path d="M12 20s-7-4.500-9-9a4.800 4.800 0 0 1 9-3.500A4.800 4.800 0 0 1 21 11c-2 4.500-9 9-9 9z" fill="currentColor" stroke="none"/>', 30);
      h.style.left = at4 + Math.random() * 56 - 28 + 'px'; h.style.bottom = LANE + (S.inBed ? 118 : 134) + Math.random() * 14 + 'px'; lay.append(h); setTimeout(() => h.remove(), calm ? 900 : 1500);
    };
    // While it is being pet, the dog looks up, wags its tail and closes its eyes.
    const cuddle = async () => {
      const f = S.inBed ? inBed : out4, k = S.inBed ? 'purr' : 'pet'; S.mood = 'pet'; lay.dataset.mood = 'pet';
      if (S.inBed) { if (S.asleep) await play(f, 'wake', [0, 1, 2, 3, 4], 70); } else await play(f, 'near', [0, 1, 2, 3], 60);
      let i = 0; while (ok() && performance.now() < S.petting) { f(k, calm ? 0 : i++ % 8); if (i % 5 === 1) heart(); await nap(75); }
      if (!S.inBed) { await play(f, 'near', [3, 2, 1, 0], 70); f('stand', 0); }
      S.mood = lay.dataset.mood = S.inBed ? 'awake' : 'walk';
    };
    const wanted = () => performance.now() < S.petting;
    const lookOut = async (ms) => { const till = performance.now() + ms; let i = 0; await play(out4, 'look', [0, 1, 2, 3], 65); while (ok() && performance.now() < till && !wanted()) { out4('idle', i++ % 8); await nap(110); } if (wanted()) await cuddle(); else { await play(out4, 'look', [3, 2, 1, 0], 65); out4('stand', 0); } };
    // The dog turns the way a real one does: the head goes first, then the body bends round while the paws step.
    const turn = async (dir) => { if (S.dir === dir) return; const sheet = (name) => { dogEl.classList.toggle('dg-turn', name === 'turn'); dogEl.style.backgroundSize = DOG[name].cols * 100 + '% ' + DOG[name].rows * 100 + '%'; }; sheet('turn'); await play((k, i) => cell(dogEl, 'turn', i), 'turn', TURN, DOG.turn.time / TURN.length); sheet('dog'); S.dir = dir; out4('stand', 0); place(); };
    // One round of steps moves the dog by STEP, so the paws stay where they are on the floor. It always stops with its paws in order.
    const walk = async (to, exact) => {
      await turn(to > S.dx ? 1 : -1); const from = S.dx, way = S.dir, rounds = Math.max(1, Math.round(Math.abs(to - from) / STEP)), far = exact ? Math.abs(to - from) : rounds * STEP; let last = performance.now(), gone2 = 0;
      await play(out4, 'go', [0, 1, 2, 3], 55); last = performance.now();
      while (ok() && gone2 < far - .01) {
        await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(), before = Math.floor(gone2 / far * rounds); gone2 = Math.min(far, gone2 + Math.min(60, now - last) * .092); last = now; const whole = Math.floor(gone2 / far * rounds) > before;
        if (whole && wanted() && gone2 < far) { gone2 = Math.floor(gone2 / far * rounds) * far / rounds; S.dx = from + gone2 * way; place(); await play(out4, 'go', [3, 2, 1, 0], 45); await cuddle(); await play(out4, 'go', [0, 1, 2, 3], 55); last = performance.now(); }
        S.dx = from + gone2 * way; out4('walk', Math.floor(gone2 / far * rounds * 16) % 16); place();
      }
      await play(out4, 'go', [3, 2, 1, 0], 55); out4('stand', 0);
    };
    const hop = async (from, to, y0, y1, up) => {
      const t0 = performance.now(), T = 520; let t = 0; S.hopping = true;
      while (ok() && t < 1) { await new Promise((r) => requestAnimationFrame(r)); t = Math.min(1, (performance.now() - t0) / T); const e = t; S.dx = from + (to - from) * e; S.y = y0 + (y1 - y0) * e + 46 * Math.sin(Math.PI * e); S.behind = up ? t > .72 : t < .3; out4('hop', t < .28 ? 0 : t < .72 ? 1 : 2); place(); }
      S.hopping = false;
    };
    const SIT = BACK + 16;
    const sleepFor = async (ms) => {
      let till = performance.now() + ms; const br = [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0]; let i = 0; S.asleep = true; lay.dataset.mood = 'sleep';
      while (ok() && (calm || performance.now() < till || S.drag)) { if (wanted()) { await cuddle(); S.asleep = false; inBed('wake', 4); await nap(900); if (!wanted()) { await play(inBed, 'wake', [3, 2, 1, 0], 130); S.asleep = true; till = Math.max(till, performance.now() + 6000); lay.dataset.mood = 'sleep'; } else continue; } inBed('sleep', br[i++ % 12]); if (!await awake()) return; await nap(calm ? 500 : 210); }
      S.asleep = false; lay.dataset.mood = '';
    };
    const life = async () => {
      let first = true; S.dx = S.x; place(); inBed('sleep', 0);
      while (await awake()) {
        await sleepFor(first ? 6000 : 11000 + Math.random() * 9000); first = false; if (!ok()) return;
        await play(inBed, 'wake', [0, 1, 2, 3, 4], 130); await nap(700); if (wanted()) await cuddle(); await play(inBed, 'rise', [0, 1, 2, 3, 4, 5], 85); if (!ok()) return;
        S.dir = 1; S.dx = S.x; S.inBed = false; inBed('bed', 0); S.behind = true; await hop(S.x, S.x + 120, SIT, 0); S.behind = false; S.y = 0; out4('stand', 0); place(); lay.dataset.mood = 'walk';
        const lo = Math.max(210, S.x - 620), hi = Math.min(wide() - 210, S.x + 620); let side = Math.random() < .5;
        for (let n = 2 + Math.floor(Math.random() * 2); n > 0 && ok(); n--) { side = !side; const r = Math.random() * .3; await walk(side ? hi - (hi - lo) * r : lo + (hi - lo) * r); await lookOut(1800 + Math.random() * 1800); }
        while (ok() && Math.abs(S.dx - S.x + 120) > 3) await walk(S.x - 120, true); await turn(1); if (wanted()) await cuddle(); if (!ok()) return;
        await hop(S.x - 120, S.x, 0, SIT, true); S.inBed = true; S.behind = false; S.y = 0; await play(inBed, 'rise', [5, 4, 3, 2, 1, 0], 85); inBed('wake', 4); place(); await nap(500); await play(inBed, 'wake', [3, 2, 1, 0], 150);
      }
    };
    petBt.addEventListener('pointerdown', (e) => { e.stopPropagation(); hideDk(); unlight(); S.held = true; S.petting = performance.now() + 2400; heart(); try { petBt.setPointerCapture(e.pointerId); } catch (_) {} });
    petBt.addEventListener('pointermove', (e) => { if (S.held) { e.stopPropagation(); S.petting = performance.now() + 1600; } });
    for (const k of ['pointerup', 'pointercancel']) petBt.addEventListener(k, (e) => { S.held = false; e.stopPropagation(); });
    petBt.addEventListener('click', (e) => { e.stopPropagation(); S.petting = Math.max(S.petting, performance.now() + 1800); });
    let grab = null; const lim = () => [DOG.bed.w / 2, wide() - DOG.bed.w / 2];
    holdBed.addEventListener('pointerdown', (e) => { e.stopPropagation(); hideDk(); unlight(); if (!e.button) grab = { x: e.clientX, from: S.x, moved: false }; try { holdBed.setPointerCapture(e.pointerId); } catch (_) {} });
    holdBed.addEventListener('pointermove', (e) => { if (!grab) return; e.stopPropagation(); const k = el.getBoundingClientRect().width / el.offsetWidth, m = (e.clientX - grab.x) / k; if (!grab.moved && Math.abs(e.clientX - grab.x) < 6) return; grab.moved = true; if (S.hopping) return; S.drag = true; const [a, b] = lim(); S.x = d.x = Math.max(a, Math.min(b, grab.from + m)); if (S.inBed) S.dx = S.x; place(); });
    for (const k of ['pointerup', 'pointercancel']) holdBed.addEventListener(k, (e) => { e.stopPropagation(); S.drag = false; const was = grab; grab = null; holdBed.dataset.moved = was && was.moved ? '1' : ''; });
    holdBed.addEventListener('click', (e) => { e.stopPropagation(); if (!holdBed.dataset.moved) askDk(d); holdBed.dataset.moved = ''; });
    d.node = holdBed; { const [a, b] = lim(); S.x = d.x = Math.max(a, Math.min(b, d.x)); } life();
    return { d, stop: () => { S.alive = false; lay.remove(); d.node = null; } };
  };
  const drawDog = () => {
    const d = house().dog, on = !!d && !d.away; base0.style.paddingBottom = padWas + (on ? FLOOR : 0) + 'px';
    if (pup && (!on || pup.d !== d)) { pup.stop(); pup = null; } if (on && !pup) pup = newPup(d, !!this.friend);
  };
  this.stopDog = () => { if (pup) pup.stop(); pup = null; };
