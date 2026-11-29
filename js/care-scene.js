(() => {
  'use strict';

  const model = window.AquariumCareModel;
  const { storage, preview, sameOrigin } = window.AquariumSession;
  const world = document.querySelector('.world');
  const surface = document.querySelector('.water');
  let waterline = 0.12;
  const jar = document.querySelector('#food-jar');
  const dirt = world.querySelector('.care-dirt');
  const pellets = world.querySelector('.care-food');
  const fish = world.querySelector('.sucker-fish');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let config = model.normalize(model.read(storage, model.appliedKey));
  let offset = 0;
  const clock = () => Date.now() / 1000 + offset;
  function storedCare() {
    try { return storage.getItem(model.stateKey); } catch (_) { return null; }
  }

  let savedText = preview ? null : storedCare();
  let state = model.create(model.read(storage, model.stateKey), clock(), config);
  let checkpoint = 0;
  let timer;
  let mealSeen = state.meals;
  let nibbleUntil = 0;
  let openness = 0.8;
  let home = { x: 0.493, y: 0.628 };
  let foodKey;
  let drawnWaste = -1;
  let lastMouth = false;
  let lastSuction = -10;
  let fishPose = { x: 0.29, y: 0.40, angle: -9 };
  let nextSwim = 0;
  let travel;

  const clamp = value => Math.min(1, Math.max(0, value));
  const fraction = n => n - Math.floor(n);
  const percent = n => (n * 100).toFixed(2) + '%';
  const mix = (a, b, t) => a + (b - a) * t;
  const noise = (index, salt) => fraction(Math.sin((index + 1) * 61.37 + salt) * 43758.5453);

  function mark(index) {
    const spread = Math.min(1, index / 32);
    return {
      x: mix(0.53, 0.95, noise(index, 1)) - spread * noise(index, 2) * 0.30,
      y: 0.856 + noise(index, 4) * 0.075 - spread * noise(index, 5) * 0.12
    };
  }

  function dot(className, index) {
    const element = document.createElement('i');
    element.className = className;
    element.style.setProperty('--turn', (noise(index, 3) * 215 - 110).toFixed(0) + 'deg');
    return element;
  }

  function drawWaste() {
    if (drawnWaste === state.waste) return;
    while (dirt.childElementCount > state.waste) dirt.lastElementChild.remove();
    while (dirt.childElementCount < state.waste) {
      const index = dirt.childElementCount;
      const point = mark(index);
      const speck = dot('care-dropping', index);
      speck.style.left = percent(point.x);
      speck.style.top = percent(point.y);
      dirt.append(speck);
    }
    dirt.style.setProperty('--haze', (clamp((state.waste - 9) / 54) * 0.28).toFixed(3));
    drawnWaste = state.waste;
  }

  function drawFood() {
    const food = state.food;
    if (foodKey !== food?.at) {
      foodKey = food?.at;
      pellets.replaceChildren(...(food ? Array.from({ length: 7 }, (_, i) => dot('care-flake', i)) : []));
    }
    if (!food) return;
    const age = state.at - food.at;
    [...pellets.children].forEach((piece, index) => {
      const progress = clamp((age - index * 0.12) / (5.4 + (index % 3) * 0.65));
      const drift = (noise(index, 7) - 0.5) * 0.105 * progress;
      const x = food.x + (index ? drift : 0) + Math.sin(progress * 9 + index) * 0.003;
      const y = mix(waterline, index ? 0.84 + noise(index, 8) * 0.07 : food.y, progress ** 1.38);
      piece.style.left = percent(x);
      piece.style.top = percent(y);
      piece.hidden = (index === 0 && food.eaten) || age < index * 0.12;
      piece.style.opacity = String(clamp((8 - age) / 1.0));
    });
  }

  function drawFish(now) {
    const untilSweep = state.nextSweep - state.at;
    const cleaning = state.waste > 0 && untilSweep < 10;
    if (!motion.matches && cleaning && !travel?.cleaning) {
      const target = mark(state.waste - 1);
      travel = { from: fishPose, to: { ...target, angle: 148 }, start: now, stop: now + 6, cleaning: true };
      nextSwim = now + 15;
    } else if (!motion.matches && now >= nextSwim && !cleaning) {
      const duration = 3 + Math.random() * 4;
      travel = { from: fishPose, start: now, stop: now + duration, to: {
        x: 0.19 + Math.random() * 0.67, y: 0.21 + Math.random() * 0.52, angle: -45 + Math.random() * 90
      } };
      nextSwim = now + duration + 7 + Math.random() * 15;
    }
    const moving = travel && now < travel.stop && !motion.matches;
    if (travel && !motion.matches) {
      const t = clamp((now - travel.start) / (travel.stop - travel.start));
      const ease = t * t * (3 - 2 * t);
      fishPose = {
        x: mix(travel.from.x, travel.to.x, ease),
        y: mix(travel.from.y, travel.to.y, ease),
        angle: mix(travel.from.angle, travel.to.angle, ease)
      };
      if (t === 1 && !cleaning) travel = null;
    }
    const pulse = (now % 13.7) < 7.5 || cleaning;
    const mouth = !motion.matches && pulse && Math.sin(now * (cleaning ? 7 : 4.8)) > (moving ? 0.4 : -0.1);
    fish.style.left = percent(fishPose.x);
    fish.style.top = percent(fishPose.y);
    fish.style.setProperty('--fish-angle', fishPose.angle.toFixed(1) + 'deg');
    fish.dataset.sucking = String(mouth);
    if (mouth && !lastMouth && now - lastSuction > 3 && Math.random() < (cleaning ? 0.18 : 0.035)) {
      lastSuction = now;
      document.dispatchEvent(new CustomEvent('aquarium:care-sound', { detail: 'suction' }));
    }
    lastMouth = mouth;
  }

  function adoptLatest() {
    if (preview) return;
    const text = storedCare();
    if (!text || text === savedText) return;
    savedText = text;
    try {
      const saved = JSON.parse(text);
      if (!Number.isFinite(saved?.at)) return;
      state = model.create(saved, Math.max(clock(), saved.at), config);
      mealSeen = Math.max(mealSeen, state.meals);
    } catch (_) {}
  }

  function save() {
    if (!preview) {
      const text = JSON.stringify(state);
      try {
        storage.setItem(model.stateKey, text);
        savedText = text;
      } catch (_) {}
    }
    checkpoint = state.at;
  }

  function update(paint = true) {
    adoptLatest();
    const now = clock();
    const canReachFood = openness > 0 && Math.abs(home.x - (state.food?.x ?? home.x)) < 0.10;
    // A very long absence can catch up over several frames without skipping any events.
    model.advance(state, now, config, !paint || now - state.at > 2 || canReachFood, 8000);
    if (state.meals > mealSeen) {
      if (paint && state.at - state.lastMeal < 1) {
        nibbleUntil = state.at + 0.8;
        document.dispatchEvent(new CustomEvent('aquarium:stimulus', { detail: 'ate-food' }));
      }
      mealSeen = state.meals;
      save();
    }
    if (paint) {
      drawWaste();
      drawFood();
      drawFish(performance.now() / 1000);
      jar.setAttribute('aria-disabled', String(Boolean(state.food) || state.at < now));
    }
    if (state.at - checkpoint >= 4) save();
  }

  jar.addEventListener('click', () => {
    update();
    if (state.at < clock() - 1 || !model.offer(state, home, openness, config)) return;
    save();
    document.dispatchEvent(new CustomEvent('aquarium:care-sound', { detail: 'food' }));
    document.dispatchEvent(new CustomEvent('aquarium:stimulus', { detail: 'food-in-water' }));
    update();
  });

  function syncClock() {
    clearInterval(timer);
    update(!document.hidden);
    save();
    if (!document.hidden) timer = setInterval(update, 125);
  }

  function reconfigure(next) {
    update(false);
    const updated = model.normalize(next);
    state.nextWaste = state.at + (state.nextWaste - state.at) * updated.waste / config.waste;
    state.nextSweep = state.at + (state.nextSweep - state.at) * updated.sweep / config.sweep;
    config = updated;
    save();
  }

  if (preview) {
    window.addEventListener('message', event => {
      if (event.source !== window.parent || !sameOrigin(event) || !event.data) return;
      const { type, care, seconds } = event.data;
      if (type === 'aquarium-lab-config' && care) reconfigure(care);
      if (type === 'aquarium-lab-absence' && Number.isFinite(seconds)) {
        offset += Math.min(model.month, Math.max(0, seconds));
        update();
      }
      if (type === 'aquarium-lab-care-reset') {
        offset = 0;
        state = model.create(null, clock(), config);
        mealSeen = 0;
        nibbleUntil = 0;
        update();
      }
    });
  } else {
    window.addEventListener('storage', event => {
      if (event.key === model.appliedKey) reconfigure(model.read(storage, model.appliedKey));
      if (event.key === model.stateKey) adoptLatest();
    });
  }

  document.addEventListener('visibilitychange', syncClock);
  window.addEventListener('pagehide', () => { update(false); save(); });
  window.addEventListener('pageshow', syncClock);
  const measure = new ResizeObserver(() => {
    const bounds = world.getBoundingClientRect();
    waterline = (surface.getBoundingClientRect().top - bounds.top) / Math.max(1, bounds.height) + 0.025;
  });
  measure.observe(world);
  measure.observe(surface);
  motion.addEventListener('change', () => update());
  window.AquariumCare = {
    eel(anchor, stateOfMind) {
      home = anchor;
      openness = stateOfMind;
      return {
        hunger: state.hunger, dirt: state.waste / model.maxWaste, grump: config.grump,
        food: state.food && !state.food.eaten && !state.food.missed && state.at - state.food.at > 3 ? state.food : null,
        nibble: state.at < nibbleUntil
      };
    },
    readings() {
      return { hunger: state.hunger, waste: state.waste, meals: state.meals, cleaned: state.cleaned,
        nextWaste: Math.max(0, state.nextWaste - state.at), nextSweep: Math.max(0, state.nextSweep - state.at) };
    }
  };
  syncClock();
})();
