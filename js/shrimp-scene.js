(() => {
  'use strict';

  const world = document.querySelector('.world');
  const shell = world.querySelector('.offered-shell');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const frameMs = 160;
  const contactX = 0.038;
  const contactY = 0.038;
  const pauseFrames = Math.ceil(1000 / frameMs);
  const cooldownFrames = Math.ceil(6500 / frameMs);
  const sprites = [...world.querySelectorAll('.shrimp')];
  let frozen = 0;
  let cooldown = 0;
  let separated = true;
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
        sprite.style.setProperty('--shrimp-facing', frame.facing);
        sprite.style.transform = `translate(-50%, -93%) scaleX(${frame.facing}) rotate(${frame.tilt}deg)`;
      }
      previous = frame;
    } });
  }

  const shrimp = sprites.map((sprite, index) => makeShrimp(sprite, habits[index]));

  function tick() {
    if (frozen > 0) {
      frozen--;
      if (frozen > 0) return;
      sprites.forEach(sprite => sprite.classList.remove('shrimp-bumped'));
    }
    if (cooldown > 0) cooldown--;
    const x = parseFloat(shell.style.getPropertyValue('--shell-x')) / 100;
    const y = parseFloat(shell.style.getPropertyValue('--shell-y')) / 100;
    const perch = !shell.hidden && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    const companions = shrimp.map(creature => creature.snapshot());
    shrimp.forEach((creature, index) => creature.tick({
      delta: frameMs / 1000, companion: companions[1 - index], shell: perch
    }));
    const [a, b] = shrimp.map(creature => creature.snapshot());
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    if (dx > contactX * 1.65 || dy > contactY * 1.65) separated = true;
    const moved = a.x !== companions[0].x || a.y !== companions[0].y
      || b.x !== companions[1].x || b.y !== companions[1].y;
    if (separated && !cooldown && moved && dx < contactX && dy < contactY) {
      separated = false;
      frozen = pauseFrames;
      cooldown = cooldownFrames;
      sprites.forEach(sprite => sprite.classList.add('shrimp-bumped'));
    }
  }

  function syncClock() {
    clearInterval(timer);
    if (motion.matches) {
      frozen = 0;
      sprites.forEach(sprite => sprite.classList.remove('shrimp-bumped'));
    }
    if (!document.hidden && !motion.matches) timer = setInterval(tick, frameMs);
  }

  document.addEventListener('visibilitychange', syncClock);
  motion.addEventListener('change', syncClock);
  syncClock();
})();
