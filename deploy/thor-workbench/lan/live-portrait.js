// Anchors use the 1086 x 1448 transparent figure, not viewport coordinates.
// Keep each iris behind the painted lash line.
const cagePortraitPoses = {
  "herdr-window": {
    eyeY: 318, tilt: -.32, lidTop: 180,
    lids: [[425, 344, -.25, "#f8b89b"], [557, 297, -.33, "#ffc2a9"]],
    eyes: [
      ["M400 343 Q414 326 458 332 Q446 350 420 356 Q407 357 400 343Z", 423, 346, 16],
      ["M529 298 Q548 276 590 275 L596 280 Q580 299 540 309 Q532 307 529 298Z", 552, 298, 17],
    ],
  },
  "herdr-night": {
    eyeY: 353, tilt: -.37, lidTop: 210,
    lids: [[433, 374, -.22, "#ed9975"], [556, 323, -.42, "#ffb099"]],
    eyes: [
      ["M404 385 Q423 371 457 374 L463 380 Q446 395 425 396 Q413 395 404 385Z", 437, 377, 20],
      ["M523 349 Q541 316 597 305 Q593 330 561 337 L529 350Z", 561, 320, 23],
    ],
  },
  "herdr-orchid": {
    eyeY: 352, tilt: -.41,
    eyes: [
      ["M396 390 Q422 367 450 377 L458 385 Q417 413 396 390Z", 435, 382, 21],
      ["M525 348 Q549 306 600 305 Q599 326 574 334 L531 350Z", 567, 321, 22],
    ],
    lids: [[421, 386, -.24, "#f4b59a"], [567, 322, -.46, "#ffc2a8"]],
  },
  "herdr-zeppelin": {
    eyeY: 301, tilt: -.25,
    eyes: [
      ["M434 330 Q457 305 492 318 L502 325 Q447 350 434 330Z", 474, 323, 20],
      ["M578 303 Q601 268 653 279 Q647 296 627 297 L579 305Z", 614, 288, 20],
    ],
    lids: [[460, 323, -.16, "#f8b79f"], [625, 285, -.26, "#fbb699"]],
  },
  "herdr-nocturne": {
    eyeY: 332, tilt: -.10,
    eyes: [
      ["M436 345 Q474 326 512 348 Q477 357 457 358 Q443 357 436 345Z", 475, 342, 21],
      ["M586 339 Q610 310 660 320 Q652 342 620 340 L588 341Z", 621, 326, 20],
    ],
    lids: [[464, 343, .05, "#f2b293"], [628, 326, -.15, "#efab94"]],
  },
  "herdr-snowhare": {
    eyeY: 332, tilt: -.28,
    eyes: [
      ["M404 367 Q428 330 478 354 L422 374 Q409 373 404 367Z", 442, 354, 22],
      ["M556 329 Q574 286 630 300 Q625 318 592 322 L559 329Z", 592, 311, 22],
    ],
    lids: [[433, 354, -.24, "#f8b7a1"], [598, 308, -.29, "#ffbba3"]],
  },
};

function cageGaze(pose, dx, dy, full) {
  // Project pointer travel into the rotated eye line and limit the excursion.
  const a = pose.tilt;
  const x = dx * Math.cos(a) + dy * Math.sin(a);
  const y = dy * Math.cos(a) - dx * Math.sin(a);
  const amount = full ? 1 : .68;
  return {
    x: Math.tanh(x * 2.6) * amount,
    y: Math.tanh(y * 2.2) * amount,
  };
}

// Limit both canvases to the eye region of the source illustration.
function cageEyeLayer(head, name) {
  const canvas = document.createElement("canvas");
  canvas.className = name;
  canvas.width = 740;
  canvas.height = 480;
  head.append(canvas);
  const ctx = canvas.getContext("2d");
  ctx?.setTransform(2, 0, 0, 2, -680, -400);
  return ctx;
}

