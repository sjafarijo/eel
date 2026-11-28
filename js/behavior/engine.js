(() => {
  'use strict';

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  // The kernel knows only variable names, sustained or one-shot inputs, and scored choices.
  function create({ config, stimuli, random = Math.random }) {
    const values = { ...config.baselines };
    const cooldowns = {};
    let impulses = {};

    function reconfigure(next) {
      config = next;
      for (const [name, baseline] of Object.entries(config.baselines)) values[name] ??= baseline;
    }

    function step(seconds, inputs) {
      const changes = {};
      for (const [name, intensity] of inputs) {
        const definition = stimuli[name];
        if (!definition || !intensity) continue;
        const sensitivity = 1 + ((config.traits?.sensitivity ?? 0.5) - 0.5) * (definition.sensitivity ?? 0);
        const scale = intensity * sensitivity * (definition.mode === 'rate' ? seconds : 1);
        for (const [variable, effect] of Object.entries(config.effects[name])) {
          changes[variable] = (changes[variable] ?? 0) + effect * scale;
        }
      }
      for (const [name, baseline] of Object.entries(config.baselines)) {
        const returnToBaseline = 1 - Math.exp(-config.recovery[name] * seconds);
        values[name] = clamp(values[name] + (baseline - values[name]) * returnToBaseline + (changes[name] ?? 0), 0, 1);
      }
      for (const key of Object.keys(cooldowns)) cooldowns[key] = Math.max(0, cooldowns[key] - seconds);
    }

    function score(candidates) {
      impulses = {};
      for (const [name, candidate] of Object.entries(candidates)) {
        const weight = config.weights[name] ?? 1;
        const blocked = !candidate.available || !weight || (!candidate.continuing && (cooldowns[name] ?? 0) > 0);
        impulses[name] = { score: Math.max(0, candidate.score) * weight, available: !blocked };
      }
      return impulses;
    }

    function choose() {
      const pool = Object.entries(impulses).filter(([, value]) => value.available);
      if (!pool.length) return null;
      const best = Math.max(...pool.map(([, item]) => item.score));
      const temperature = Math.max(0.02, config.timing.randomness);
      const weights = pool.map(([, item]) => Math.exp((item.score - best) / temperature));
      let draw = random() * weights.reduce((sum, weight) => sum + weight, 0);
      for (let index = 0; index < pool.length; index++) {
        draw -= weights[index];
        if (draw <= 0) return pool[index][0];
      }
      return pool.at(-1)[0];
    }

    function coolDown(action, seconds = config.timing.cooldown[action] ?? 0) {
      if (action) cooldowns[action] = Math.max(cooldowns[action] ?? 0, seconds);
    }

    function snapshot() {
      return { values: { ...values }, impulses: { ...impulses }, cooldowns: { ...cooldowns } };
    }

    return { values, step, score, choose, coolDown, snapshot, reconfigure };
  }

  window.AquariumBehavior = { create };
})();
