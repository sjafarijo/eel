(() => {
  'use strict';

  const world = document.querySelector('.world');
  const shell = world.querySelector('.offered-shell');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const frameMs = 200;
  const habits = [
    { home: { x: 0.315, y: 0.895 }, beat: 0.21, stay: [9, 16], roaming: 0.19 },
    { home: { x: 0.745, y: 0.923 }, beat: 0.34, stay: [6.8, 12.5], roaming: 0.25 }
  ];
  let timer;

  function makeShrimp(sprite, habits) {
    let previous = {};
    return window.AquariumCreatures.shrimp({ ...habits, draw(frame) {
      if (frame.x !== previous.x) sprite.style.left = `${frame.x * 100}%`;
      if (frame.y !== previous.y) sprite.style.top = `${frame.y * 100}%`;
      if (frame.pose !== previous.pose) sprite.style.backgroundPositionX = `${frame.pose * 100 / 6}%`;
      if (frame.facing !== previous.facing || frame.tilt !== previous.tilt) {
        sprite.style.transform = `translate(-50%, -93%) scaleX(${frame.facing}) rotate(${frame.tilt}deg)`;
      }
      previous = frame;
    } });
  }

  const shrimp = [...world.querySelectorAll('.shrimp')].map((sprite, index) => makeShrimp(sprite, habits[index]));

  function tick() {
    const x = parseFloat(shell.style.getPropertyValue('--shell-x')) / 100;
    const y = parseFloat(shell.style.getPropertyValue('--shell-y')) / 100;
    const perch = !shell.hidden && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    const companions = shrimp.map(creature => creature.snapshot());
    shrimp.forEach((creature, index) => creature.tick({
      delta: frameMs / 1000, companion: companions[1 - index], shell: perch
    }));
  }

  function syncClock() {
    clearInterval(timer);
    if (!document.hidden && !motion.matches) timer = setInterval(tick, frameMs);
  }

  document.addEventListener('visibilitychange', syncClock);
  motion.addEventListener('change', syncClock);
  syncClock();
})();
