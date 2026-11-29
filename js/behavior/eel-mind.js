(() => {
  'use strict';

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function create(config, random = Math.random) {
    const engine = window.AquariumBehavior.create({ config, stimuli: window.EelConfig.stimuli, random });
    let action = 'shelter';
    let nextDecision = 0.5;
    let settle = 0;
    let quietTime = 0;
    let orient = 0;
    let arrived = false;

    const interval = ([min, max]) => min + (max - min) * random();

    function sense(input, motion) {
      const { delta, near, startled, annoyed, gesture, stroke, conditions, stimuli = [], probe } = input;
      quietTime = near || startled || annoyed ? 0 : quietTime + delta;
      const phFit = 1 - Math.abs(conditions.ph - config.water.ph) / config.water.phTolerance;
      const warmth = 1 - Math.abs(conditions.temperature - config.water.temperature) / config.water.temperatureTolerance;
      const inputs = [
        ['hunger', grumpiness(input.care)], ['dirt', input.care?.dirt ?? 0],
        ['presence', near ? 1 : 0],
        ['stroke', near ? stroke.strength : 0],
        ['repeated-stroke', near && stroke.repeated ? stroke.strength : 0],
        [gesture, near || gesture === 'away' ? 1 : 0],
        ['startle', startled ? 1 : 0], ['taps', annoyed ? 1 : 0],
        ['dim', conditions.dim ? 1 : 0],
        ['ph', clamp(phFit, -1, 1)], ['temperature', clamp(warmth, -1, 1)],
        ['quiet', motion.action ? 0 : clamp((quietTime - 32) / 40, 0, 1)],
        ['sheltering', motion.action ? 0 : 1],
        ['swimming', motion.action === 'swim' ? 1 : motion.action === 'peek' ? 0.38 : 0],
        ['finishing', arrived ? 1 : 0],
        ...stimuli.map(id => [id, 1])
      ];
      if (probe) inputs.push([probe, 1]);
      arrived = false;

      const { curiosity: beforeCuriosity, stimulation: beforeStimulation } = engine.values;
      engine.step(delta, inputs);
      const { curiosity, stimulation } = engine.values;
      const noticed = Math.max(0, (curiosity - beforeCuriosity) * 3.8 + (stimulation - beforeStimulation) * 2);
      orient = clamp(orient * Math.exp(-delta * 1.65) + noticed, 0, 1);
    }

    function grumpiness(care) {
      return care ? clamp((care.hunger - 1) / 2, 0, 1) * care.grump : 0;
    }

    function candidates(motion, grumpy) {
      const { trust, anxiety, curiosity, stimulation, energy } = engine.values;
      const { shyness, attachment } = config.traits;
      const { action: underway, age = 0 } = motion;
      const outside = underway ? Math.min(1, age / 3) : 0;
      const peeking = underway === 'peek';
      const swimming = underway === 'swim';
      const calm = anxiety < 0.53;
      const ready = !underway && settle === 0 && calm;
      return {
        shelter: {
          available: !underway,
          score: 0.53 + grumpy * 0.55 + shyness * 0.38 + attachment * 0.26 + anxiety * 0.48
            + (1 - energy) * 0.24 - trust * 0.55 - curiosity * 0.41
        },
        investigate: {
          available: !underway && anxiety < 0.63,
          score: 0.31 - grumpy * 0.28 + curiosity * 0.83 + trust * 0.37 + stimulation * 0.13 - anxiety * 0.67 - shyness * 0.15
        },
        peek: {
          available: peeking || (ready && curiosity > 0.39 && trust + curiosity > 0.78),
          continuing: peeking,
          score: 0.12 - grumpy * 0.36 + trust * 1.03 + curiosity * 0.88 + energy * 0.30 - anxiety * 0.94
            - shyness * 0.38 - attachment * 0.31 + (peeking ? 0.39 : 0)
        },
        swim: {
          available: swimming || (ready && energy > 0.53 && anxiety < 0.33
            && (trust > 0.62 && curiosity > 0.62 || curiosity > 0.79)),
          continuing: swimming,
          score: 0.03 - grumpy * 0.48 + trust * 1.12 + curiosity * 0.94 + energy * 0.80 - anxiety * 1.18
            - shyness * 0.61 - attachment * 0.51 - stimulation * 0.34 + (swimming ? 0.48 : 0)
        },
        hesitate: {
          available: Boolean(underway) && age > 0.53 && age < 6.5 && !motion.paused,
          score: 0.37 + anxiety * 1.03 + shyness * 0.43 + attachment * 0.36 + stimulation * 0.23
            - trust * 0.53 + (age < 2.6 ? 0.20 : 0)
        },
        retreat: {
          available: anxiety > (underway ? 0.32 : 0.55) || Boolean(underway && energy < 0.28),
          continuing: Boolean(underway),
          score: 0.02 + anxiety * 2.15 + shyness * 0.25 + attachment * 0.18 + outside * 0.23
            + (1 - energy) * 0.31 - trust * 0.67
        }
      };
    }

    function tick(input, motion = {}) {
      const { delta } = input;
      sense(input, motion);
      settle = Math.max(0, settle - delta);
      nextDecision -= delta;
      const grumpy = grumpiness(input.care);
      engine.score(candidates(motion, grumpy));

      let decision = null;
      const startled = input.startled || input.annoyed || input.stimuli?.some(id => id === 'startle' || id === 'taps');
      const urgent = startled && !motion.reversing;
      if (!motion.reversing && (nextDecision <= 0 || urgent)) {
        const selected = engine.choose() ?? (motion.action || 'shelter');
        const hold = config.timing.hold[selected] ? interval(config.timing.hold[selected]) : 0;
        const changed = selected !== action;
        action = selected;
        nextDecision = Math.max(hold, interval(config.timing.decisionInterval));
        if (action === 'retreat' && (changed || motion.action)) {
          const fear = engine.values.anxiety;
          decision = { action, hold: hold * (0.65 + fear * 1.10), fear };
          engine.coolDown(action);
        } else if (action === 'hesitate' || action === 'investigate') {
          decision = { action, hold };
          engine.coolDown(action);
        } else if (!motion.action && (action === 'peek' || action === 'swim')) {
          decision = { action };
          nextDecision = Math.max(nextDecision, 1.12);
          engine.coolDown(action);
        }
      }

      const { trust, curiosity, anxiety, stimulation, energy } = engine.values;
      return {
        decision, orient, grumpy,
        reach: clamp((trust * 0.66 + curiosity * 0.62 - anxiety * 0.70 - 0.33)
          + (action === 'investigate' ? 0.33 : 0) + orient * 0.42, 0, 1),
        ease: clamp(1 - anxiety * 1.25 - grumpy * 0.25, 0, 1),
        energy,
        stimulation
      };
    }

    function arrive() {
      arrived = true;
      settle = interval(config.timing.hold.settle);
      action = 'shelter';
      nextDecision = interval(config.timing.decisionInterval);
    }

    return {
      tick, arrive,
      reconfigure(next) { config = next; engine.reconfigure(next); },
      snapshot() { return { action, ...engine.snapshot() }; }
    };
  }

  window.AquariumEelMind = { create };
})();
