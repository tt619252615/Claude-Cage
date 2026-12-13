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
function cageDrawLid(ctx, skin, closed, profile = false) {
  const top = -62 + 90 * closed;
  const bottom = 47 - 19 * closed;
  const edge = "M-57 -3 Q-12 " + top + " 53 4";
  ctx.save();
  ctx.globalAlpha = Math.min(1, closed * 2.7);
  ctx.save();
  ctx.clip(new Path2D("M-96 -96H96V96H-96Z " + edge + " Q-12 " + bottom + " -57 -3Z"), "evenodd");
  // A side view exposes a taller band of lower lashes.
  ctx.scale(1, profile ? .90 : .70);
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
  ctx.fillStyle = "#732d3654";
  ctx.fill(new Path2D("M-47 -13 Q-12 " + (top - 24) + " 39 -5 Q-15 " + (top - 17) + " -47 -13"));
  ctx.fillStyle = "#5b253363";
  ctx.fill(new Path2D("M-57 -3 Q-12 " + bottom + " 53 4 Q-14 " + (bottom + 4) + " -57 -3Z"));
  const ink = ctx.createLinearGradient(-57, 0, 53, 0);
  ink.addColorStop(0, "#381921");
  ink.addColorStop(.45, "#27151b");
  ink.addColorStop(1, "#532729a8");
  ctx.fillStyle = ink;
  ctx.fill(new Path2D(edge + " Q-22 " + (top - 14) + " -57 -3Z"));
  // Attach each lash to the same quadratic curve as the edge.
  for (let i = 0; i < 10; i++) {
    const t = .055 + i * .067, u = 1 - t;
    const x = -57 * u * u - 24 * t * u + 53 * t * t;
    const y = -3 * u * u + 2 * top * t * u + 4 * t * t;
    ctx.save();
    ctx.translate(x, y - 1);
    ctx.rotate(.52 - 1.03 * closed - .038 * i);
    const length = (1 - i * .064) * (i % 3 === 1 ? .97 : .68);
    ctx.scale(length, length);
    ctx.fillStyle = "#30161bd9";
    ctx.fill(new Path2D("M3 -2 Q-4 6 -14 2 Q-4 3 0 -4Z"));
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

// Keep the lids together through the lowest point of the nod. Reopen only
// once the chin starts to lift and the gaze is almost centered again.
const cageRestDuration = 2360;
function cageRestProgress(ms) {
  if (ms <= 150 || ms >= cageRestDuration) return 0;
  if (ms < 390) return .5 - .5 * Math.cos(Math.PI * (ms - 150) / 240);
  if (ms <= 2070) return 1;
  return .5 + .5 * Math.cos(Math.PI * (ms - 2070) / (cageRestDuration - 2070));
}

const cagePortraitActions = {
  listen: "歪头倾听", read: "低头阅读", sky: "抬眼远望", rest: "闭目小憩", nod: "点头回应",
};

// Eyes lead the movement. The chin and shoulders settle at different times.
function cageGesture(name, ms) {
  function ease(start, end) {
    const t = Math.max(0, Math.min(1, (ms - start) / (end - start)));
    return t * t * (3 - 2 * t);
  }
  function pulse(start, peak, release, end) {
    return ease(start, peak) - ease(release, end);
  }
  switch (name) {
    case "listen": {
      const tilt = pulse(140, 830, 1710, 2530);
      return {
        x: -.77 * pulse(0, 190, 1210, 1530), y: -.18 * tilt,
        roll: -tilt + .11 * pulse(2200, 2610, 2630, 2990),
        dip: .28 * tilt, lean: -.88 * pulse(350, 1010, 1820, 2860),
      };
    }
    case "read": {
      const down = pulse(0, 210, 2150, 2530);
      const scan = pulse(320, 1130, 1280, 1470) + .74 * pulse(1490, 2100, 2150, 2450);
      return {
        x: -.62 * down + 1.12 * scan, y: .77 * down + .14 * pulse(1290, 1550, 2120, 2400),
        roll: -.5 * down + .52 * scan, dip: .82 * pulse(150, 850, 2240, 2940),
        lean: -.52 * pulse(290, 1190, 2260, 3100),
      };
    }
    case "sky": {
      const lift = pulse(120, 1040, 2010, 2970);
      return {
        x: -.72 * pulse(0, 260, 1230, 1960), y: -.95 * pulse(70, 420, 1840, 2370),
        roll: .66 * lift, dip: -.83 * lift, lean: .84 * pulse(320, 1170, 2070, 3130),
      };
    }
    case "rest": {
      const sink = pulse(180, 1120, 1660, 2770);
      return {
        x: 0, y: .38 * pulse(0, 270, 1340, 2010),
        roll: -.36 * pulse(310, 1210, 1760, 3010),
        dip: .88 * sink, lean: -.52 * pulse(480, 1340, 1930, 3140),
      };
    }
    case "nod": {
      const bow = pulse(0, 370, 425, 970) - .16 * pulse(850, 1050, 1090, 1400);
      return { x: 0, y: .42 * bow, roll: -.34 * bow, dip: bow, lean: -.35 * pulse(85, 460, 520, 1310) };
    }
    default:
      return { x: 0, y: 0, roll: 0, dip: 0, lean: 0 };
  }
}

// Both styles share pointer tracking, blink timing and pause/dispose behavior.
function cageTrackPortrait(host, clip, stage, intensity, pose) {
  const full = intensity === "full";
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const events = new AbortController();
  const { signal } = events;
  const { eyeX, eyeY, reach, paint, neck, paintLids } = pose;
  const joint = neck || stage.querySelector(".expression-turn");
  const shoulders = stage.querySelector(".portrait-breath, .expression-chest");
  const locks = stage.querySelectorAll(".portrait-lock, .expression-lock");
  const strength = full ? 1 : .67;
  // Give gestures a wider arc without pushing the pupils past the lash line.
  const amplitude = full ? (neck ? 1.65 : 1.45) : strength;
  // Only the transparent figures have room behind their silhouette.
  const dipScale = neck ? .28 : pose.faceSize / 941 * (pose.profile ? .44 : 1.7);
  // The gallery owns a draft. Welcome and Herdr share the saved preferences.
  const preferences = host.hasAttribute("data-disabled-actions") ? host : root;
  let disabled, idle, next;
  let idleTimer, gesture, lastFrame;
  let yaw = 0, pitch = 0, roll = 0, dip = 0, lean = 0;
  let swing = 0, velocity = 0;
  let visible = false, quiet = false, running = false;
  let blinkTimer, resumeTimer, returnTimer, frame;
  let targetX = 0, targetY = 0, gazeX = 0, gazeY = 0;
  let blinkFrame, resting = false, closure = 0;
  function blink(slow = false) {
    if (!running || !paintLids) return;
    if (!slow && stage.hasAttribute("data-blink")) return;
    // If a spontaneous blink overlaps a rest, continue from its current frame.
    const from = closure;
    const start = performance.now();
    animateLids(now => {
      const ms = now - start;
      if (!slow) return cageBlinkProgress(ms);
      const amount = cageRestProgress(ms);
      return ms < 390 ? from + (1 - from) * amount : amount;
    }, start + (slow ? cageRestDuration : cageBlinkDuration), slow);
  }
  function animateLids(sample, end, slow) {
    clearTimeout(blinkTimer);
    cancelAnimationFrame(blinkFrame);
    resting = slow;
    stage.toggleAttribute("data-blink", true);
    function tick(now) {
      const value = now < end ? sample(now) : 0;
      if (value !== closure) paintLids(value);
      closure = value;
      if (now < end) {
        blinkFrame = requestAnimationFrame(tick);
        return;
      }
      resting = false;
      stage.removeAttribute("data-blink");
      blinkTimer = setTimeout(blink, 4100 + Math.random() * 5200);
    }
    blinkFrame = requestAnimationFrame(tick);
  }
  function openEyes() {
    if (!resting) return;
    const start = performance.now();
    const from = closure;
    const duration = Math.max(1, 200 * Math.sqrt(from));
    animateLids(now => from * cageBlinkProgress(133 + 187 * Math.max(0, now - start) / duration),
      start + duration, false);
  }
  function scheduleIdle(first = false) {
    clearTimeout(idleTimer);
    if (!idle.length) return;
    const delay = first ? 3400 + Math.random() * 1900 : (full ? 6400 : 11200) + Math.random() * 5000;
    idleTimer = setTimeout(() => {
      if (returnTimer) return scheduleIdle();
      play(idle[next], true);
      next = (next + 1) % idle.length;
    }, delay);
  }
  function play(name, automatic = false) {
    if (!running || !Object.hasOwn(cagePortraitActions, name) || disabled.has(name)) return;
    clearTimeout(idleTimer);
    clearTimeout(returnTimer);
    returnTimer = 0;
    targetX = targetY = 0;
    gesture = { name, start: performance.now(), automatic };
    stage.dataset.gesture = name;
    if (name === "rest") {
      blink(true);
    } else {
      openEyes();
      if (name === "nod") blink();
    }
    wake();
  }
  function wake() {
    if (frame) return;
    lastFrame = performance.now();
    frame = requestAnimationFrame(follow);
  }
  function follow(now) {
    frame = 0;
    if (!running) return;
    const dt = Math.min(50, Math.max(1, now - lastFrame));
    lastFrame = now;
    const ms = gesture ? now - gesture.start : 0;
    const action = cageGesture(gesture?.name, ms);
    let moving = false;
    function approach(value, target, lag) {
      if (Math.abs(target - value) < .003) return target;
      moving = true;
      return target + (value - target) * Math.exp(-dt / lag);
    }
    const x = returnTimer ? targetX : action.x * strength;
    const y = returnTimer ? targetY : action.y * strength;
    gazeX = approach(gazeX, x, 43);
    gazeY = approach(gazeY, y, 43);
    yaw = approach(yaw, x, 160);
    pitch = approach(pitch, y, 160);
    const prev = roll + yaw * .56;
    roll = approach(roll, action.roll * amplitude, 86);
    dip = approach(dip, action.dip * amplitude, 73);
    lean = approach(lean, action.lean * amplitude, 114);

    // A damped pendulum lets the tips catch up after the head stops.
    velocity -= (roll + yaw * .56 - prev) * 17;
    const steps = Math.ceil(dt / 10);
    const step = dt / steps / 1000;
    for (let i = 0; i < steps; i++) {
      velocity -= (80 * swing + 10 * velocity) * step;
      swing += velocity * step;
    }
    if (Math.abs(velocity) + Math.abs(swing) < .01) swing = velocity = 0;
    else moving = true;
    paint(gazeX, gazeY);
    const angle = yaw * .93 + pitch * .38 + roll * (neck ? 3.2 : 1.55);
    // Move from the spine first so lifting the chin cannot separate the collar.
    joint.style.transform = "perspective(1100px) rotateY(" + yaw * (full ? 5.4 : 4.2) + "deg) rotateX(" +
      (-pitch * 2.6 - dip * 3.4) + "deg) rotate(" + (neck ? angle * .42 : angle) + "deg)";
    joint.style.translate = "0 " + (dip * dipScale) + "%";
    shoulders.style.rotate = (neck ? angle * .58 + lean * 1.18 : lean * .76) + "deg";
    if (neck) shoulders.style.translate = "0 " + (dip * .94) + "%";
    for (const lock of locks) lock.style.rotate = (swing * (full ? 7 : 6) - angle * .45) + "deg";

    if (gesture && ms >= (gesture.name === "nod" ? 1400 : 3150)) {
      gesture = null;
      delete stage.dataset.gesture;
      scheduleIdle();
    }
    if (gesture || moving) frame = requestAnimationFrame(follow);
  }
  function look(x, y) {
    targetX = x;
    targetY = y;
    wake();
  }
  function relax() {
    clearTimeout(returnTimer);
    returnTimer = 0;
    if (running && (targetX || targetY)) look(0, 0);
  }
  function point(event) {
    if (!running || event.buttons || event.pointerType === "touch") return;
    const box = stage.getBoundingClientRect();
    if (!box.width) return;
    const dx = ((event.clientX - box.left) / box.width - eyeX) / reach;
    const dy = ((event.clientY - box.top) / box.height - eyeY) / reach;
    if (Math.hypot(dx, dy) > 1.25) return relax();
    if (gesture?.automatic) {
      openEyes();
      gesture = null;
      delete stage.dataset.gesture;
      scheduleIdle();
    }
    const target = cageGaze(pose, dx, dy, full);
    look(target.x, target.y);
    clearTimeout(returnTimer);
    returnTimer = setTimeout(relax, 2600);
  }
  function stop() {
    clearTimeout(idleTimer);
    gesture = null;
    delete stage.dataset.gesture;
    yaw = pitch = roll = dip = lean = swing = velocity = 0;
    targetX = targetY = gazeX = gazeY = 0;
    joint.style.transform = joint.style.translate = shoulders.style.rotate = shoulders.style.translate = "";
    for (const lock of locks) lock.style.rotate = "";
    paint(0, 0);
    clearTimeout(returnTimer);
    returnTimer = 0;
    clearTimeout(blinkTimer);
    cancelAnimationFrame(blinkFrame);
    resting = false;
    closure = 0;
    if (stage.hasAttribute("data-blink")) paintLids(0);
    cancelAnimationFrame(frame);
    frame = 0;
    stage.removeAttribute("data-blink");
    stage.toggleAttribute("data-paused", true);
  }
  function updateActions() {
    disabled = new Set((preferences.dataset.disabledActions || "").split(" "));
    idle = ["listen", "sky", "read", "rest"].filter(name => !disabled.has(name));
    next = Math.floor(Math.random() * idle.length);
    if (!running) return;
    if (gesture) {
      if (!disabled.has(gesture.name)) return;
      openEyes();
      gesture = null;
      delete stage.dataset.gesture;
      wake();
    }
    scheduleIdle(true);
  }
  function sync() {
    const active = visible && !quiet && !document.hidden && !reduced.matches && root.dataset.reducedMotion !== "true";
    if (active === running) return;
    running = active;
    if (!running) return stop();
    stage.removeAttribute("data-paused");
    look(0, 0);
    scheduleIdle(true);
    blinkTimer = setTimeout(blink, 2500 + Math.random() * 2700);
  }
  function pause() {
    quiet = true;
    sync();
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { quiet = false; sync(); }, 2400);
  }

  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  updateActions();
  const actions = new MutationObserver(updateActions);
  actions.observe(preferences, { attributes: true, attributeFilter: ["data-disabled-actions"] });
  const motion = new MutationObserver(sync);
  motion.observe(root, { attributes: true, attributeFilter: ["data-reduced-motion"] });
  reduced.addEventListener("change", sync, { signal });
  document.addEventListener("visibilitychange", sync, { signal });
  host.addEventListener("pointermove", point, { signal, passive: true });
  host.addEventListener("pointerleave", relax, { signal, passive: true });
  host.addEventListener("cage-portrait-greet", () => play("nod"), { signal });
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
    pause, play,
    dispose() {
      events.abort();
      stop();
      clearTimeout(resumeTimer);
      observer.disconnect();
      actions.disconnect();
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
