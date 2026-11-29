(() => {
  'use strict';

  const stateKey = 'aquarium-care-v1';
  const appliedKey = 'aquarium-care-applied-v1';
  const draftKey = 'aquarium-care-draft-v1';
  const maxWaste = 90;
  const month = 30 * 86400;
  const fields = {
    hunger: { label: 'Seconds between hunger pangs', value: 300, range: [30, 1200, 5] },
    waste: { label: 'Seconds between droppings', value: 300, range: [30, 1200, 5] },
    sweep: { label: 'Typical seconds between cleaning attempts', value: 180, range: [25, 900, 5] },
    efficiency: { label: 'Chance of a useful cleaning pass', value: 0.43, range: [0, 1, 0.01] },
    appetite: { label: 'Willingness to take a pellet', value: 0.72, range: [0, 1, 0.01] },
    grump: { label: 'How strongly hunger discourages interaction', value: 0.8, range: [0, 1, 0.01] }
  };
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const number = (value, fallback, min, max) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
  const normalize = input => Object.fromEntries(Object.entries(fields).map(([key, field]) =>
    [key, number(input?.[key], field.value, field.range[0], field.range[1])]));

  function read(storage, key, fallback) {
    try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch (_) { return fallback; }
  }

  function write(storage, key, value) {
    try { storage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; }
  }

  function random(state) {
    // Store the PRNG state so replaying elapsed time gives the same outcome after reload.
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    return state.seed / 4294967296;
  }

  function interval(state, config) {
    return config.sweep * (0.55 + random(state) * 0.9);
  }

  function create(saved, now, config, seed = (Math.random() * 4294967296) >>> 0) {
    const at = number(saved?.at, now, 0, now);
    const state = {
      at, seed: number(saved?.seed, seed, 0, 4294967295) >>> 0,
      hunger: number(saved?.hunger, 0, 0, 3),
      waste: Math.floor(number(saved?.waste, 0, 0, maxWaste)),
      digestion: Math.floor(number(saved?.digestion, 0, 0, 12)),
      meals: Math.floor(number(saved?.meals, 0, 0, Number.MAX_SAFE_INTEGER)),
      cleaned: Math.floor(number(saved?.cleaned, 0, 0, Number.MAX_SAFE_INTEGER)),
      lastMeal: number(saved?.lastMeal, at - config.hunger, -Infinity, at),
      nextWaste: number(saved?.nextWaste, at + config.waste, at, at + 1200)
    };
    state.nextSweep = Number.isFinite(saved?.nextSweep)
      ? number(saved.nextSweep, at, at, at + 1400) : at + interval(state, config);
    const food = saved?.food;
    state.food = Number.isFinite(food?.at) && food.at <= at && food.at + 8 >= at ? {
      at: food.at, x: number(food.x, 0.46, 0.08, 0.94), y: number(food.y, 0.64, 0.5, 0.8),
      chance: number(food.chance, 0, 0, 1), eaten: Boolean(food.eaten), missed: Boolean(food.missed)
    } : null;
    return state;
  }

  function advance(state, now, config, canEat = true, limit = Infinity) {
    if (now <= state.at) return;
    for (let handled = 0; handled < limit; handled++) {
      const bite = state.food && !state.food.eaten && !state.food.missed ? state.food.at + 5.8 : Infinity;
      const expiry = state.food ? state.food.at + 8 : Infinity;
      const event = Math.min(state.nextWaste, state.nextSweep, bite, expiry);
      const until = Math.min(event, now);
      state.hunger = Math.min(3, state.hunger + (until - state.at) / config.hunger);
      state.at = until;
      if (event > now) return;

      if (event === state.nextWaste) {
        const extra = Math.min(3, state.digestion);
        state.waste = Math.min(maxWaste, state.waste + 1 + extra);
        state.digestion -= extra;
        state.nextWaste += config.waste;
      } else if (event === state.nextSweep) {
        if (random(state) < config.efficiency && state.waste) {
          state.waste--;
          state.cleaned++;
        }
        state.nextSweep += interval(state, config);
      } else if (event === bite) {
        const food = state.food;
        const ready = canEat && state.hunger >= 0.58 && event - state.lastMeal >= config.hunger * 0.48;
        if (ready && random(state) < food.chance * Math.min(1, state.hunger / 0.95)) {
          food.eaten = true;
          state.lastMeal = event;
          state.hunger = Math.max(0, state.hunger - 1.05);
          state.meals++;
          state.digestion = Math.min(12, state.digestion + 2);
        } else {
          // The rejected flakes stay visible until their normal expiry.
          food.missed = true;
        }
      } else {
        state.food = null;
      }
    }
  }

  function offer(state, home, openness, config) {
    if (state.food) return false;
    state.food = {
      at: state.at,
      x: clamp(home.x + (home.x > 0.7 ? 0.032 : -0.032), 0.08, 0.94),
      y: home.y + 0.016,
      chance: config.appetite * clamp(openness, 0, 1),
      eaten: false, missed: false
    };
    return true;
  }

  window.AquariumCareModel = { fields, normalize, read, write, create, advance, offer,
    stateKey, draftKey, appliedKey, maxWaste, month };
})();