// The upper lid travels farther and faster. Keep the eye corners anchored.
const cageBlinkDuration = 320;
function cageBlinkProgress(ms) {
  if (ms <= 0 || ms >= cageBlinkDuration) return 0;
  if (ms < 105) return .5 - .5 * Math.cos(Math.PI * ms / 105);
  if (ms < 133) return 1;
  const t = (ms - 133) / (cageBlinkDuration - 133);
  return (1 - t) ** 2 * (1 + 2 * t);
}

// Draw around the shrinking aperture. The iris and its reflection stay underneath.
function cageDrawLid(ctx, skin, closed) {
  const top = -62 + 84 * closed;
  const bottom = 47 - 25 * closed;
  const edge = "M-57 -3 Q-12 " + top + " 53 4";
  ctx.save();
  ctx.globalAlpha = Math.min(1, closed * 2.7);
  ctx.save();
  ctx.clip(new Path2D("M-96 -96H96V96H-96Z " + edge + " Q-12 " + bottom + " -57 -3Z"), "evenodd");
  ctx.scale(1, .66);
  const tint = ctx.createRadialGradient(0, 0, 37, 0, 0, 90);
  tint.addColorStop(0, skin);
  tint.addColorStop(.28, skin);
  tint.addColorStop(1, skin + "00");
  ctx.fillStyle = tint;
  ctx.fillRect(-96, -96, 192, 192);
  ctx.restore();
  ctx.save();
  ctx.clip(new Path2D(edge + " V-70 H-57Z"));
  const shadow = ctx.createRadialGradient(0, top / 2, 0, 0, top / 2, 55);
  shadow.addColorStop(0, "#6d203242");
  shadow.addColorStop(1, "#6d203200");
  ctx.fillStyle = shadow;
  ctx.fillRect(-57, -70, 110, 96);
  ctx.restore();
  ctx.fillStyle = "#48182d50";
  ctx.fill(new Path2D("M-50 -12 Q-9 " + (top - 29) + " 41 -7 Q-8 " + (top - 25) + " -50 -12"));
  ctx.fillStyle = "#5b253363";
  ctx.fill(new Path2D("M-57 -3 Q-12 " + bottom + " 53 4 Q-14 " + (bottom + 4) + " -57 -3Z"));
  ctx.fillStyle = "#30161b";
  ctx.fill(new Path2D(edge + " Q-14 " + (top - 14) + " -57 -3Z"));
  // Attach each lash to the same quadratic curve as the edge.
  for (let i = 0; i < 6; i++) {
    const t = .06 + i * .071, u = 1 - t;
    const x = -57 * u * u - 24 * t * u + 53 * t * t;
    const y = -3 * u * u + 2 * top * t * u + 4 * t * t;
    ctx.save();
    ctx.translate(x, y - 2);
    ctx.rotate(.65 - 1.52 * closed + i * .08);
    ctx.scale(1 - i * .09, 1);
    ctx.fill(new Path2D("M4 2 Q-5 0 -12 -5 Q-6 2 2 4Z"));
    ctx.restore();
  }
  ctx.restore();
}

function cagePaintLids(head, pose, id) {
  const ctx = cageEyeLayer(head, "portrait-lids");
  if (!ctx) return;
  let artwork;
  if (pose.lidTop) {
    artwork = new Image();
    artwork.src = "/cage-lan/" + id + "-lids-v2.webp";
  }
  return closed => {
    ctx.clearRect(340, 200, 370, 240);
    if (!closed) return;
    const blend = artwork?.naturalWidth ? Math.max(0, 1 - (1 - closed) * 16) : 0;
    if (blend < 1) {
      pose.lids.forEach(([x, y, angle, skin], i) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(i ? -.80 : .71, .65);
        cageDrawLid(ctx, skin, closed);
        ctx.restore();
      });
    }
    if (blend) {
      ctx.save();
      ctx.globalAlpha = blend;
      ctx.drawImage(artwork, 240, pose.lidTop, 550, 330);
      ctx.restore();
    }
  };
}

