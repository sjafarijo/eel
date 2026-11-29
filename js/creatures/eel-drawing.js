(() => {
  'use strict';

  function eelDrawing(world) {
    const canvas = world.querySelector('.eel-motion');
    const context = canvas.getContext('2d');
    const cels = Object.fromEntries([...world.querySelectorAll('[data-pose]')].map(image => [image.dataset.pose, image]));
    const rock = world.querySelector('.rock-mask');
    const layout = getComputedStyle(world);
    const fraction = name => parseFloat(layout.getPropertyValue(name)) / 100;
    const home = { x: fraction('--eel-home-x'), y: fraction('--eel-home-y') };
    const width = fraction('--eel-width') * canvas.width;
    const rockWidth = fraction('--rock-width') * canvas.width;
    const rockX = fraction('--rock-x') * canvas.width;
    const rockY = fraction('--rock-y') * canvas.height;
    home.x += width / canvas.width * 0.075;
    home.y += width / canvas.height * (98 / 448) * 0.65;
    const rightHome = { x: 0.891, y: 0.719 };
    const buffer = document.createElement('canvas');
    const strips = buffer.getContext('2d');
    const padding = 10;
    let previousDraw;
    let cheek;

    function draw({ x, y, axis, spine, pose, angle, wave, phase, contraction, submerged }) {
      const image = cels[pose];
      if (!image.naturalWidth || !rock.naturalWidth) return;
      const signature = submerged ? 'hidden' : [pose, x.toFixed(4), y.toFixed(4), axis.toFixed(3), angle.toFixed(2),
        wave.toFixed(2), wave ? phase.toFixed(2) : 0, contraction.toFixed(3), Boolean(spine)].join('|');
      if (signature === previousDraw) return;
      previousDraw = signature;
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (submerged) return;

      const sourceWidth = image.naturalWidth;
      const sourceHeight = image.naturalHeight;
      const scale = width / sourceWidth;
      const height = sourceHeight * scale;
      let drawing = image;
      let extraY = 0;

      if (wave > 0) {
        if (buffer.width !== sourceWidth || buffer.height !== sourceHeight + padding * 2) {
          buffer.width = sourceWidth;
          buffer.height = sourceHeight + padding * 2;
        }
        strips.clearRect(0, 0, buffer.width, buffer.height);

        // A wave travels from the head toward the tail through the same ink drawing.
        for (let column = 0; column < sourceWidth; column += 5) {
          const length = Math.min(5, sourceWidth - column);
          const alongBody = (column + length / 2) / sourceWidth;
          const bend = Math.sin(alongBody * 9 - phase) * wave * (0.28 + alongBody * 0.72);
          strips.drawImage(image, column, 0, length, sourceHeight,
            column, padding + Math.round(bend), length, sourceHeight);
        }
        drawing = buffer;
        extraY = padding * scale;
      }

      const pivotX = width * 0.075;
      const pivotY = height * 0.65;
      const facing = axis > 0 ? -1 : 1;
      const radians = angle * Math.PI / 180;
      // The cheek sits between the mouth and the eye in the existing cels.
      const cheekX = (24 * scale - pivotX) * facing * (1 - contraction);
      const cheekY = (68 * scale - pivotY) * (1 + contraction * 0.22);
      cheek = {
        x: x + (cheekX * Math.cos(radians) - cheekY * Math.sin(radians)) / canvas.width,
        y: y + (cheekX * Math.sin(radians) + cheekY * Math.cos(radians)) / canvas.height,
        radiusX: 14 * scale / canvas.width,
        radiusY: 9 * scale / canvas.height
      };
      if (spine) drawAlongSpine(drawing, spine, x, y, axis, scale, pivotX, pivotY, extraY, angle, contraction);
      else {
        context.save();
        context.translate(x * canvas.width, y * canvas.height);
        context.rotate(radians);
        context.scale(facing * (1 - contraction), 1 + contraction * 0.22);
        context.drawImage(drawing, -pivotX, -pivotY - extraY, width, height + extraY * 2);
        context.restore();
      }

      // Let the notebook show through the ink rock while still hiding the eel behind it.
      context.globalCompositeOperation = 'destination-out';
      context.drawImage(rock, rockX, rockY, rockWidth, rockWidth * rock.naturalHeight / rock.naturalWidth);
      context.globalCompositeOperation = 'source-over';
    }

    function drawAlongSpine(image, spine, x, y, axis, scale, pivotX, pivotY, extraY, tilt, contraction) {
      const canvasWidth = canvas.width;
      const canvasHeight = canvas.height;
      const imageWidth = image.naturalWidth ?? image.width;
      const imageHeight = image.naturalHeight ?? image.height;
      const head = spine(0);
      const size = 7;
      // Bend the original cel along the trail, laying tail sections down before the face.
      for (let end = imageWidth; end > 0; end -= size) {
        const start = Math.max(0, end - size);
        const sizeHere = end - start;
        const middle = (start + end) / 2;
        const along = (middle * scale - pivotX) * (1 - contraction) / canvasWidth;
        const point = spine(along);
        const before = spine(along - 0.009);
        const after = spine(along + 0.009);
        const tangentX = (after.x - before.x) * canvasWidth;
        const tangentY = (after.y - before.y) * canvasHeight;
        const radians = Math.atan2(tangentY, tangentX) + tilt * Math.PI / 540;
        context.save();
        context.translate((point.x + x - head.x) * canvasWidth, (point.y + y - head.y) * canvasHeight);
        context.rotate(radians);
        context.scale(1, axis > 0 ? -1 : 1);
        const bandWidth = sizeHere * scale * (1 - contraction) + 2.4;
        context.drawImage(image, start, 0, sizeHere, imageHeight,
          -bandWidth / 2, -pivotY - extraY, bandWidth, imageHeight * scale);
        context.restore();
      }
    }

    return { draw, home, rightHome, cheek: () => previousDraw === 'hidden' ? null : cheek };
  }

  window.AquariumDrawings = { ...window.AquariumDrawings, eel: eelDrawing };
})();
