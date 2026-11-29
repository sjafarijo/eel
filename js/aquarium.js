(() => {
  'use strict';

  const FRAME_MS = 80;
  const tank = document.querySelector('.tank');
  const world = tank.querySelector('.world');
  const session = window.AquariumSession;
  const behaviorConfig = window.EelConfig;
  const drawing = window.AquariumDrawings.eel(world);
  document.documentElement.classList.toggle('lab-preview', session.preview);
  const eel = window.AquariumCreatures.eel({
    ...drawing,
    config: session.preview ? behaviorConfig.normalize() : behaviorConfig.read(session.storage, behaviorConfig.appliedKey),
    emerge: () => document.dispatchEvent(new Event('aquarium:emerged')),
    splash: () => document.dispatchEvent(new CustomEvent('aquarium:splash', { detail: 'eel' }))
  });
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let bounds;
  let activePointer = null;
  let point = null;
  let motionOrigin;
  let startled = false;
  let keyboardNearby = false;
  let timer;
  let trail = [];
  let clicks = [];
  let annoyed = false;
  let stimuli = [];
  let probe;
  let lastReport = 0;

  document.addEventListener('aquarium:stimulus', event => { stimuli.push(event.detail); });

  if (session.preview) {
    document.querySelector('#tank-hint').textContent =
      'Stroke gently back and forth on the eel’s cheek, or press Enter or Space to stay with him.';
    const notebook = document.querySelector('.notebook');
    const reportHeight = () => window.parent.postMessage({
      type: 'aquarium-lab-height', height: Math.ceil(notebook.getBoundingClientRect().height)
    }, session.targetOrigin);
    new ResizeObserver(reportHeight).observe(notebook);
    window.addEventListener('message', event => {
      if (event.source !== window.parent || !session.sameOrigin(event) || !event.data) return;
      if (event.data.type === 'aquarium-lab-config') eel.configure(behaviorConfig.normalize(event.data.config));
      if (event.data.type === 'aquarium-lab-probe') {
        const id = event.data.stimulus;
        const definition = Object.hasOwn(behaviorConfig.stimuli, id) && behaviorConfig.stimuli[id];
        if (definition?.mode === 'impulse') stimuli.push(id);
        else if (definition) probe = { id, end: performance.now() + 3000 };
      }
    });
    window.parent.postMessage({ type: 'aquarium-lab-ready' }, session.targetOrigin);
  } else {
    window.addEventListener('storage', event => {
      if (event.key === behaviorConfig.appliedKey) eel.configure(behaviorConfig.read(session.storage, behaviorConfig.appliedKey));
    });
  }

  // Recognize intentional paths, rather than individual noisy pointer events.
  function gesture(now) {
    if (!point || now - point.time > 650 || trail.length < 5) return 'still';
    const vectors = [];
    for (let i = 1; i < trail.length; i++) {
      const dx = trail[i].x - trail[i-1].x, dy = trail[i].y - trail[i-1].y;
      if (Math.hypot(dx,dy) >= 2) vectors.push({dx,dy,a:Math.atan2(dy,dx)});
    }
    if (vectors.length < 4) return 'still';
    let turn = 0, positive = 0, negative = 0, length = 0;
    vectors.forEach((v,i) => {
      length += Math.hypot(v.dx,v.dy);
      if (!i) return;
      const d = Math.atan2(Math.sin(v.a-vectors[i-1].a),Math.cos(v.a-vectors[i-1].a));
      turn += d; if (d > .2) positive++; if (d < -.2) negative++;
    });
    const first = trail[0], last = trail.at(-1), span = Math.hypot(last.x-first.x,last.y-first.y);
    const elapsed = (last.time-first.time)/1000;
    if (elapsed < .65 || length < 15 || length/elapsed > 240) return 'still';
    if (Math.abs(turn)>3.8 && span < length*.55 && Math.min(positive,negative) < Math.max(positive,negative)*.55) return 'circle';
    if (positive>=2 && negative>=2 && span>length*.28) return 'wave';
    const h = eel.head(), hx=bounds.left+h.x*bounds.width, hy=bounds.top+h.y*bounds.height;
    if (span>14 && Math.hypot(last.x-hx,last.y-hy)-Math.hypot(first.x-hx,first.y-hy)>12 && nearEel(first)) return 'away';
    return 'still';
  }

  function stroking(now) {
    const last = trail.at(-1);
    if (!last || !nearEel(point) || now - last.time > 360) return { strength: 0, repeated: false, cheek: 0 };

    let first = last;
    let length = 0;
    let cheekLength = 0;
    for (let index = trail.length - 2; index >= 0; index--) {
      const sample = trail[index];
      const seconds = (first.time - sample.time) / 1000;
      const step = Math.hypot(first.x - sample.x, first.y - sample.y);
      if (last.time - sample.time > 2100 || seconds > 0.50 || step / seconds > 200 || !nearEel(sample)) break;
      length += step;
      if (first.cheek && sample.cheek) cheekLength += step;
      first = sample;
    }

    if (length < 2) return { strength: 0, repeated: false, cheek: 0 };
    const seconds = (last.time - first.time) / 1000;
    const displacement = Math.hypot(last.x - first.x, last.y - first.y);
    const repeated = length >= 8 && displacement < length * 0.65;
    const cheek = point.cheek && repeated ? cheekLength / length : 0;
    const pace = Math.min(1, length / (seconds * 32));
    return { strength: pace * (0.45 + 0.55 * cheek), repeated, cheek: pace * cheek };
  }

  function measure() {
    bounds = world.getBoundingClientRect();
    point = null; trail = [];
  }

  function isNear(point, target) {
    const radius = Math.max(40, Math.min(bounds.width * 0.14, 107));
    const x = (point.x - bounds.left) - target.x * bounds.width;
    const y = (point.y - bounds.top) - target.y * bounds.height;
    return Math.hypot(x, y) <= radius;
  }

  function nearEel(point) {
    return point && (isNear(point, eel.head()) || isNear(point, eel.homeHead()));
  }

  function onCheek(point) {
    const cheek = drawing.cheek();
    if (!cheek) return false;
    const x = point.x - bounds.left - cheek.x * bounds.width;
    const y = point.y - bounds.top - cheek.y * bounds.height;
    const radiusX = Math.max(7, bounds.width * cheek.radiusX);
    const radiusY = Math.max(5, bounds.height * cheek.radiusY);
    return Math.hypot(x / radiusX, y / radiusY) <= 1;
  }

  function follow(event) {
    const next = { x: event.clientX, y: event.clientY, time: performance.now(), id: event.pointerId };
    next.cheek = onCheek(next);
    if (point?.id !== next.id) {
      trail = [next];
      point = motionOrigin = next;
      return;
    }
    if (next.x === point.x && next.y === point.y) return;

    // Accumulate small events from fast mice and trackpads over a short window.
    const newMotion = next.time - point.time > 100;
    if (newMotion) motionOrigin = point;
    const elapsed = newMotion ? 48 : Math.max(28, next.time - motionOrigin.time);
    const moved = Math.hypot(next.x - motionOrigin.x, next.y - motionOrigin.y);
    if (moved >= elapsed * 0.70 && (nearEel(motionOrigin) || nearEel(point) || nearEel(next))) {
      startled = true;
    }
    if (newMotion || elapsed >= 80 || startled) motionOrigin = next;
    if (!trail.length || next.time - trail.at(-1).time >= 55) trail.push(next);
    point = next;
  }

  tank.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    if (nearEel({x:event.clientX,y:event.clientY})) {
      const now = performance.now(); clicks = clicks.filter(t => now-t<1800); clicks.push(now);
      if (clicks.length>=3) { annoyed=true; clicks=[]; trail=[]; }
    }
    if (event.pointerType === 'mouse') return;
    activePointer = event.pointerId;
    tank.setPointerCapture(event.pointerId);
    follow(event);
  });

  tank.addEventListener('pointermove', (event) => {
    if (!event.isPrimary) return;
    if (event.pointerType === 'mouse' || event.pointerId === activePointer) follow(event);
  });

  tank.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse' || point?.id !== event.pointerId) return;
    follow(event);
    point = null;
  });

  function endContact(event) {
    if (event.pointerId !== activePointer) return;
    if (event.type === 'pointerup') follow(event);
    activePointer = null;
    point = null;
    trail = [];
  }

  tank.addEventListener('pointerup', endContact);
  tank.addEventListener('pointercancel', endContact);
  tank.addEventListener('lostpointercapture', endContact);

  function setKeyboardNearby(nearby) {
    keyboardNearby = nearby;
    tank.setAttribute('aria-pressed', String(nearby));
  }

  tank.addEventListener('click', (event) => {
    if (event.detail === 0) setKeyboardNearby(!keyboardNearby);
  });
  tank.addEventListener('blur', () => setKeyboardNearby(false));

  function tick() {
    const now = performance.now();
    trail = trail.filter(sample => now - sample.time < 3800);
    const stroke = stroking(now);
    const path = gesture(now);
    if (startled || annoyed || stroke.strength || path !== 'still') {
      document.dispatchEvent(new Event('aquarium:disturbed'));
    }
    eel.tick({
      delta: FRAME_MS / 1000,
      near: keyboardNearby || Boolean(nearEel(point)),
      startled, annoyed, gesture: path, stroke,
      target: point ? {x:(point.x-bounds.left)/bounds.width,y:(point.y-bounds.top)/bounds.height} : null,
      reducedMotion: reducedMotion.matches,
      conditions: window.AquariumLab.conditions(),
      care: window.AquariumCare.eel(eel.homeHead(), eel.mealReadiness()),
      stimuli,
      probe: probe && now < probe.end ? probe.id : null
    });
    startled = false;
    annoyed = false;
    stimuli = [];
    if (session.preview && now - lastReport >= 145) {
      window.parent.postMessage({ type: 'aquarium-lab-readings', readings: { ...eel.snapshot(), care: window.AquariumCare.readings() } }, session.targetOrigin);
      lastReport = now;
    }
  }

  function updateVisibility() {
    clearInterval(timer);
    point = null;
    trail = [];
    startled = false;
    if (document.hidden) setKeyboardNearby(false);
    else timer = setInterval(tick, FRAME_MS);
  }

  measure();
  new ResizeObserver(measure).observe(world);
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', measure, { passive: true });
  document.addEventListener('visibilitychange', updateVisibility);
  updateVisibility();
})();
