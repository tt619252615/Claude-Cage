// Anchors use the 1086 x 1448 transparent figure, not viewport coordinates.
// Keep each iris behind the painted lash line.
const cagePortraitPoses = {
  "herdr-window": {
    eyeY: 318, tilt: -.32, lidTop: 180,
    // Local heights at the outer corner, curve control and inner corner.
    // The open curve traces the lower rim, the shut one the painted lash.
    curves: [
      { open: [-5, 40, -5], shut: [-4, 8, -10] },
      { open: [-18, 37, -4], shut: [-5, 20, -4] },
    ],
    lids: [[425, 344, -.25, "#f8b89b"], [557, 297, -.33, "#ffc2a9"]],
    eyes: [
      ["M400 343 Q414 326 458 332 Q446 350 420 356 Q407 357 400 343Z", 423, 346, 16],
      ["M529 298 Q548 276 590 275 L596 280 Q580 299 540 309 Q532 307 529 298Z", 552, 298, 17],
    ],
  },
  "herdr-night": {
    eyeY: 353, tilt: -.37, lidTop: 210,
    curves: [
      { open: [7, 62, 7], shut: [12, 32, 5] },
      { open: [-9, 46, 13], shut: [8, 49, 10] },
    ],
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
    lids: [[421, 386, -.24, "#f4b59a", "M-76 -72Q-72 -5 -30 80H96V-80Z"], [567, 322, -.46, "#ffc2a8"]],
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

// Sample both sides of the lash line once, in the same coordinates as the lid.
// Hair, brows and specular highlights should not tint the whole eyelid.
function cageLidTexture(image, skin, x, y, angle, sx, sy, width, height, profile = false) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 96;
  const ctx = tile.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.translate(48, 48);
  ctx.scale(.5 / sx, .5 / sy);
  ctx.rotate(-angle);
  ctx.drawImage(image, -x, -y, width, height);
  let pixels;
  try {
    pixels = ctx.getImageData(0, 0, 96, 96);
  } catch (error) {
    if (error.name === "SecurityError") return;
    throw error;
  }
  const top = cageLashHeight(pixels.data);
  const ink = cageShadeLid(pixels.data, skin, profile);
  ctx.putImageData(pixels, 0, 0);
  return { tile, ink, top };
}

// Estimate the upper lash from the darkest row in each central column.
// A median keeps stray strands, highlights and the pupil from moving the lid.
function cageLashHeight(rgba) {
  const rows = [];
  for (let x = 32; x <= 60; x += 2) {
    let best = Infinity, row;
    for (let y = 29; y <= 44; y++) {
      const i = (y * 96 + x) * 4;
      if (rgba[i + 3] < 250) continue;
      const score = rgba[i] + 2 * rgba[i + 1] + rgba[i + 2] + (y - 37) ** 2;
      if (score < best) {
        best = score;
        row = y;
      }
    }
    if (row !== undefined) rows.push(row);
  }
  rows.sort((a, b) => a - b);
  const center = rows[Math.floor(rows.length / 2)] ?? 37;
  // The quadratic midpoint travels half the control distance. The source
  // tile is half scale, and the lash has about four pixels of thickness.
  return Math.max(-56, Math.min(-21, 4 * (center + 4 - 48)));
}

function cageShadeLid(rgba, skin, profile) {
  const base = skin.slice(1).match(/../g).map(hex => parseInt(hex, 16));
  function sample(cx, cy) {
    const sum = base.map(c => c * 12);
    let weight = 12;
    for (let row = cy - 6; row <= cy + 6; row++) {
      for (let col = cx - 6; col <= cx + 6; col++) {
        const i = (row * 96 + col) * 4;
        if (rgba[i + 3] < 250) continue;
        const diff = (rgba[i] - base[0]) ** 2 + (rgba[i + 1] - base[1]) ** 2 + (rgba[i + 2] - base[2]) ** 2;
        const w = Math.max(0, 1 - diff / 7000) ** 2;
        for (let k = 0; k < 3; k++) sum[k] += w * rgba[i + k];
        weight += w;
      }
    }
    return sum.map(c => c / weight);
  }
  const top = [], bottom = [];
  for (let i = 0; i <= 6; i++) {
    const col = 12 + i * 12;
    const arch = Math.round((i - 3) ** 2 * 1.25);
    top.push(sample(col, 21 + arch));
    bottom.push(sample(col, 70 - arch));
  }
  // Use the darker part of the upper lashes, excluding isolated black pixels.
  const lashes = [];
  for (let row = 25; row < 42; row++) {
    for (let col = 21; col < 66; col += 2) {
      const i = (row * 96 + col) * 4;
      if (rgba[i + 3] > 245) lashes.push(i);
    }
  }
  const light = i => rgba[i] + 2 * rgba[i + 1] + rgba[i + 2];
  lashes.sort((a, b) => light(a) - light(b));
  const dark = lashes[Math.floor(lashes.length * .09)];
  const ink = [39, 21, 27].map((c, k) => dark === undefined ? c :
    Math.round(c * .25 + Math.min(c + 55, rgba[dark + k]) * .75));

  // Protect the hair and the silhouette. A dark stroke that continues past
  // the lash line is usually part of the painting, not part of the eye.
  function smooth(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }
  const luma = base[0] + 2 * base[1] + base[2];
  function shadow(x, y) {
    const i = 4 * (y * 96 + x);
    return smooth((luma - rgba[i] - 2 * rgba[i + 1] - rgba[i + 2] - 95) / 200);
  }
  for (let col = 0; col < 96; col++) {
    const u = Math.min(6, Math.max(0, (col - 12) / 12));
    const j = Math.min(5, Math.floor(u)), f = u - j;
    const x = (col - 46) / 40;
    const arch = Math.max(0, 1 - x * x);
    const upper = profile ? 19 + 16 * x * x : 37 - 14 * arch;
    const lower = profile ? 76 - 11 * x * x : 60 + 11 * arch;
    const side = smooth((41 - Math.abs(col - 46)) / 7);
    const corner = smooth((Math.abs(x) - .53) / .38);
    const nearHair = row => (shadow(col, row) + shadow(col, row - 2) + shadow(col, row + 2)) / 3;
    const upperShadow = nearHair(Math.round(upper - 3));
    const lowerShadow = nearHair(Math.round(lower + 3));
    for (let row = 0; row < 96; row++) {
      const i = 4 * (row * 96 + col);
      const margin = Math.min(row - upper, lower - row);
      const coverage = side * smooth((margin + 3) / 8);
      if (!coverage) {
        rgba[i + 3] = 0;
        continue;
      }
      const v = smooth((row - upper) / (lower - upper));
      const edge = smooth((8 - margin) / 9);
      const shade = upperShadow * (1 - v) + lowerShadow * v;
      const hair = Math.min(upperShadow, lowerShadow);
      const protect = Math.max(.8 * corner * shade, .55 * edge * shade, hair * corner);
      const depth = (1 - v) * arch * .035;
      for (let k = 0; k < 3; k++) {
        const a = top[j][k] * (1 - f) + top[j + 1][k] * f;
        const b = bottom[j][k] * (1 - f) + bottom[j + 1][k] * f;
        rgba[i + k] = (a * (1 - v) + b * v) * (1 - depth);
      }
      rgba[i + 3] *= coverage * (1 - protect);
    }
  }
  return "rgb(" + ink.join(" ") + ")";
}

// Both eyes can share a canvas. Apply the fade once after all the ink and
// skin are in place, otherwise the skin bleaches the original lashes.
function cageFadeLids(ctx, closed) {
  if (closed >= .14) return;
  const t = closed / .14;
  ctx.save();
  ctx.resetTransform();
  ctx.globalCompositeOperation = "destination-in";
  ctx.globalAlpha = t * t * (3 - 2 * t);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

// Draw around the shrinking aperture. The iris and its reflection stay underneath.
function cageDrawLid(ctx, skin, closed, profile, texture, curves) {
  const opening = Math.max(0, 1 - closed / .65);
  // Meet the hand-painted lashes before blending to the closed artwork.
  const [outerY, controlY, innerY] = curves?.shut || [-3, 28, 4];
  const [outerStart, lowerStart, innerStart] = curves?.open || (profile ? [28, 52, 46] : [-3, 42, 4]);
  const mix = (from, to) => from + (to - from) * closed;
  const top = mix(profile ? -76 : texture?.top ?? -32, controlY);
  const bottom = mix(lowerStart, controlY);
  const outer = mix(outerStart, outerY);
  const inner = mix(innerStart, innerY);
  const start = "M-57 " + outer;
  const end = " 53 " + inner;
  const edge = start + " Q-12 " + top + end;
  const rim = " Q-12 " + bottom + " -57 " + outer + "Z";
  ctx.save();
  ctx.save();
  ctx.clip(new Path2D("M-96 -96H96V96H-96Z " + edge + rim), "evenodd");
  if (texture) {
    ctx.drawImage(texture.tile, -96, -96, 192, 192);
  } else {
    ctx.fillStyle = skin;
    ctx.scale(1, profile ? 1.18 : 1);
    ctx.fill(new Path2D("M-69 -4 Q-15 -91 63 -2 Q-10 71 -69 -4Z"));
  }
  ctx.restore();
  const ink = texture?.ink || "#381921";
  const line = ctx.createLinearGradient(-35, 0, 63, 0);
  line.addColorStop(0, ink);
  line.addColorStop(.60, ink);
  line.addColorStop(1, skin);
  ctx.fillStyle = line;
  // Paint the fold and lash shadow along the same curve as the moving edge.
  function stroke(path, opacity) {
    ctx.globalAlpha = opacity;
    ctx.fill(new Path2D(path));
  }
  stroke("M-47 -14 Q-15 " + (top - 29) + " 28 -6 Q-17 " + (top - 24) + " -47 -14", .12);
  if (opening) {
    stroke(start + " Q-14 " + (bottom + 6) + end + rim, .49 * opening);
  }
  stroke(edge + " Q-21 " + (top - 21 - 6 * opening) + " -57 " + outer + "Z", .12);
  stroke(edge + " Q-22 " + (top - 13 - 7 * opening) + " -57 " + outer + "Z", .87 + .10 * opening);
  // Sweep small tapered tufts out of the outer corner.
  for (const [t, length] of [[.07, 1.27], [.16, 1.08], [.22, .73], [.34, .8], [.47, .56], [.58, .39]]) {
    const u = 1 - t;
    const x = -57 * u * u - 24 * t * u + 53 * t * t;
    const y = outer * u * u + 2 * top * t * u + inner * t * t;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = ink;
    if (opening) {
      ctx.save();
      ctx.translate(0, -2 * t * u * (12 + 7 * opening));
      ctx.scale(length, opening * length);
      stroke("M2 2 Q-7 0 -11 -11 Q-8 0 -2 2Z", .86 * opening);
      ctx.restore();
    }
    ctx.rotate(.63 - 1.08 * closed - t * .6);
    ctx.scale(length, length);
    stroke("M6 -3 Q-2 4 -15 1 Q-6 3 -2 -2Z", .66);
    stroke("M4 -4 Q-5 5 -11 5 Q-5 4 -2 -3Z", .38);
    ctx.restore();
  }
  ctx.restore();
}

function cagePaintLids(head, pose, id, figure) {
  const ctx = cageEyeLayer(head, "portrait-lids");
  if (!ctx) return;
  const textures = [];
  figure.addEventListener("load", () => {
    pose.lids.forEach(([x, y, angle, skin], i) => {
      textures[i] = cageLidTexture(figure, skin, x, y, angle, i ? -.80 : .71, .65, 1086, 1448);
    });
  }, { once: true });
  let artwork;
  if (pose.lidTop) {
    artwork = new Image();
    artwork.src = "/cage-lan/" + id + "-lids-v2.webp";
  }
  return closed => {
    ctx.clearRect(340, 200, 370, 240);
    if (!closed) return;
    const t = artwork?.naturalWidth ? Math.max(0, 1 - (1 - closed) * 6) : 0;
    const blend = t * t * (3 - 2 * t);
    if (blend < 1) {
      // The outer tips of these painted lashes extend into the hair.
      // Keep the artist's edge there, well outside the moving aperture.
      if (artwork?.naturalWidth) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(340, 200, 370, 240);
        for (const [x, y, angle] of pose.lids) {
          ctx.moveTo(x + 49 * Math.cos(angle), y + 49 * Math.sin(angle));
          ctx.ellipse(x, y, 49, 23, angle, 0, 2 * Math.PI);
        }
        ctx.clip("evenodd");
        ctx.drawImage(artwork, 240, pose.lidTop, 550, 330);
        ctx.restore();
      }
      pose.lids.forEach(([x, y, angle, skin, contour], i) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(i ? -.80 : .71, .65);
        if (contour) ctx.clip(new Path2D(contour));
        cageDrawLid(ctx, skin, closed, false, textures[i], pose.curves?.[i]);
        ctx.restore();
      });
    }
    cageFadeLids(ctx, closed);
    if (blend) {
      ctx.save();
      ctx.globalAlpha = blend;
      ctx.drawImage(artwork, 240, pose.lidTop, 550, 330);
      ctx.restore();
    }
  };
}

