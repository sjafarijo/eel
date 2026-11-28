(() => {
  'use strict';

  const storage = window.AquariumSession.storage;

  const KEY = 'aquarium-glass-wipe-v1';
  const DRAWINGS_KEY = 'aquarium-marker-v1';
  const canvas = document.querySelector('.wall-ink');
  const ink = canvas.getContext('2d');
  const description = document.querySelector('#wall-description');
  const images = Object.fromEntries([...document.querySelectorAll('[data-mark]')].map(img => [img.dataset.mark, img]));
  const dim = 64;
  let erased = new Set();
  let lines = [];
  let activeLine;
  let pointerId;
  const marker = document.querySelector('#marker');
  let report;
  let previous;
  let frame = 0;
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    if (Array.isArray(saved)) erased = new Set(saved.filter(cell => Number.isInteger(cell) && cell >= 0 && cell < dim * dim));
  } catch (_) {}

  try {
    const saved = JSON.parse(storage.getItem(DRAWINGS_KEY));
    if (Array.isArray(saved)) {
      lines = saved.filter(line => Array.isArray(line) && line.every(point =>
        Array.isArray(point) && point.length === 2 && point.every(v => Number.isInteger(v) && v >= 0 && v <= 1000)
      ));
    }
  } catch (_) {}

  function saveDrawings() {
    try { storage.setItem(DRAWINGS_KEY, JSON.stringify(lines)); } catch (_) {}
  }

  function save() {
    try { storage.setItem(KEY, JSON.stringify([...erased])); } catch (_) {}
  }

  function paintMark(name, x, y, scale) {
    const img = images[name];
    if (!img.naturalWidth) return;
    const width = canvas.width * scale;
    ink.drawImage(img, canvas.width * x, canvas.height * y, width, width * img.naturalHeight / img.naturalWidth);
  }

  function paintReport(compact, pixelsPerCssPixel) {
    if (!report) return;
    const font = compact ? 9.5 * pixelsPerCssPixel : canvas.width * 0.0165;
    ink.fillStyle = '#4f4734';
    ink.font = `italic ${font}px Georgia, serif`;
    const startX = canvas.width * (compact ? 0.51 : 0.688);
    const lineWidth = canvas.width * (compact ? 0.43 : 0.25);
    let y = canvas.height * (compact ? 0.30 : 0.176);
    ink.save();
    ink.translate(startX, y);
    ink.rotate(-0.035);
    ink.fillText(report.time, 0, 0);
    y = font * 1.38;
    let line = '';
    for (const word of report.text.split(' ')) {
      const text = line ? `${line} ${word}` : word;
      if (line && ink.measureText(text).width > lineWidth) {
        ink.fillText(line, 0, y);
        line = word;
        y += font * 1.22;
      } else line = text;
    }
    ink.fillText(line, 0, y);
    ink.fillText('— Night observer', 0, y + font * 1.42);
    ink.restore();
  }

  function paint() {
    frame = 0;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    canvas.width = Math.min(1160, Math.ceil(bounds.width * Math.min(devicePixelRatio, 2)));
    canvas.height = Math.round(canvas.width * bounds.height / bounds.width);
    ink.clearRect(0, 0, canvas.width, canvas.height);
    const compact = bounds.width < 500;
    if (compact) {
      paintMark('heading', 0.221, 0.153, 0.57);
      paintMark('light', 0.132, 0.256, 0.198);
      paintMark('graph', 0.19, report ? 0.531 : 0.434, 0.198);
      paintMark('sighting', report ? 0.156 : 0.612, 0.335, 0.242);
    } else {
      paintMark('heading', 0.258, 0.164, 0.38);
      paintMark('light', 0.198, 0.280, 0.125);
      paintMark('graph', 0.227, 0.454, 0.156);
      if (report) paintMark('sighting', 0.432, 0.291, 0.166);
      else paintMark('sighting', 0.736, 0.176, 0.154);
    }
    paintReport(compact, canvas.width / bounds.width);

    const cellWidth = canvas.width / dim;
    const cellHeight = canvas.height / dim;
    ink.globalCompositeOperation = 'destination-out';
    for (const cell of erased) {
      ink.fillRect(Math.floor((cell % dim) * cellWidth), Math.floor(Math.floor(cell / dim) * cellHeight),
        Math.ceil(cellWidth) + 1, Math.ceil(cellHeight) + 1);
    }
    ink.globalCompositeOperation = 'source-over';
    drawMarker(bounds);
  }

  function drawMarker(bounds) {
    ink.lineWidth = Math.max(2, canvas.width / bounds.width * 2.3);
    ink.strokeStyle = '#312725';
    ink.fillStyle = ink.strokeStyle;
    ink.lineJoin = 'round';
    ink.lineCap = 'round';
    for (const line of lines) {
      if (!line.length) continue;
      const x = point => point[0] / 1000 * canvas.width;
      const y = point => point[1] / 1000 * canvas.height;
      ink.beginPath();
      ink.moveTo(x(line[0]), y(line[0]));
      for (const point of line.slice(1)) ink.lineTo(x(point), y(point));
      if (line.length > 1) ink.stroke();
      else {
        ink.arc(x(line[0]), y(line[0]), ink.lineWidth / 2, 0, Math.PI * 2);
        ink.fill();
      }
    }
  }

  function setMarker(enabled) {
    marker.setAttribute('aria-pressed', String(enabled));
    canvas.dataset.drawing = String(enabled);
  }

  function penPosition(event) {
    const b = canvas.getBoundingClientRect();
    const x = (event.clientX - b.left) / b.width;
    const y = (event.clientY - b.top) / b.height;
    if (x < 0.021 || x > 0.976 || y < 0.039 || y > 0.958) {
      activeLine = null;
      return;
    }
    const next = [Math.round(x * 1000), Math.round(y * 1000)];
    if (!activeLine) {
      activeLine = [next];
      lines.push(activeLine);
    } else {
      const prior = activeLine.at(-1);
      const distance = Math.hypot((next[0] - prior[0]) * b.width / 1000, (next[1] - prior[1]) * b.height / 1000);
      if (distance < 1) return;
      const samples = Math.ceil(distance / 4);
      for (let index = 1; index <= samples; index++) {
        activeLine.push(prior.map((value, channel) => Math.round(value + (next[channel] - value) * index / samples)));
      }
    }
    refresh();
  }

  marker.addEventListener('click', () => setMarker(canvas.dataset.drawing !== 'true'));
  canvas.addEventListener('pointerdown', event => {
    if (canvas.dataset.drawing !== 'true' || !event.isPrimary || event.button !== 0) return;
    pointerId = event.pointerId;
    canvas.setPointerCapture(pointerId);
    penPosition(event);
  });
  canvas.addEventListener('pointermove', event => { if (event.pointerId === pointerId) penPosition(event); });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, event => {
      if (event.pointerId !== pointerId) return;
      if (name === 'pointerup') penPosition(event);
      pointerId = undefined;
      activeLine = null;
      saveDrawings();
    });
  }

  function refresh() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function scrub(event) {
    const b = canvas.getBoundingClientRect();
    const next = { x: event.clientX - b.left, y: event.clientY - b.top };
    const radius = Math.max(14, Math.min(25, b.width * 0.032));
    const from = previous ?? next;
    const rubbed = new Set();
    const steps = Math.max(1, Math.ceil(Math.hypot(next.x - from.x, next.y - from.y) / (radius * 0.54)));
    for (let i = 0; i <= steps; i++) {
      const x = from.x + (next.x - from.x) * i / steps;
      const y = from.y + (next.y - from.y) * i / steps;
      if (x < 0 || x > b.width || y < 0 || y > b.height) continue;
      const left = Math.max(0, Math.floor((x - radius) * dim / b.width));
      const right = Math.min(dim - 1, Math.floor((x + radius) * dim / b.width));
      const top = Math.max(0, Math.floor((y - radius) * dim / b.height));
      const bottom = Math.min(dim - 1, Math.floor((y + radius) * dim / b.height));
      for (let row = top; row <= bottom; row++) {
        for (let col = left; col <= right; col++) {
          if (Math.hypot((col + 0.5) * b.width / dim - x, (row + 0.5) * b.height / dim - y) <= radius) {
            const cell = row * dim + col;
            erased.add(cell);
            rubbed.add(cell);
          }
        }
      }
    }
    if (rubbed.size && lines.length) {
      lines = lines.flatMap(line => {
        const remaining = [];
        let section = [];
        for (const point of line) {
          const col = Math.min(dim - 1, Math.floor(point[0] / 1000 * dim));
          const row = Math.min(dim - 1, Math.floor(point[1] / 1000 * dim));
          if (rubbed.has(row * dim + col)) {
            if (section.length) remaining.push(section);
            section = [];
          } else section.push(point);
        }
        if (section.length) remaining.push(section);
        return remaining;
      });
    }
    previous = next;
    refresh();
  }

  function reset() {
    erased.clear();
    description.textContent = report ? `Handwritten eel research. ${report.text}` : 'Handwritten eel research and observations on the glass.';
    save();
    refresh();
  }

  const sponge = document.querySelector('#sponge');
  window.AquariumDragTool(sponge, {
    start: () => { previous = null; setMarker(false); },
    move: scrub,
    end: () => { previous = null; save(); saveDrawings(); }
  });
  sponge.addEventListener('click', () => {
    erased = new Set(Array.from({ length: dim * dim }, (_, i) => i));
    lines = [];
    saveDrawings();
    description.textContent = 'The glass has been wiped clean.';
    save();
    refresh();
  });
  document.querySelector('#open-journal').addEventListener('click', reset);

  window.AquariumWall = {
    setReport(value, isNew) {
      report = value;
      if (isNew) {
        // A new observation is written after any earlier wipe.
        const compact = canvas.getBoundingClientRect().width < 500;
        const bounds = compact ? [17, 36, 32, 61] : [9, 27, 43, 61];
        for (let row = bounds[0]; row < bounds[1]; row++) {
          for (let col = bounds[2]; col < bounds[3]; col++) erased.delete(row * dim + col);
        }
        save();
      }
      description.textContent = `Handwritten eel research. ${report.text}`;
      refresh();
    }
  };
  for (const img of Object.values(images)) img.addEventListener('load', refresh);
  new ResizeObserver(refresh).observe(canvas);
  refresh();
})();