function cagePaintEyes(head, pose) {
  const ctx = cageEyeLayer(head, "portrait-eyes");
  if (!ctx) return;
  const eyes = pose.eyes.map(([outline, ...rest]) => [new Path2D(outline), ...rest]);
  return (x, y) => {
    ctx.clearRect(340, 200, 370, 240);
    for (const [cutout, cx, cy, radius] of eyes) {
      ctx.save();
      ctx.clip(cutout);
      ctx.translate(cx, cy);
      ctx.rotate(pose.tilt);
      const sclera = ctx.createLinearGradient(0, -14, 0, 10);
      sclera.addColorStop(0, "#a47d7b");
      sclera.addColorStop(.44, "#ecd0c9");
      sclera.addColorStop(1, "#fff2eb");
      ctx.fillStyle = sclera;
      ctx.fillRect(-65, -40, 130, 80);
      ctx.translate(x * radius * .48, y * radius * .24);
      const amber = ctx.createLinearGradient(0, -radius * .64, 0, radius * .77);
      amber.addColorStop(0, "#220d0c");
      amber.addColorStop(.48, "#693112");
      amber.addColorStop(.8, "#db7427");
      amber.addColorStop(1, "#ffc460");
      function dot(px, py, w, h, fill) {
        ctx.beginPath();
        ctx.ellipse(px, py, w, h, 0, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
      }
      dot(0, 0, radius, radius * 1.12, "#43170e");
      dot(0, 0, radius - 1.5, radius, amber);
      dot(0, -2, radius * .32, radius * .57, "#210c0a");
      dot(-radius * .4, -2, 3, 2.5, "#fff9ee");
      dot(radius * .45, 4, 1.5, 1.6, "#ffe7aa");
      ctx.restore();
    }
  };
}

function cageLivePortrait(host, id, intensity) {
  const pose = cagePortraitPoses[id];
  if (intensity === "off") return;
  if (!pose) {
    if (cageExpressions[id]) return cageSceneExpression(host, id, intensity);
    return;
  }
  function layer(parent, name) {
    const node = document.createElement("span");
    node.className = name;
    parent?.append(node);
    return node;
  }
  const clip = layer(null, "portrait-frame");
  const stage = layer(clip, "live-portrait");
  stage.dataset.pose = id;
  stage.dataset.level = intensity || "soft";
  stage.setAttribute("aria-hidden", "true");
  const body = layer(stage, "portrait-breath");
  layer(body, "portrait-torso");
  const neck = layer(body, "portrait-neck");
  const head = layer(neck, "portrait-head");
  layer(head, "portrait-lock");
  layer(head, "portrait-lock portrait-lock-far");
  layer(head, "portrait-face");
  const paint = cagePaintEyes(head, pose);
  if (!paint) return;
  const paintLids = cagePaintLids(head, pose, id);
  const eyeX = (pose.eyes[0][1] + pose.eyes[1][1]) / (2 * 1086);

  return cageTrackPortrait(host, clip, stage, intensity, {
    eyeX, eyeY: pose.eyeY / 1448, tilt: pose.tilt, paint, neck, paintLids, reach: 1,
  });
}

// Both styles share pointer tracking, blink timing and pause/dispose behavior.
function cageTrackPortrait(host, clip, stage, intensity, pose) {
  const full = intensity === "full";
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const events = new AbortController();
  const { signal } = events;
  const { eyeX, eyeY, reach, paint, neck, paintLids } = pose;
  let visible = false, quiet = false, running = false;
  let blinkTimer, resumeTimer, returnTimer, frame;
  let targetX = 0, targetY = 0, gazeX = 0, gazeY = 0;
  let blinkFrame;
  function blink() {
    if (!running || !paintLids || stage.hasAttribute("data-blink")) return;
    clearTimeout(blinkTimer);
    stage.toggleAttribute("data-blink", true);
    const start = performance.now();
    function tick(now) {
      const elapsed = now - start;
      paintLids(cageBlinkProgress(elapsed));
      if (elapsed < cageBlinkDuration) {
        blinkFrame = requestAnimationFrame(tick);
        return;
      }
      stage.removeAttribute("data-blink");
      blinkTimer = setTimeout(blink, 4100 + Math.random() * 5200);
    }
    blinkFrame = requestAnimationFrame(tick);
  }
  function follow() {
    frame = 0;
    if (!running) return;
    gazeX += (targetX - gazeX) * .32;
    gazeY += (targetY - gazeY) * .32;
    paint(gazeX, gazeY);
    if (Math.abs(targetX - gazeX) + Math.abs(targetY - gazeY) > .012) {
      frame = requestAnimationFrame(follow);
    }
  }
  function look(x, y) {
    targetX = x;
    targetY = y;
    if (neck) neck.style.transform = "rotate(" + (x * 1.05 + y * .48) + "deg)";
    if (!frame) frame = requestAnimationFrame(follow);
  }
  function relax() {
    clearTimeout(returnTimer);
    if (running && (targetX || targetY)) look(0, 0);
  }
  function point(event) {
    if (!running || event.buttons || event.pointerType === "touch") return;
    const box = stage.getBoundingClientRect();
    if (!box.width) return;
    const dx = ((event.clientX - box.left) / box.width - eyeX) / reach;
    const dy = ((event.clientY - box.top) / box.height - eyeY) / reach;
    if (Math.hypot(dx, dy) > 1.25) return relax();
    const target = cageGaze(pose, dx, dy, full);
    look(target.x, target.y);
    clearTimeout(returnTimer);
    returnTimer = setTimeout(relax, 2600);
  }
  function stop() {
    clearTimeout(returnTimer);
    clearTimeout(blinkTimer);
    cancelAnimationFrame(blinkFrame);
    if (stage.hasAttribute("data-blink")) paintLids(0);
    cancelAnimationFrame(frame);
    frame = 0;
    stage.removeAttribute("data-blink");
    stage.toggleAttribute("data-paused", true);
  }
  function sync() {
    const active = visible && !quiet && !document.hidden && !reduced.matches && root.dataset.reducedMotion !== "true";
    if (active === running) return;
    running = active;
    if (!running) return stop();
    stage.removeAttribute("data-paused");
    look(0, 0);
    blinkTimer = setTimeout(blink, 2500 + Math.random() * 2700);
  }
  function pause() {
    quiet = true;
    sync();
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { quiet = false; sync(); }, 2400);
  }

  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  const motion = new MutationObserver(sync);
  motion.observe(root, { attributes: true, attributeFilter: ["data-reduced-motion"] });
  reduced.addEventListener("change", sync, { signal });
  document.addEventListener("visibilitychange", sync, { signal });
  host.addEventListener("pointermove", point, { signal, passive: true });
  host.addEventListener("pointerleave", relax, { signal, passive: true });
  host.addEventListener("cage-portrait-greet", blink, { signal });
  stage.toggleAttribute("data-paused", true);
  if (neck) {
    // Wait until the figure is decoded before hiding the static fallback.
    const figure = new Image();
    figure.onload = () => {
      if (signal.aborted) return;
      host.prepend(clip);
      host.toggleAttribute("data-live-portrait", true);
      observer.observe(stage);
    };
    figure.src = "/cage-lan/" + stage.dataset.pose + "-figure-v2.webp";
  } else {
    observer.observe(stage);
  }
  return {
    pause,
    dispose() {
      events.abort();
      stop();
      clearTimeout(resumeTimer);
      observer.disconnect();
      motion.disconnect();
      clip.remove();
      if (neck) host.removeAttribute("data-live-portrait");
    },
  };
}

// The welcome route and the terminal can mount independently of the sidebar.
function cageWelcomePortrait(node) {
  cageWelcomePortrait.cleanup?.();
  if (!node) return;
  const root = document.documentElement;
  let portrait;
  function sync() {
    portrait?.dispose();
    portrait = cageLivePortrait(node, root.dataset.cagePreset, root.dataset.sceneMotion);
  }
  const changes = new MutationObserver(sync);
  changes.observe(root, { attributes: true, attributeFilter: ["data-cage-preset", "data-scene-motion"] });
  sync();
  cageWelcomePortrait.cleanup = () => {
    changes.disconnect();
    portrait?.dispose();
    delete cageWelcomePortrait.cleanup;
  };
}