// Leave the original eyes untouched at rest. Move only the painted iris inside
// the aperture, with a soft edge so the whites and lashes stay in place.
function cagePaintEyes(head, pose, figure) {
  const ctx = cageEyeLayer(head, "portrait-eyes");
  if (!ctx) return;
  const eyes = pose.eyes.map(([outline, ...rest]) => [new Path2D(outline), ...rest]);
  return (x, y) => {
    ctx.clearRect(340, 200, 370, 240);
    if ((!x && !y) || !figure.naturalWidth) return;
    const sx = figure.naturalWidth / 1086, sy = figure.naturalHeight / 1448;
    for (const [cutout, cx, cy, radius] of eyes) {
      ctx.save();
      ctx.clip(cutout);
      ctx.translate(cx, cy);
      ctx.rotate(pose.tilt);
      const dx = radius * .24 * x, dy = radius * .10 * y;
      ctx.translate(dx, dy);
      ctx.rotate(-pose.tilt);
      ctx.drawImage(figure, (cx - 48) * sx, (cy - 36) * sy, 96 * sx, 72 * sy, -48, -36, 96, 72);
      ctx.rotate(pose.tilt);
      ctx.translate(-dx, -dy);
      ctx.scale(1, .68);
      const fade = ctx.createRadialGradient(0, 0, radius * .56, 0, 0, radius * 1.45);
      fade.addColorStop(0, "transparent");
      fade.addColorStop(1, "black");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = fade;
      ctx.fillRect(-60, -60, 120, 120);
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
  const figure = new Image();
  const paint = cagePaintEyes(head, pose, figure);
  if (!paint) return;
  const paintLids = cagePaintLids(head, pose, id, figure);
  const eyeX = (pose.eyes[0][1] + pose.eyes[1][1]) / (2 * 1086);

  return cageTrackPortrait(host, clip, stage, intensity, {
    eyeX, eyeY: pose.eyeY / 1448, tilt: pose.tilt, paint, neck, figure, paintLids, reach: 1,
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
    const { figure } = pose;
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
