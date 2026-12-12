// Anchors use the 1086 x 1448 transparent figure, not viewport coordinates.
// Keep each iris behind the painted lash line. The poses look in opposite directions.
const cagePortraitPoses = {
  "herdr-window": {
    eyeY: 318, tilt: -.32, lidTop: 180,
    eyes: [
      ["M400 343 Q414 326 458 332 Q446 350 420 356 Q407 357 400 343Z", 423, 346, 16],
      ["M529 298 Q548 276 590 275 L596 280 Q580 299 540 309 Q532 307 529 298Z", 552, 298, 17],
    ],
  },
  "herdr-night": {
    eyeY: 353, tilt: -.37, lidTop: 210,
    eyes: [
      ["M404 385 Q423 371 457 374 L463 380 Q446 395 425 396 Q413 395 404 385Z", 437, 377, 20],
      ["M523 349 Q541 316 597 305 Q593 330 561 337 L529 350Z", 561, 320, 23],
    ],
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

function cagePaintEyes(canvas, pose) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const eyes = pose.eyes.map(([outline, ...rest]) => [new Path2D(outline), ...rest]);
  ctx.setTransform(2, 0, 0, 2, -760, -500);
  return (x, y) => {
    ctx.clearRect(380, 250, 240, 160);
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
  if (!pose || intensity === "off") return;
  const full = intensity === "full";
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const events = new AbortController();
  const { signal } = events;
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
  const eyes = document.createElement("canvas");
  eyes.width = 480;
  eyes.height = 320;
  head.append(eyes);
  const paint = cagePaintEyes(eyes, pose);
  if (!paint) return;
  const lids = layer(head, "portrait-lids");
  lids.style.top = pose.lidTop / 1448 * 100 + "%";
  const blinkFrame = new Image();
  blinkFrame.src = "/cage-lan/" + id + "-lids-v2.webp";

  let visible = false, quiet = false, running = false;
  let blinkTimer, resumeTimer, returnTimer, frame;
  let targetX = 0, targetY = 0, gazeX = 0, gazeY = 0;
  function blink() {
    if (!running) return;
    clearTimeout(blinkTimer);
    if (blinkFrame.naturalWidth) stage.toggleAttribute("data-blink", true);
    blinkTimer = setTimeout(() => {
      stage.removeAttribute("data-blink");
      blinkTimer = setTimeout(blink, 4100 + Math.random() * 5200);
    }, 130);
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
    neck.style.transform = "rotate(" + (x * 1.05 + y * .48) + "deg)";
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
    const dx = (event.clientX - box.left) / box.width - .46;
    const dy = (event.clientY - box.top) / box.height - pose.eyeY / 1448;
    if (Math.hypot(dx, dy) > 1.25) return relax();
    const target = cageGaze(pose, dx, dy, full);
    look(target.x, target.y);
    clearTimeout(returnTimer);
    returnTimer = setTimeout(relax, 2600);
  }
  function stop() {
    clearTimeout(returnTimer);
    clearTimeout(blinkTimer);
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
  // Wait until the figure is decoded before hiding the static fallback.
  const figure = new Image();
  figure.onload = () => {
    if (signal.aborted) return;
    host.prepend(clip);
    host.toggleAttribute("data-live-portrait", true);
    observer.observe(stage);
  };
  figure.src = "/cage-lan/" + id + "-figure-v2.webp";
  return {
    pause,
    dispose() {
      events.abort();
      stop();
      clearTimeout(resumeTimer);
      observer.disconnect();
      motion.disconnect();
      clip.remove();
      host.removeAttribute("data-live-portrait");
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
