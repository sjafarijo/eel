(() => {
  'use strict';

  const poses = { still: 0, scoop: 1, lift: 2, mouth: 3, twitch: 4, step: 5, swim: 6 };
  const scoop = [poses.scoop, poses.lift, poses.mouth, poses.mouth, poses.still];
  const floor = { left: 0.24, right: 0.88, top: 0.877, bottom: 0.925 };
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const lerp = (from, to, amount) => from + (to - from) * amount;

  window.AquariumCreatures ??= {};
  window.AquariumCreatures.shrimp = ({ home, beat, stay, roaming, draw, random = Math.random }) => {
    const between = (low, high) => lerp(low, high, random());
    let position = { ...home };
    let facing = home.x < 0.5 ? 1 : -1;
    let tilt = 0;
    let pose = poses.still;
    let action = 'shromp';
    let clock = 0;
    let deadline = between(...stay);
    let nextPose = between(0, beat);
    let nextTwitch = between(4, 10);
    let stroke = 0;
    let trip;

    function shromp() {
      action = 'shromp';
      deadline = clock + between(...stay);
      nextPose = clock;
      nextTwitch = clock + between(3, 9);
      stroke = 0;
      pose = poses.still;
      tilt = 0;
    }

    function pause() {
      action = 'pause';
      deadline = clock + between(1.4, 4.2);
      pose = poses.still;
      tilt = 0;
    }

    function travel(kind, stops) {
      action = kind;
      trip = { from: position, start: clock, stops };
      turnToward(stops[0]);
    }

    function turnToward(stop) {
      if (Math.abs(stop.x - position.x) > 0.012) facing = stop.x > position.x ? 1 : -1;
    }

    function pickAction(companion, shell) {
      const choice = random();
      if (choice < 0.16 && companion?.shrompingFor > 3.8) {
        const neighbor = companion.x;
        const offset = neighbor > position.x ? -0.082 : 0.082;
        const x = clamp(neighbor + offset, floor.left, floor.right);
        if (Math.abs(x - neighbor) >= 0.058) {
          travel('walk', [{ x, y: clamp(companion.y + 0.01, floor.top, floor.bottom), time: between(1.8, 3.3) }]);
          return;
        }
      }
      if (choice < 0.33) return pause();

      const x = clamp(position.x + between(0.056, roaming) * (random() < 0.5 ? -1 : 1), floor.left, floor.right);
      const ground = { x, y: between(floor.top, floor.bottom), time: between(1.8, 3.9) };
      if (choice < 0.78) return travel('walk', [ground]);

      if (choice < 0.93) {
        const ledge = shell && random() < 0.6
          ? { x: shell.x, y: shell.y - 0.041, rise: 0.038 }
          : { x: 0.615, y: 0.787, rise: 0.047 };
        const side = position.x <= ledge.x ? -1 : 1;
        const foot = { x: clamp(ledge.x + side * 0.055, floor.left, floor.right), y: floor.top };
        const perch = { x: ledge.x + side * 0.012, y: ledge.y + ledge.rise * 0.42 };
        travel('climb', [
          { ...foot, time: between(1.9, 3.5) },
          { ...perch, time: between(0.8, 1.6) },
          { ...ledge, time: 0.6 },
          { ...ledge, time: between(1.8, 3.5), hold: true },
          { ...perch, time: 0.8 },
          { ...foot, time: 1.2 },
          ground
        ]);
        return;
      }
      travel('swim', [{ ...ground, time: between(1.35, 2.1), hop: between(0.105, 0.18) }]);
    }

    function updateTrip() {
      while (trip.stops.length && clock - trip.start >= trip.stops[0].time) {
        const reached = trip.stops.shift();
        position = { x: reached.x, y: reached.y };
        trip.from = position;
        trip.start += reached.time;
        if (trip.stops.length) turnToward(trip.stops[0]);
      }
      if (!trip.stops.length) return shromp();
      const stop = trip.stops[0];
      const progress = (clock - trip.start) / stop.time;
      const arc = stop.hop ? Math.sin(progress * Math.PI) * stop.hop : 0;
      const step = Math.floor((clock - trip.start) * 6 + 0.001);
      position = { x: lerp(trip.from.x, stop.x, progress), y: lerp(trip.from.y, stop.y, progress) - arc };
      tilt = stop.hop ? lerp(-14, 11, progress) : stop.hold ? 0 : Math.sign(stop.y - trip.from.y) * 5;
      pose = stop.hold ? scoop[Math.floor(step / 2) % scoop.length]
        : stop.hop ? poses.swim : step % 2 ? poses.step : poses.still;
    }

    function render() {
      draw({ ...position, facing, tilt, pose, action });
    }

    render();
    return {
      tick({ delta, companion, shell }) {
        clock += delta;
        if (action === 'shromp' && clock >= deadline) pickAction(companion, shell);
        if (action === 'pause' && clock >= deadline) shromp();
        if (action === 'shromp' && clock >= nextPose) {
          if (clock >= nextTwitch) {
            pose = poses.twitch;
            nextTwitch = clock + between(3.8, 10.5);
          } else {
            pose = scoop[stroke];
            stroke = (stroke + 1) % scoop.length;
          }
          nextPose += between(beat * 0.7, beat * 1.35);
        }
        if (action === 'walk' || action === 'climb' || action === 'swim') updateTrip();
        render();
      },
      snapshot() {
        return { ...position, action, shrompingFor: action === 'shromp' ? deadline - clock : 0 };
      }
    };
  };
})();
