(() => {
  'use strict';

  const appliedKey = 'aquarium-eel-applied-v1';
  const draftKey = 'aquarium-eel-draft-v1';
  const traits = { shyness: 'Shyness', attachment: 'Attachment to the rock', sensitivity: 'Sensitivity' };
  const variables = { trust: 'Trust', anxiety: 'Anxiety', curiosity: 'Curiosity', stimulation: 'Stimulation', energy: 'Energy' };
  const actions = {
    shelter: 'Stay at the rock', investigate: 'Investigate', peek: 'Peek out',
    swim: 'Swim a circle', hesitate: 'Hesitate', retreat: 'Retreat'
  };
  const impulse = (label, effect, sensitivity = 0) => ({ label, effect, sensitivity, mode: 'impulse' });
  const rate = (label, effect, sensitivity = 0) => ({ label, effect, sensitivity, mode: 'rate' });

  const stimuli = {
    presence: rate('Quiet presence', { trust: 0.030, anxiety: -0.019, curiosity: 0.010 }),
    stroke: rate('Gentle stroking', { trust: 0.061, anxiety: -0.064, curiosity: 0.046, stimulation: 0.041 }, 0.36),
    'repeated-stroke': rate('Repeated gentle strokes', { trust: 0.028, anxiety: -0.018, curiosity: 0.028, stimulation: 0.013 }, 0.30),
    circle: rate('Cursor circle', { curiosity: 0.040, stimulation: 0.025 }, 0.60),
    wave: rate('Wavy cursor path', { curiosity: 0.032, stimulation: 0.047 }, 0.60),
    away: rate('Slowly moving away', { anxiety: -0.012, curiosity: 0.029 }),
    startle: impulse('Sudden movement', { trust: -0.18, anxiety: 0.44, curiosity: -0.12, stimulation: 0.26 }, 0.66),
    taps: impulse('Repeated taps', { trust: -0.36, anxiety: 0.70, curiosity: -0.22, stimulation: 0.37 }, 0.70),
    lamp: impulse('LED switch', { curiosity: 0.09, stimulation: 0.06, anxiety: 0.03 }, 0.28),
    gauge: impulse('Adjust a gauge', { curiosity: 0.025, stimulation: 0.055 }, 0.28),
    dim: rate('Dim light', { anxiety: -0.020, curiosity: 0.005 }),
    ph: rate('pH close to preferred', { anxiety: -0.020, energy: 0.011 }),
    temperature: rate('Temperature close to preferred', { anxiety: -0.013, energy: 0.018 }),
    'shell-picked-up': impulse('Pick up shell', { curiosity: 0.20, stimulation: 0.105, anxiety: 0.021 }, 0.30),
    shell: impulse('Shell enters water', { curiosity: 0.18, stimulation: 0.12, anxiety: 0.10 }, 0.53),
    'long-hum': impulse('Long hum', { trust: 0.12, anxiety: -0.11, curiosity: 0.155, stimulation: 0.077 }, 0.48),
    'rising-hum': impulse('Rising hum', { trust: 0.065, curiosity: 0.19, stimulation: 0.16 }, 0.56),
    'two-hums': impulse('Two short hums', { curiosity: 0.25, stimulation: 0.20, anxiety: 0.045 }, 0.61),
    greeting: impulse('“Hello eel”', { trust: 0.085, curiosity: 0.11, stimulation: 0.095 }, 0.40),
    invitation: impulse('“Come out”', { trust: 0.060, curiosity: 0.24, stimulation: 0.12 }, 0.43),
    quiet: rate('Undisturbed time', { curiosity: 0.032, stimulation: -0.011, energy: 0.009 }),
    sheltering: rate('Resting by the rock', { energy: 0.013, anxiety: -0.012 }),
    swimming: rate('Spending energy outside', { energy: -0.030, stimulation: -0.020, curiosity: -0.018 }),
    hunger: rate('Grumpiness from hunger', { anxiety: 0.015, curiosity: -0.027, energy: -0.005 }, 0.45),
    dirt: rate('Dirty water', { anxiety: 0.025, stimulation: 0.009 }, 0.34),
    'food-in-water': impulse('Food enters water', { curiosity: 0.009, stimulation: 0.024 }),
    'ate-food': impulse('Ate a pellet', { trust: 0.018, stimulation: -0.015, energy: 0.035 }),
    finishing: impulse('Returning to the rock', { curiosity: -0.19, anxiety: -0.04, stimulation: -0.08 })
  };

  const defaults = {
    traits: { shyness: 0.67, attachment: 0.77, sensitivity: 0.60 },
    baselines: { trust: 0.22, anxiety: 0.31, curiosity: 0.28, stimulation: 0.16, energy: 0.78 },
    recovery: { trust: 0.036, anxiety: 0.135, curiosity: 0.060, stimulation: 0.23, energy: 0.046 },
    effects: Object.fromEntries(Object.entries(stimuli).map(([name, item]) => [name,
      Object.fromEntries(Object.keys(variables).map(key => [key, item.effect[key] ?? 0]))
    ])),
    weights: { shelter: 1, investigate: 1, peek: 1, swim: 0.76, hesitate: 0.73, retreat: 1.05 },
    timing: {
      decisionInterval: [0.75, 1.38],
      cooldown: { shelter: 0, investigate: 0.70, peek: 7.5, swim: 26, hesitate: 2.5, retreat: 2.1 },
      hold: { investigate: [0.8, 1.55], hesitate: [0.48, 1.15], retreat: [0.9, 3.0], settle: [2.0, 4.5] },
      randomness: 0.19
    },
    water: { ph: 7.25, phTolerance: 0.9, temperature: 24, temperatureTolerance: 5 }
  };

  const ranges = {
    traits: [0, 1, 0.01],
    recovery: [0, 0.8, 0.001],
    weights: [0, 2, 0.01],
    impulse: [-0.85, 0.85, 0.005],
    rate: [-0.25, 0.25, 0.001]
  };
  const copy = source => JSON.parse(JSON.stringify(source));
  const limit = (value, fallback, [min, max]) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

  function normalize(input) {
    const valid = copy(defaults);
    for (const section of ['traits', 'recovery', 'weights']) {
      for (const key of Object.keys(valid[section])) {
        valid[section][key] = limit(input?.[section]?.[key], valid[section][key], ranges[section]);
      }
    }
    for (const [id, item] of Object.entries(stimuli)) {
      for (const key of Object.keys(variables)) {
        valid.effects[id][key] = limit(input?.effects?.[id]?.[key], valid.effects[id][key], ranges[item.mode]);
      }
    }
    return valid;
  }

  function read(storage, key, fallback = defaults) {
    try {
      const saved = storage.getItem(key);
      return normalize(saved ? JSON.parse(saved) : fallback);
    } catch (_) { return normalize(fallback); }
  }

  function write(storage, key, config) {
    try { storage.setItem(key, JSON.stringify(normalize(config))); return true; } catch (_) { return false; }
  }

  window.EelConfig = { traits, variables, actions, stimuli, ranges, defaults, normalize, read, write, draftKey, appliedKey };
})();
