(() => {
  'use strict';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const between = (min, max) => min + Math.random() * (max - min);
  const ease = (value, goal, speed, delta) => {
    if (Math.abs(value - goal) < 0.0001) return goal;
    return value + (goal - value) * Math.min(1, speed * delta);
  };
  const frames = ['still', 'bend', 'stretch', 'bend'];
  const RATIO = 2.1;
  const turnX = 0.245;
  const turnY = 0.535;
  const turnRadius = 0.096;
  const approaches = [
    [[1.3, 0.449, 0.609], [2.6, 0.400, 0.539], [3.8, 0.349, 0.425], [5.4, 0.298, 0.351]],
    [[1.5, 0.925, 0.687], [2.7, 0.94, 0.574], [4.2, 0.867, 0.378], [5.8, 0.672, 0.295],
      [7.5, 0.454, 0.308], [8.8, 0.315, 0.331]]
  ];
  const peeks = [
    [[1.15, 0.455, 0.622, -1], [2.35, 0.414, 0.573, -1], [3.15, 0.411, 0.566, -1]],
    [[1.15, 0.912, 0.704, 1], [2.35, 0.940, 0.649, 1], [3.15, 0.943, 0.639, 1]]
  ];

  function circleFrom(time) {
    const points = [];
    // A full circle, then the lower half again so the head straightens toward the rock.
    for (let step = 0; step <= 36; step++) {
      const angle = -Math.PI / 2 - step * Math.PI / 12;
      points.push([time + step * 0.22, turnX + turnRadius * Math.cos(angle),
        turnY + turnRadius * RATIO * Math.sin(angle)]);
    }
    return points;
  }

  function makeTrail(points, backwards) {
    const lengths = [0];
    for (let index = 1; index < points.length; index++) {
      const [, x, y] = points[index];
      const [, lx, ly] = points[index - 1];
      lengths.push(lengths[index - 1] + Math.hypot(x - lx, (y - ly) / RATIO));
    }

    function at(distance) {
      if (distance <= 0) return { x: points[0][1] + backwards * -distance, y: points[0][2] };
      const last = lengths.length - 1;
      if (distance >= lengths[last]) {
        const end = points[last];
        const prior = points[last - 1];
        const extra = (distance - lengths[last]) / (lengths[last] - lengths[last - 1]);
        return { x: end[1] + (end[1] - prior[1]) * extra, y: end[2] + (end[2] - prior[2]) * extra };
      }
      let low = 1;
      let high = last;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (lengths[middle] < distance) low = middle + 1;
        else high = middle;
      }
      const amount = (distance - lengths[low - 1]) / (lengths[low] - lengths[low - 1]);
      return {
        x: points[low - 1][1] + (points[low][1] - points[low - 1][1]) * amount,
        y: points[low - 1][2] + (points[low][2] - points[low - 1][2]) * amount
      };
    }

    return (segment, amount) => {
      const head = lengths[segment - 1] + (lengths[segment] - lengths[segment - 1]) * amount;
      return distance => at(head - distance);
    };
  }

  function mountEel({ draw, home, rightHome, splash, emerge, config }) {
    const exits = [home, rightHome];
    const mind = window.AquariumEelMind.create(config);
    let side = 0;
    let recovery = 0;
    let hidden = 0;
    let shiver = 0;
    let attention = 0;
    let reach = 0;
    let blinkIn = between(4, 10);
    let blinkHold = 0;
    let gestureMode = 'still';
    let gestureTime = 0;
    let tilt = 0;
    let followX = 0;
    let followY = 0;
    let mealReadiness = 0.8;
    let noseAngle = 0;
    let phase = between(0, 2 * Math.PI);
    const rhythm = between(1.75, 3.2);
    let trip;
    let position = { ...home, axis: -1 };

    function beginTrip(action) {
      const lap = action === 'swim';
      const destination = lap ? 1 : side;
      const end = exits[destination];
      const first = [0, position.x, position.y, side ? 1 : -1];
      let points;
      let trail;
      let emergeAt;
      if (lap) {
        const approach = approaches[side];
        const circle = circleFrom(approach.at(-1)[0] + 1.15);
        // Allow the entire body to clear the rock before reporting emergence.
        emergeAt = circle[0][0] + 3.3;
        const turnEnd = circle.at(-1)[0];
        points = [first, ...approach, ...circle,
          [turnEnd + 1.6, 0.392, 0.708], [turnEnd + 3.1, 0.580, 0.682],
          [turnEnd + 4.9, 0.786, 0.680], [turnEnd + 6.3, end.x, end.y]];
        trail = makeTrail(points, side ? -1 : 1);
      } else {
        points = [first, ...peeks[side], [5.4, end.x, end.y, side ? 1 : -1]];
      }
      trip = {
        action, age: 0, points, trail, destination, reverse: false, splashed: false,
        splashAt: side ? 4.35 : 4.55, emergeAt, hesitateFor: 0
      };
    }

    function finishTrip(destination) {
      side = destination;
      trip = null;
      reach = 0;
      mind.arrive();
    }

    function travel(delta) {
      const last = trip.points.at(-1);
      const emergence = clamp(trip.age / 1.6, 0, 1);
      const speed = trip.reverse ? -4.1 : trip.hesitateFor > 0 ? -0.42
        : 0.48 + 0.52 * emergence;
      trip.hesitateFor = Math.max(0, trip.hesitateFor - delta);
      trip.age = clamp(trip.age + speed * delta, 0, last[0]);
      if (trip.trail && !trip.reverse && !trip.splashed && trip.age >= trip.splashAt) {
        trip.splashed = true;
        splash?.();
      }
      if (!trip.reverse && trip.age >= trip.emergeAt) {
        trip.emergeAt = undefined;
        emerge?.();
      }
      if (trip.age === 0 || trip.age === last[0]) {
        finishTrip(trip.age === 0 ? side : trip.destination);
        return exits[side];
      }

      const index = trip.points.findIndex(point => point[0] >= trip.age);
      const first = trip.points[index - 1];
      const next = trip.points[index];
      const portion = (trip.age - first[0]) / (next[0] - first[0]);
      const mix = channel => first[channel] + (next[channel] - first[channel]) * portion;
      const spine = trip.trail?.(index, portion);
      return { x: mix(1), y: mix(2), axis: spine ? (side ? 1 : -1) : mix(3), spine };
    }

    function tick(input) {
      const { delta, near, gesture, stroke, target, reducedMotion } = input;
      const motion = trip ? {
        action: trip.action, age: trip.age, paused: trip.hesitateFor > 0, reversing: trip.reverse
      } : {};
      const { decision, orient, reach: approach, ease: calm, energy, stimulation, grumpy = 0 } = mind.tick(input, motion);

      recovery = Math.max(0, recovery - delta);
      shiver = Math.max(0, shiver - delta * 2.9);
      if (!recovery) hidden = Math.max(0, hidden - delta * 1.4);
      if (decision?.action === 'retreat') {
        recovery = decision.hold;
        shiver = clamp(decision.fear * 1.18, 0.3, 1);
        hidden = decision.fear > 0.82 ? 1 : 0;
        if (trip) trip.reverse = true;
        gestureTime = 0;
      } else if (decision?.action === 'hesitate' && trip) {
        trip.hesitateFor = decision.hold;
      } else if (decision?.action === 'peek' || decision?.action === 'swim') {
        beginTrip(decision.action);
      }

      const movement = recovery ? 0 : Math.max(stroke.cheek ?? 0,
        stroke.strength * (0.38 + calm * 0.62), orient * 0.73);
      attention = ease(attention, movement, 5.5, delta);
      const encouragement = !trip && !recovery ? approach : 0;
      reach = ease(reach, encouragement, encouragement > reach ? 1.7 : 2.7, delta);
      gestureTime = Math.max(0, gestureTime - delta);
      const canFollow = reach > 0.30 && gesture === 'away';
      if (!recovery && (canFollow || near && gesture !== 'still' && gesture !== 'away')) {
        gestureMode = gesture;
        gestureTime = canFollow ? 1.4 : 1.2;
      }
      const canTilt = gestureTime > 0 && gestureMode === 'circle';
      tilt = ease(tilt, canTilt ? -6 : 0, 2, delta);
      const route = trip ? travel(delta) : exits[side];
      const axis = route.axis ?? (side ? 1 : -1);
      const away = gestureTime > 0 && gestureMode === 'away';
      mealReadiness = trip || recovery ? 0 : clamp(0.55 + calm * 0.42 - (config?.traits?.shyness ?? 0.67) * 0.20, 0, 1);
      const bait = !trip && !recovery && input.care?.food;
      const attentionTarget = bait || target;
      const dx = attentionTarget ? attentionTarget.x - route.x : 0;
      const dy = attentionTarget ? attentionTarget.y - route.y : 0;
      const watching = attentionTarget && !recovery && !trip && !input.startled && !input.annoyed
        && (away || Math.hypot(dx, dy / RATIO) < 0.135);
      const interest = bait && watching ? 0.85 : watching ? (0.37 + 0.63 * calm) * (away ? 1 : 0.66 + attention * 0.34) : 0;
      // Lean toward the point of contact while keeping the body anchored in shelter.
      followX = ease(followX, clamp(dx * 0.55, -0.031, 0.031) * interest, 3.5, delta);
      followY = ease(followY, clamp(dy * 0.6, -0.050, 0.050) * interest, 3.5, delta);
      noseAngle = ease(noseAngle, axis * clamp(dy * 140, -13, 13) * interest, 3.8, delta);

      phase += delta * (rhythm + attention * 1.65 + stimulation * 0.35 + (trip ? 2.15 : 0));
      const wavyGesture = gestureTime > 0 && gestureMode === 'wave';
      const sway = reducedMotion ? 0 : (0.14 + attention) * Math.sin(phase * 0.82 + Math.sin(phase * 0.38) * 0.7);
      const tuck = reducedMotion ? 0 : attention * Math.max(0, Math.sin(phase * 0.55 - 0.8)) ** 2;
      const grumpyTuck = reducedMotion ? 0 : grumpy * Math.max(0, Math.sin(phase * 0.43)) ** 3;
      const nibble = reducedMotion || trip || recovery || !input.care?.nibble ? 0 : 0.004 * Math.sin(phase * 13);
      const peek = trip ? 0 : reach * 0.028 - shiver * 0.024 - tuck * 0.012 + orient * 0.008
        - grumpyTuck * 0.012 + (bait ? 0.009 : 0) + nibble;
      position = {
        x: route.x + axis * peek + followX,
        y: route.y - reach * 0.014 + shiver * 0.028 + followY + sway * 0.006
          - (trip ? 0 : orient * 0.008) + (wavyGesture && !reducedMotion ? Math.sin(phase * 1.5) * 0.005 : 0),
        axis,
        spine: route.spine
      };

      blinkIn -= delta;
      if (blinkIn <= 0) {
        blinkHold = 0.24;
        blinkIn = between(5, 12) * (0.65 + energy * 0.42);
      }
      let pose = 'still';
      if (blinkHold > 0) {
        pose = 'blink';
        blinkHold -= delta;
      } else if (!reducedMotion && (trip || wavyGesture)) {
        pose = frames[Math.floor(phase * 0.8) % frames.length];
      }
      const wave = reducedMotion ? 0 : clamp(Math.round(attention * 6 + (trip ? 5 : 0) + (wavyGesture ? 2 : 0)), 0, 10);
      draw({ ...position, pose, angle: reducedMotion ? 0 : noseAngle + tilt + sway * 2.5,
        wave, phase, contraction: tuck * 0.065 + grumpyTuck * 0.055 - Math.max(0, axis * followX) * 2,
        submerged: hidden > 0.5 });
    }

    return {
      tick, head: () => position, homeHead: () => exits[side],
      mealReadiness: () => mealReadiness,
      snapshot: mind.snapshot,
      configure(next) { config = next; mind.reconfigure(next); }
    };
  }

  window.AquariumCreatures = { ...window.AquariumCreatures, eel: mountEel };
})();
