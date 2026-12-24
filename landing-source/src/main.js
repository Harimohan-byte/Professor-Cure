import Lenis from 'lenis';
import { createScene, SLOTS, BRUSH_LABEL_Y, RING_AT } from './scene.js';

/* ==================================================================
   EDIT BEFORE LAUNCH. Fill these once and every place on the page updates.
   ================================================================== */
const CONFIG = {
  price: null,            // rupees, e.g. 1999
  checkoutUrl: null,      // your hosted checkout; the server must compute the price and verify the Razorpay signature
  eurofinsPdf: null,      // e.g. 'docs/eurofins.pdf'
  cePdf: null,
  address: null,
  cin: null,
  gstin: null,
  grievanceName: null,
  supportEmail: null
};

(() => {
  const root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const hero = $('#hero'), cycleEl = $('#cycle'), explodeEl = $('#explode'), exHead = $('.explode__head'), buyEl = $('#buy'), lightEl = $('#light');
  const panel = $('#panel'), drawer = $('#drawer'), nav = $('#nav'), main = $('#main'), end = $('#end'), flood = $('#flood'), cv = $('#gl');
  const ROUTES = ['about', 'shop', 'blogs', 'proof'];
  const shot = /[?&]shot/.test(location.search);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const ease = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const seg = (p, a, b) => smooth((p - a) / (b - a));
  const mix = (a, b, t) => a + (b - a) * t;
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  };
  const hover = { index: -1, picked: -1 };
  const tags = $$('.tag');

  let scene = null;
  try { scene = createScene(cv); } catch (e) { console.warn('3D unavailable', e); root.classList.add('no-gl'); }
  const A = window.__ASSETS || { posters: {} };
  $$('[data-poster]').forEach(i => { const src = A.posters[i.dataset.poster]; if (src) i.src = src; });

  /* ---------- smooth scrolling ---------- */
  let lenis = null;
  if (!reduce && !shot) lenis = new Lenis({ lerp: .085, smoothWheel: true });
  function syncLock() {
    const intro = root.classList.contains('is-intro');
    const overlay = panel.classList.contains('is-open') || root.classList.contains('cart-open');
    root.classList.toggle('locked', intro || overlay);
    if (lenis) { if (intro || overlay) lenis.stop(); else lenis.start(); }
  }
  function scrollToEl(sel) {
    const el = $(sel); if (!el) return;
    let top = el.getBoundingClientRect().top + scrollY;
    if (el === cycleEl) top += (el.offsetHeight - innerHeight) * .1;
    if (lenis) lenis.scrollTo(top, { duration: 2.2, easing: ease }); else window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
  }

  /* ---------- sound: off until asked for, synthesised so there is nothing to download ---------- */
  let ac = null, soundOn = false, hum = null;
  function tone(freq, dur, vol, type = 'sine', delay = 0) {
    if (!soundOn || !ac) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .05);
  }
  const click = f => tone(f, .12, .06, 'triangle');
  const chime = () => [659, 988, 1319].forEach((f, i) => tone(f, 1.4, .05, 'sine', i * .09));
  function setHum(level) {
    if (!hum) return;
    hum.gain.setTargetAtTime(soundOn ? level * .035 : 0, ac.currentTime, .15);
  }
  $('#soundBtn').addEventListener('click', e => {
    soundOn = !soundOn;
    if (soundOn && !ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); hum = ac.createGain(); hum.gain.value = 0; hum.connect(ac.destination);
      [110, 220.6, 331].forEach(f => { const o = ac.createOscillator(); o.frequency.value = f; o.connect(hum); o.start(); });
    }
    if (ac) ac.resume();
    e.currentTarget.textContent = soundOn ? 'Sound on' : 'Sound off'; e.currentTarget.setAttribute('aria-pressed', String(soundOn));
    chime(); if (!soundOn) setHum(0);
  });

  const mega = $('#mega'), lit = $('.lit', mega);
  const setVar = (el, k, v) => { const c = el._v || (el._v = {}); if (c[k] === v) return; c[k] = v; el.style.setProperty(k, v); };

  /* ---------- the scene, described section by section ---------- */
  const narrow = () => innerWidth / innerHeight < .9;
  const base = o => Object.assign({ yaw: 0, pitch: 0, tx: 0, ty: -2.1, tz: 1, fitW: 11.6, fitH: 9.4, sx: 0, sy: 0, lid: 0, xray: 0, uv: 0, fill: 1, ringPower: 1, cycle: 0,
    lights: 1, warm: 1, brush: [1, 1, 1, 1, 1], take: 0, explode: 0, sway: 1, spark: 0, wave: 0, flash: 0 }, o);
  const HERO = () => base(narrow() ? { pitch: .03, ty: -2.45, fitW: 10.7, fitH: 14, sy: -.04 } : { pitch: .035, ty: -2.5, fitW: 12.2, fitH: 10 });
  function cycleState(p) {
    const n = narrow();
    const inUv = seg(p, .46, .58) * (1 - seg(p, .84, .92));
    const x = seg(p, .52, .6) * (1 - seg(p, .8, .86));
    const fill = p < .5 ? 1 : p < .57 ? 1 - seg(p, .5, .56) : clamp((p - .59) / .21);
    return base({
      yaw: mix(mix(-.42, -.13, inUv), .2, seg(p, .86, 1)), pitch: mix(-.07, .02, inUv),
      tx: 0, ty: n ? mix(-1.2, -1.4, inUv) : mix(-.95, -1.3, inUv), tz: 1.3,
      fitW: n ? mix(11.8, 10.9, inUv) : mix(14, 12.2, inUv), fitH: n ? 14.5 : mix(10.8, 9.8, inUv), sx: n ? 0 : .17, sy: n ? -.02 : 0,
      lid: seg(p, .04, .17) - seg(p, .43, .52), xray: x, uv: x, cycle: x, fill,
      ringPower: 1 + .5 * seg(p, .8, .86),
      brush: SLOTS.map((_, i) => clamp((p - .17 - i * .034) / .13)), take: seg(p, .88, .99), sway: .3
    });
  }
  function explodeState(p) {
    const n = narrow(), ex = seg(p, .1, .62);
    return base({
      yaw: mix(0, -.64, seg(p, .05, .65)) - .16 * seg(p, .65, 1), pitch: mix(.02, .14, ex),
      tx: .3 * ex, ty: mix(-.5, 1.05, ex), tz: mix(1, 2.6, ex), fitW: n ? mix(11.5, 12.8, ex) : mix(13, 16, ex), fitH: n ? 16 : mix(8.6, 12.4, ex),
      sy: n ? .02 : .09, explode: ex, brush: [0, 0, 0, 0, 0], warm: mix(1, .6, ex)
    });
  }
  const orbit = { yaw: 0, v: 0, drag: false };
  function buyState(time) {
    const n = narrow();
    return base({
      yaw: -.3 + orbit.yaw + (orbit.drag || reduce ? 0 : Math.sin(time * .35) * .09), pitch: .07, ty: -2.2, tz: 1,
      fitW: n ? 11.4 : 18.4, fitH: n ? 17 : 10.4, sx: n ? 0 : -.175, sy: n ? -.23 : 0
    });
  }
  function blend(a, b, t) {
    const o = {};
    for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => mix(v, b[k][i], t)) : mix(a[k], b[k], t);
    return o;
  }
  /* reduced motion keeps the same story as four still moments */
  const STILLS = [.17, .42, .72, .99];
  const progress = el => clamp(-el.getBoundingClientRect().top / Math.max(1, el.offsetHeight - innerHeight));
  function target(time) {
    const vh = innerHeight, c = cycleEl.getBoundingClientRect(), x = explodeEl.getBoundingClientRect(), b = buyEl.getBoundingClientRect();
    /* the next headline appears once it has cleared the product, not while it crosses it */
    exHead.style.opacity = reduce ? 1 : clamp(1 - x.top / (vh * .3));
    if (b.top < vh * 1.05) return buyState(time);
    if (reduce) { if (x.top < vh * .5) return explodeState(.75); }
    else if (x.top <= 0) return explodeState(progress(explodeEl));
    /* the cycle hands straight over to the exploded view: brushes drop away as the camera swings round */
    else if (x.top < vh) return blend(cycleState(1), explodeState(0), smooth(1 - x.top / vh));
    if (c.top > 0) return blend(HERO(), cycleState(0), smooth(1 - c.top / vh));
    let p = progress(cycleEl);
    if (reduce) p = STILLS[p < .17 ? 0 : p < .44 ? 1 : p < .86 ? 2 : 3];
    return cycleState(p);
  }

  /* ---------- intro: a macro shot of the ring filling, then the camera pulls back ---------- */
  const FILL = 2.6, PULL = 3.3;
  let intro = null, ready = false;
  function introState(t) {
    const h = HERO(), n = narrow();
    if (intro.full === null) {
      const cap = ready ? 1 : .9;
      intro.fill = Math.min(cap, smooth(t / FILL) * .9 + clamp(t / FILL) * .1);
      if (intro.fill >= .999) { intro.full = t; chime(); }
    }
    const f = intro.full === null ? intro.fill : 1, k0 = clamp(t / FILL);
    const close = base({ yaw: mix(.78, .2, smooth(k0)), pitch: mix(.3, .06, smooth(k0)), tx: RING_AT.x, ty: RING_AT.y, tz: RING_AT.z,
      fitW: mix(3.3, 2.5, k0) * (n ? 1.05 : 1), fitH: mix(3.9, 3.1, k0), sy: -.07, lights: .03, warm: 0, brush: [0, 0, 0, 0, 0], fill: f, ringPower: .55 + .6 * f, spark: smooth(t / .5), sway: 0 });
    if (intro.full === null) return close;
    const tb = t - intro.full, k = ease((tb - .3) / 2.5);
    const s = blend(close, h, k);
    s.fitW = close.fitW * Math.pow(h.fitW / close.fitW, k); s.fitH = close.fitH * Math.pow(h.fitH / close.fitH, k);
    s.yaw += Math.sin(Math.PI * k) * -.34;          /* a slight swing on the way out */
    s.lights = mix(.03, 1, smooth((tb - .25) / 2.2)); s.warm = smooth((tb - .7) / 1.6);
    s.brush = SLOTS.map((_, i) => clamp((tb - 1.55 - i * .14) / .95));
    s.wave = clamp(tb / 1.4); s.flash = Math.exp(-tb * 5); s.spark = 1 - seg(tb, 0, .6); s.ringPower = 1 + 1.3 * Math.exp(-tb * 2.4); s.fill = 1; s.sway = clamp(tb - 2);
    return s;
  }
  const hud = $('#hud'), pct = $('#pct');
  function runIntro() {
    if (!scene || reduce) return settle();
    intro = { t0: performance.now(), full: null, fill: 0, ticks: 0 };
    cur = null; root.classList.remove('p-ready', 'is-uvc'); root.classList.add('is-intro'); hud.classList.remove('is-done'); demo = null; syncLock();
  }
  function settle() {
    intro = null; cur = null;
    root.classList.remove('is-intro'); root.classList.add('p-ready'); store.set('pc-intro', '1'); syncLock();
  }
  $('#skipBtn').addEventListener('click', settle);
  ['wheel', 'touchmove'].forEach(t => addEventListener(t, () => { if (intro) settle(); }, { passive: true }));
  $('#replayBtn').addEventListener('click', () => { if (lenis) lenis.scrollTo(0, { immediate: true, force: true }); else window.scrollTo(0, 0); runIntro(); });

  /* ---------- a UVC cycle on demand in the hero ---------- */
  let demo = null;
  function runDemo() {
    if (demo !== null || intro || !scene || scrollY > innerHeight * .4) return;
    demo = performance.now(); root.classList.add('is-uvc'); click(880);
  }
  function applyDemo(s, now) {
    if (demo === null) return s;
    const t = (now - demo) / 1000, d = seg(t, 0, .7) * (1 - seg(t, 4.6, 5.5));
    s.xray = s.uv = s.cycle = d;
    s.fill = t < .35 ? 1 - t / .35 : t < 5 ? clamp((t - .6) / 3.4) : 1;
    if (t > 4.05 && !s.chimed && !demoChimed) { chime(); demoChimed = true; }
    s.yaw += .08 * d; s.fitW -= .7 * d;
    if (t > 5.6) { demo = null; demoChimed = false; root.classList.remove('is-uvc'); }
    return s;
  }
  let demoChimed = false;
  $('#ringBtn').addEventListener('click', runDemo);

  /* ---------- pointer ---------- */
  let tx = 0, ty = 0, px = 0, py = 0, push = 0, pushIdx = 2, lastPtr = -9999, pickAt = null;
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5;
  }, { passive: true });
  function setHot(i) {
    if (i === hover.index) return;
    hover.index = i; if (i >= 0) click(420 + i * 70);
    tags.forEach((t, k) => t.classList.toggle('is-hot', k === i));
  }
  if (scene) {
    hero.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || intro) return;
      if (e.target.closest('a,button')) { const t = e.target.closest('.tag'); setHot(t ? +t.dataset.i : -1); pickAt = null; return; }
      pickAt = { x: e.clientX, y: e.clientY };    /* resolved once per frame, not once per mouse event */
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { setHot(-1); pickAt = null; });
    hero.addEventListener('click', e => {
      if (intro || e.target.closest('a,button')) return;
      const h = scene.pick(e.clientX, e.clientY); if (!h) return;
      if (h.ring) runDemo(); else tags[h.brush].click();
    });
  }
  tags.forEach((t, i) => { t.addEventListener('focus', () => setHot(i)); t.addEventListener('blur', () => setHot(-1)); });

  const drag = $('#drag'); let lastX = 0;
  drag.addEventListener('pointerdown', e => { orbit.drag = true; lastX = e.clientX; orbit.v = 0; drag.setPointerCapture(e.pointerId); });
  drag.addEventListener('pointermove', e => { if (!orbit.drag) return; const d = (e.clientX - lastX) * .006; lastX = e.clientX; orbit.v = d; orbit.yaw = clamp(orbit.yaw + d, -.85, 1.45); });
  ['pointerup', 'pointercancel'].forEach(t => drag.addEventListener(t, () => orbit.drag = false));

  /* ---------- words that light up ---------- */
  const lightHeads = $$('[data-light]').map(h => {
    const words = h.textContent.trim().split(/\s+/), em = (h.dataset.em || '').split(',').filter(Boolean); h.textContent = '';
    return { h, spans: words.map((w, i) => { const s = document.createElement('span'); s.className = 'w' + (em.includes(w.toLowerCase().replace(/[^a-z]/g, '')) ? ' em' : ''); s.textContent = w; h.append(s, i < words.length - 1 ? ' ' : ''); return s; }) };
  });

  /* ---------- overlays that follow the model ---------- */
  const steps = $$('.step'), meter = $('#meter'), meterVal = $('#meterVal'), ringKey = $('#ringBtn'), hc = $('.hc');
  const callouts = $$('.callout'), MARKS = [0, .17, .44, .86, 1];
  let stepNow = 0, lastBrushes = 0;
  const ANCHOR = {
    cover: e => [-3.6 - .5 * e, 1.05 + 3.0 * e, 1.86 + 3.0 * e], pods: e => [-2.3, .45, 1.15 + 3.0 * e], chamber: e => [-3.1, -.82, 1.2 + 1.15 * e],
    module: e => [3.9 + 1.15 * e, -.85, 1.5 + 1.7 * e], tray: e => [-4.75, -1.25, .95 - .1 * e]
  };
  const DY = { cover: -46, pods: -64, chamber: 84, module: 70, tray: 74 };
  callouts.forEach(c => c.style.setProperty('--dy', DY[c.dataset.a] + 'px'));
  function overlays(s) {
    const hr = hero.getBoundingClientRect();
    if (hr.bottom > 0) {
      tags.forEach((t, i) => { const p = scene.project(SLOTS[i], BRUSH_LABEL_Y, 1.3); t.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - hr.top).toFixed(1)}px)`; });
      const rp = scene.project(RING_AT.x, RING_AT.y, RING_AT.z); ringKey.style.transform = `translate(${rp.x.toFixed(1)}px,${(rp.y - hr.top).toFixed(1)}px)`;
    }
    const cr = cycleEl.getBoundingClientRect();
    if (cr.top < innerHeight && cr.bottom > 0) {
      const p = progress(cycleEl), n = p < MARKS[1] ? 0 : p < MARKS[2] ? 1 : p < MARKS[3] ? 2 : 3;
      if (n !== stepNow) { steps[stepNow].classList.remove('is-on'); steps[n].classList.add('is-on'); stepNow = n; }
      steps.forEach((el, i) => el.style.setProperty('--f', clamp((p - MARKS[i]) / (MARKS[i + 1] - MARKS[i])).toFixed(3)));
      meter.classList.toggle('is-on', s.uv > .4);
      meterVal.textContent = Math.round(clamp(s.fill) * 100) + '%';
    }
    const xr = explodeEl.getBoundingClientRect(), show = xr.top < innerHeight * .2 && xr.bottom > innerHeight * .85 && s.explode > .82;
    callouts.forEach(c => {
      c.classList.toggle('is-on', show);
      if (!show) return;
      const p = scene.project(...ANCHOR[c.dataset.a](smooth(s.explode)));
      c.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      const half = c.firstElementChild.offsetWidth / 2 + 8;
      c.style.setProperty('--nx', (clamp(p.x, half, innerWidth - half) - p.x).toFixed(1) + 'px');
      if (narrow() && c.dataset.a === 'tray') c.style.setProperty('--dy', '132px');
    });
    const landed = s.brush.filter(v => v > .98).length;
    if (landed > lastBrushes) click(300 + landed * 60);
    lastBrushes = landed;
  }
  function layout() {
    if (!scene) return;
    scene.resize(cv.clientWidth, cv.clientHeight);
    if (narrow()) { hc.style.removeProperty('--hx'); hc.style.removeProperty('--hy'); return; }
    scene.apply(HERO(), 0, hover);
    const p = scene.project(2.3, -2.2, 1.3);
    hc.style.setProperty('--hx', Math.min(p.x, innerWidth - hc.offsetWidth - 24) + 'px');
    hc.style.setProperty('--hy', Math.min(p.y, hero.offsetHeight - hc.offsetHeight - 92) + 'px');
  }
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { layout(); }, 120); });

  /* ---------- one loop ---------- */
  let cur = null, last = performance.now(), slow = 0, seen = 0;
  /* weighted camera: the framing values follow their targets like a heavy rig, with a hint of overshoot */
  const CAM = ['yaw', 'pitch', 'tx', 'ty', 'tz', 'fitW', 'fitH', 'sx', 'sy'], spr = {};
  function weigh(c, g, dt) {
    const h = Math.min(.05, dt * .0167), n = Math.max(1, Math.ceil(h / .012)), sh = h / n, w = 9, z = .8;
    for (const k of CAM) {
      const q = spr[k] || (spr[k] = { x: c[k], v: 0 });
      for (let i = 0; i < n; i++) { q.v += ((g[k] - q.x) * w * w - 2 * z * w * q.v) * sh; q.x += q.v * sh; }
      c[k] = q.x;
    }
  }
  const opaque = () => panel.classList.contains('is-open');
  function visible() {
    const vh = innerHeight;
    return [hero, cycleEl, explodeEl, buyEl].some(el => { const r = el.getBoundingClientRect(); return r.top < vh && r.bottom > 0; });
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(64, now - last) / 16.7; last = now;
    if (lenis) lenis.raf(now);
    if (document.hidden) return;
    const vh = innerHeight, lr = lightEl.getBoundingClientRect(), sy = scrollY;

    /* all layout reads first, then all writes, and unchanged values are never rewritten: no forced reflow mid-frame */
    const mr = mega.getBoundingClientRect();
    const hrs = lightHeads.map(({ h }) => h.getBoundingClientRect());
    nav.classList.toggle('is-on', sy > vh * .7 && !intro);
    nav.classList.toggle('is-light', lr.top < 50 && lr.bottom > 50);
    setVar(lightEl, '--r', (reduce ? 0 : 64 * clamp(lr.top / vh)).toFixed(1) + 'px');
    if (now - lastPtr > 1800 && mr.top < vh && mr.bottom > 0) {
      const p = clamp((vh - mr.top) / (vh * .85));
      setVar(lit, '--lx', ((reduce ? .5 : p * 1.25 - .12) * mr.width).toFixed(0) + 'px'); setVar(lit, '--ly', (mr.height * .5).toFixed(0) + 'px'); setVar(lit, '--lr', (180 + 160 * p).toFixed(0) + 'px');
    }
    if (hrs[0]) setVar(lightEl, '--rp', (reduce ? 1 : clamp((vh * .78 - hrs[0].top) / (vh * .5))).toFixed(3));
    if (!reduce) lightHeads.forEach(({ spans }, n) => {
      const r = hrs[n]; if (r.top > vh || r.bottom < 0) return;
      const k = clamp((vh * .96 - r.top) / (vh * .34)) * (spans.length + 2);
      spans.forEach((s, i) => setVar(s, '--o', (.14 + .86 * clamp((k - i) / 2)).toFixed(2)));
    });

    if (!scene) return;
    if (!orbit.drag) { orbit.yaw = clamp(orbit.yaw + orbit.v, -.85, 1.45); orbit.v *= Math.pow(.92, dt); }
    if (opaque() || !visible()) { cur = null; setHum(0); return; }

    if (pickAt) {
      const h = scene.pick(pickAt.x, pickAt.y); pickAt = null;
      setHot(h && h.brush !== undefined ? h.brush : -1); hero.classList.toggle('is-over', !!h);
    }
    const time = now / 1000;
    let s;
    if (intro) {
      const t = (now - intro.t0) / 1000;
      s = introState(t);
      hud.style.setProperty('--p', s.fill.toFixed(3)); pct.textContent = Math.round(clamp(s.fill) * 100);
      if (intro.full !== null) {
        const tb = t - intro.full; hud.classList.add('is-done');
        if (tb > 2.2) root.classList.add('p-ready');
        if (tb > PULL) settle();
      }
      cur = s;
    } else {
      const goal = applyDemo(target(time), now);
      if (cur && !shot && !reduce) { cur = blend(cur, goal, 1 - Math.pow(.86, dt)); weigh(cur, goal, dt); }
      else { cur = goal; CAM.forEach(k => spr[k] = { x: goal[k], v: 0 }); }
      s = Object.assign({}, cur);
    }
    /* pointer parallax, added after damping so it stays light */
    if (!reduce && canHover && !intro) { const pk = 1 - Math.pow(.95, dt); px += (tx - px) * pk; py += (ty - py) * pk; s.yaw += px * .16; s.pitch += -py * .09; }
    /* choosing a brush pushes the camera in a little before its page opens */
    if (hover.picked >= 0) pushIdx = hover.picked;
    push += ((hover.picked >= 0 && !reduce ? 1 : 0) - push) * (1 - Math.pow(.88, dt));
    if (push > .002) { const k = smooth(push); s.fitW *= 1 - .08 * k; s.fitH *= 1 - .08 * k; s.tx += SLOTS[pushIdx] * .1 * k; s.ty += .12 * k; }
    /* the camera is never perfectly still: a slow handheld drift keeps the shot alive */
    if (!reduce && !intro) { s.yaw += Math.sin(time * .23) * .011; s.pitch += Math.sin(time * .31 + 1.3) * .005; s.tx += Math.sin(time * .17 + .6) * .035; }
    setHum(s.uv);
    scene.apply(s, reduce ? 2 : time, hover);
    scene.render();
    overlays(s);

    /* drop resolution and refraction once if the device cannot keep up */
    if (scene.level < 2 && !intro && !shot) {
      seen++; if (seen > 20) slow += dt * 16.7;
      if (seen === 80) { if (slow / 60 > 24) scene.lowerQuality(); seen = 0; slow = 0; }
    }
  }
  $$('[data-scroll]').forEach(b => b.addEventListener('click', () => scrollToEl(b.dataset.scroll)));
  $$('.btn').forEach(b => b.addEventListener('pointerenter', e => { const r = b.getBoundingClientRect(); b.style.setProperty('--mx', (e.clientX - r.left) + 'px'); b.style.setProperty('--my', (e.clientY - r.top) + 'px'); }));
  if (canHover && !reduce) $$('[data-magnet]').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.translate = `${((e.clientX - r.left - r.width / 2) * .12).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * .24).toFixed(1)}px`; });
    b.addEventListener('pointerleave', () => b.style.translate = '');
  });
  end.addEventListener('pointermove', e => { lastPtr = performance.now(); const r = mega.getBoundingClientRect(); lit.style.setProperty('--lx', (e.clientX - r.left) + 'px'); lit.style.setProperty('--ly', (e.clientY - r.top) + 'px'); }, { passive: true });

  /* ---------- numbers that tick up when they scroll into view ---------- */
  const ticks = $$('[data-tick]');
  if (!reduce && 'IntersectionObserver' in window && ticks.length) {
    ticks.forEach(el => el.textContent = '0');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; io.unobserve(e.target);
      const el = e.target, to = +el.dataset.tick, t0 = performance.now();
      const step = n => { const k = clamp((n - t0) / 1700), v = 1 - Math.pow(1 - k, 4); el.textContent = Math.round(to * v).toLocaleString('en-IN'); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }), { threshold: .7 });
    ticks.forEach(t => io.observe(t));
  }

  /* ---------- the cart thumbnail tilts with the pointer and catches the light ---------- */
  const lv = $('.line__vis');
  if (lv && canHover && !reduce) {
    lv.addEventListener('pointermove', e => {
      const r = lv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      lv.style.setProperty('--ry', (x * 18).toFixed(2) + 'deg'); lv.style.setProperty('--rx', (-y * 18).toFixed(2) + 'deg');
      lv.style.setProperty('--gx', ((x + .5) * 100).toFixed(1) + '%'); lv.style.setProperty('--gy', ((y + .5) * 100).toFixed(1) + '%'); lv.classList.add('is-tilt');
    });
    lv.addEventListener('pointerleave', () => { lv.classList.remove('is-tilt'); ['--rx', '--ry'].forEach(p => lv.style.removeProperty(p)); });
  }

  /* ---------- config ---------- */
  const inr = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
  $$('[data-price]').forEach(el => { el.textContent = CONFIG.price ? inr(CONFIG.price) : 'Price announced at launch'; el.classList.toggle('is-tbc', !CONFIG.price); });
  $$('[data-doc]').forEach(el => {
    const url = CONFIG[el.dataset.doc]; if (!url) return;
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Read the PDF'; el.replaceWith(a);
  });
  const co = {
    address: CONFIG.address,
    ids: [CONFIG.cin, CONFIG.gstin].filter(Boolean).join(', '),
    support: [CONFIG.grievanceName, CONFIG.supportEmail].filter(Boolean).join(', ')
  };
  $$('[data-co]').forEach(el => { const v = co[el.dataset.co]; el.textContent = v || 'To be added before launch'; el.classList.toggle('todo', !v); });

  /* ---------- cart ---------- */
  let qty = clamp(parseInt(store.get('pc-qty'), 10) || 0, 0, 9), pick = 1, cartOpener = null;
  const counts = $$('[data-count]');
  function setQty(n, bump) {
    qty = clamp(n, 0, 9); store.set('pc-qty', String(qty));
    counts.forEach(c => { c.textContent = qty; if (bump) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } });
    $('.tag[data-name="cart"]').textContent = qty ? 'Cart (' + qty + ')' : 'Cart';
    $('#cartEmpty').hidden = qty > 0; $('#cartLine').hidden = $('#cartFoot').hidden = qty === 0;
    $('#cartQty').textContent = qty;
    $('[data-step="1"]').disabled = qty >= 9; $('[data-step="-1"]').disabled = qty <= 1;
    $('#total').textContent = CONFIG.price ? inr(CONFIG.price * qty) : 'Announced at launch';
    $('#note').textContent = '';
  }
  const behind = () => [main, nav, end, panel];
  function openCart(from) {
    cartOpener = from || document.activeElement;
    root.classList.add('cart-open'); behind().forEach(el => el.inert = true); syncLock();
    setTimeout(() => $('#closeCart').focus({ preventScroll: true }), 80);
  }
  function closeCart() {
    if (!root.classList.contains('cart-open')) return;
    root.classList.remove('cart-open'); behind().forEach(el => el.inert = false);
    const open = panel.classList.contains('is-open'); main.inert = nav.inert = end.inert = open; syncLock();
    hover.picked = -1;
    if (cartOpener && cartOpener.focus) cartOpener.focus({ preventScroll: true });
  }
  function setPick(n) { pick = clamp(n, 1, 9); $('#pickQty').textContent = pick; $('[data-pick="-1"]').disabled = pick <= 1; $('[data-pick="1"]').disabled = pick >= 9; }
  $$('[data-pick]').forEach(b => b.addEventListener('click', () => setPick(pick + +b.dataset.pick)));
  $('#addBtn').addEventListener('click', e => { setQty(qty + pick, true); setPick(1); openCart(e.currentTarget); });
  $$('[data-buy]').forEach(b => b.addEventListener('click', () => { if (!qty) setQty(1, true); openCart(b); }));
  $$('[data-cart]').forEach(b => b.addEventListener('click', () => openCart(b)));
  $$('[data-step]').forEach(b => b.addEventListener('click', () => setQty(qty + +b.dataset.step, true)));
  $('#removeBtn').addEventListener('click', () => { setQty(0); $('#emptyAdd').focus(); });
  $('#emptyAdd').addEventListener('click', () => { setQty(1, true); $('#closeCart').focus(); });
  $('#closeCart').addEventListener('click', closeCart);
  $('#scrim').addEventListener('click', closeCart);
  $('#checkoutBtn').addEventListener('click', () => {
    if (CONFIG.checkoutUrl && CONFIG.price) location.href = CONFIG.checkoutUrl + '?qty=' + qty;
    else $('#note').textContent = 'Checkout opens at launch. Your cart is saved for this visit.';
  });

  /* ---------- section pages, opened with a flood of light ---------- */
  const EASE = 'cubic-bezier(.65,0,.2,1)';
  const sections = $$('[data-route]', panel);
  let lastTrigger = null, ftimers = [];
  function floodGeom(p) {
    const R = Math.hypot(Math.max(p.x, innerWidth - p.x), Math.max(p.y, innerHeight - p.y));
    flood.style.setProperty('--fx', p.x + 'px'); flood.style.setProperty('--fy', p.y + 'px');
    return (R * 2) / (200 * .66) * 1.08;
  }
  const clearFlood = () => { ftimers.forEach(clearTimeout); ftimers = []; flood.getAnimations().forEach(a => a.cancel()); };
  const centerOf = el => { const r = el.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 }; };
  let swapT = 0;
  function swapSection(name) {
    const curSec = sections.find(s => !s.hidden);
    clearTimeout(swapT); sections.forEach(s => s.classList.remove('is-out'));
    if (!curSec || curSec.dataset.route === name || reduce) return showSection(name);
    curSec.classList.add('is-out');
    swapT = setTimeout(() => { curSec.classList.remove('is-out'); showSection(name); }, 260);
  }
  function showSection(name) {
    $$('.panel__nav a', panel).forEach(a => { if (a.dataset.p === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    sections.forEach(s => s.hidden = s.dataset.route !== name);
    panel.scrollTop = 0;
    const h = $('[data-route="' + name + '"] h2', panel); if (h) h.focus({ preventScroll: true });
  }
  function openPanel(name) {
    panel.classList.add('is-open'); panel.setAttribute('aria-hidden', 'false'); main.inert = nav.inert = end.inert = true;
    showSection(name); syncLock();
  }
  function closePanel() {
    if (!panel.classList.contains('is-open')) return;
    panel.classList.remove('is-open'); panel.setAttribute('aria-hidden', 'true'); main.inert = nav.inert = end.inert = false;
    hover.picked = -1;
    syncLock();
    if (lastTrigger) lastTrigger.focus({ preventScroll: true });
  }
  function render(name, from) {
    clearFlood();
    const isOpen = panel.classList.contains('is-open');
    if (name) {
      if (isOpen) return swapSection(name);
      if (reduce || !from) return openPanel(name);
      const s = floodGeom(from);
      const a = flood.animate([{ transform: 'scale(0)', opacity: 1 }, { transform: `scale(${s})`, opacity: 1 }], { duration: 820, easing: EASE, fill: 'forwards' });
      ftimers.push(setTimeout(() => openPanel(name), 640));
      a.onfinish = () => {
        const b = flood.animate([{ transform: `scale(${s})`, opacity: 1 }, { transform: `scale(${s})`, opacity: 0 }], { duration: 520, fill: 'forwards' });
        b.onfinish = clearFlood;
      };
    } else if (isOpen) {
      if (reduce) return closePanel();
      const p = lastTrigger ? centerOf(lastTrigger) : { x: innerWidth / 2, y: innerHeight / 2 }, s = floodGeom(p);
      const a = flood.animate([{ transform: `scale(${s})`, opacity: 0 }, { transform: `scale(${s})`, opacity: 1 }], { duration: 300, fill: 'forwards' });
      a.onfinish = () => {
        closePanel();
        const b = flood.animate([{ transform: `scale(${s})`, opacity: 1 }, { transform: 'scale(0)', opacity: 1 }], { duration: 860, easing: EASE, fill: 'forwards' });
        b.onfinish = clearFlood;
      };
    }
  }
  const routeFromHash = () => ROUTES.includes(location.hash.slice(1)) ? location.hash.slice(1) : null;
  function go(name, from) {
    try { history.pushState(null, '', name ? '#' + name : location.pathname + location.search); } catch (e) {}
    render(name, from);
  }
  addEventListener('popstate', () => { closeCart(); render(routeFromHash()); });
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const name = a.getAttribute('href').slice(1);
    e.preventDefault();
    if (a.classList.contains('tag')) {
      hover.picked = +a.dataset.i; click(520);
      const wait = reduce || !scene ? 0 : 520;
      if (name === 'cart') return void setTimeout(() => openCart(a), wait);
      lastTrigger = a;
      return void setTimeout(() => go(name, centerOf(a)), wait);
    }
    if (!panel.classList.contains('is-open')) lastTrigger = a;
    go(name, centerOf(a));
  }));
  $('#backBtn').addEventListener('click', () => go(null));
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (root.classList.contains('cart-open')) closeCart(); else if (panel.classList.contains('is-open')) go(null);
  });

  /* ---------- start ---------- */
  setQty(qty); setPick(1);
  /* test and still-capture hook, only with ?shot in the address */
  if (shot && scene) window.__pro = {
    introAt(t) {
      intro = { t0: 0, full: t >= FILL ? FILL : null, fill: 0 }; ready = true;
      const s = introState(t); intro = null;
      scene.apply(s, t, hover); scene.render(); return cv.toDataURL('image/jpeg', .8);
    },
    still(kind, w, h) {
      scene.resize(w, h);
      const s = HERO(); s.sway = 0;
      if (kind === 'card') Object.assign(s, { yaw: -.34, pitch: .08, ty: -2.2, fitW: 11.6, fitH: 9 });
      if (kind === 'thumb') Object.assign(s, { yaw: -.3, pitch: .08, ty: -2.2, fitW: 10.8, fitH: 9.4 });
      scene.apply(s, 3, hover); scene.render(); return cv.toDataURL('image/jpeg', .84);
    }
  };
  layout();
  if (scene && !shot) {
    /* compile every material and the post chain now (no first-appearance hitches), then time a few frames and pick a quality tier before the intro starts */
    try {
      scene.warm([cycleState(.3), cycleState(.72), explodeState(.8), buyState(0), base({ spark: 1, wave: .4, lights: .03, warm: 0, brush: [0, 0, 0, 0, 0] }), HERO()]);
      let ms = scene.bench(HERO());
      if (ms > 22) { scene.lowerQuality(); ms = scene.bench(HERO()); if (ms > 30) scene.lowerQuality(); }
    } catch (e) { console.warn('warm-up skipped', e); }
  }
  Promise.race([(document.fonts && document.fonts.ready) || Promise.resolve(), new Promise(r => setTimeout(r, 1500))]).then(() => { ready = true; layout(); });
  const start = routeFromHash();
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (shot || start || location.hash === '#cart' || reduce || store.get('pc-intro')) {
    settle();
    if (start) openPanel(start);
    if (location.hash === '#cart') openCart();
  } else runIntro();
  addEventListener('keydown', e => { if (intro && ['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); settle(); } });
  requestAnimationFrame(frame);
})();
