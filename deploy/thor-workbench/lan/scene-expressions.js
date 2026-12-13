// Coordinates on a 1672 x 941 illustration. The first point follows an accessory.
// Each visible eye has a center, half-width and local skin tone for the eyelid.
const cageExpressions = {
  "herdr-rain": [[1472, 415], [1389, 426, 14, "#fac59a"]],
  "herdr-rain-original": [[1477, 414], [1389, 426, 14, "#e5ae8d"]],
  "herdr-amber": [[1449, 149], [1258, 299, 26, "#f38e6e"], [1343, 260, 31, "#fca985"]],
  "herdr-snow": [[1514, 154], [1336, 270, 30, "#bc7259"], [1448, 236, 34, "#c17e67"]],
  "herdr-lotus": [[1489, 193], [1305, 266, 20, "#bf7556"], [1362, 240, 28, "#b67454"]],
  "herdr-sea": [[1516, 236], [1313, 267, 20, "#c26c59"], [1403, 288, 29, "#c25e52"]],
  "herdr-blossom": [[1490, 146], [1312, 236, 23, "#cd8573"], [1399, 208, 30, "#d08c7a"]],
  "herdr-tide": [[1521, 161], [1343, 273, 27, "#de8d6b"], [1451, 236, 31, "#e2977c"]],
  "herdr-maple": [[1498, 164], [1345, 316, 25, "#ba6c4e"], [1443, 274, 27, "#c5795e"]],
  "herdr-aria": [[1491, 155], [1305, 281, 23, "#c97766"], [1391, 242, 33, "#ca7a69"]],
  "herdr-gpt": [[1459, 143], [1244, 221, 23, "#c5805e"], [1330, 181, 29, "#d18b6c"]],
  "herdr-grok": [[1465, 123], [1316, 260, 27, "#966668"], [1408, 222, 30, "#bd8480"]],
  "herdr-gemini": [[1464, 182], [1341, 251, 12, "#ac758b", "M-20 -54Q23 -70 40 -17Q33 13 -32 55Q-3 -13 -20 -54Z"], [1382, 230, 20, "#c186a1"]],
  "herdr-deepseek": [[1531, 189], [1342, 229, 24, "#ca9492"], [1430, 194, 27, "#d5a3a2"]],
  "herdr-qwen": [[1476, 81], [1322, 238, 19, "#be7a88"], [1395, 210, 23, "#c68896"]],
  "herdr-gpt-fern": [[1462, 159], [1232, 238, 23, "#cd8964"], [1316, 203, 29, "#cd9479"]],
  "herdr-grok-neon": [[1455, 117], [1323, 261, 27, "#8b5d61"], [1409, 224, 31, "#b57a7c"]],
  "herdr-gemini-harp": [[1477, 109], [1353, 227, 23, "#c080a1"], [1433, 192, 28, "#c38bac"]],
  "herdr-deepseek-ice": [[1510, 172], [1319, 208, 21, "#d29a96"], [1406, 177, 29, "#d6a39e"]],
  "herdr-qwen-bamboo": [[1490, 128], [1325, 250, 20, "#c6938b"], [1392, 230, 26, "#ca9791"]],
  "herdr-gpt-rail": [[1448, 149], [1245, 224, 26, "#d58156"], [1331, 184, 27, "#d28660"]],
  "herdr-grok-eclipse": [[1462, 120], [1321, 216, 20, "#934f41", "M-68 -40Q-17 -64 84 -68L94 74 -41 61Z"], [1394, 192, 29, "#b86a5e"]],
  "herdr-gemini-carnival": [[1468, 146], [1350, 241, 15, "#d88495"], [1402, 211, 24, "#cb7a9c"]],
  "herdr-deepseek-jelly": [[1489, 200], [1313, 259, 19, "#c595b3"], [1389, 231, 28, "#c9a2dd"]],
  "herdr-qwen-festival": [[1490, 300], [1326, 242, 22, "#ce8183"], [1398, 212, 26, "#d88c91"]],
  "herdr-gpt-dew": [[1454, 151], [1249, 225, 26, "#d18966"], [1334, 188, 28, "#d88f71"]],
  "herdr-grok-dusk": [[1453, 113], [1315, 259, 27, "#f59d6a"], [1416, 220, 33, "#f99c5b"]],
  "herdr-gemini-luna": [[1474, 200], [1272, 209, 17, "#f1b7bc"], [1332, 178, 26, "#f3b1be"]],
  "herdr-deepseek-coral": [[1535, 167], [1302, 268, 26, "#efb39c"], [1398, 231, 36, "#f5b09a"]],
  "herdr-qwen-peony": [[1500, 103], [1322, 243, 18, "#ea9994"], [1401, 214, 25, "#efa39d"]],
  "herdr-claude-bread": [[1485, 126], [1326, 233, 23, "#f49865"], [1424, 199, 28, "#f79b6a"]],
  "herdr-gpt-folio": [[1514, 164], [1301, 255, 27, "#e4a485"], [1393, 210, 30, "#e7a386"]],
  "herdr-grok-dj": [[1449, 114], [1298, 265, 30, "#a16aa6"], [1409, 217, 33, "#c98bbc"]],
  "herdr-gemini-macaron": [[1468, 88], [1291, 263, 26, "#febed6"], [1381, 221, 32, "#fbb6cb"]],
  "herdr-deepseek-sail": [[1509, 133], [1319, 210, 20, "#fbb98b"], [1410, 179, 28, "#fdbc93"]],
  "herdr-qwen-snow": [[1470, 300], [1277, 275, 18, "#da978b"], [1350, 239, 25, "#e9aca2"]],
  "herdr-claude-rose": [[1512, 150], [1347, 270, 27, "#e39176"], [1454, 232, 31, "#e99783"]],
  "herdr-gpt-oven": [[1472, 156], [1265, 234, 29, "#feb484"], [1367, 188, 31, "#fdbe8f"]],
  "herdr-grok-roof": [[1505, 124], [1302, 229, 24, "#fa865e"], [1391, 187, 31, "#fa9661"]],
  "herdr-gemini-mirror": [[1462, 119], [1273, 272, 16, "#c6b3d6"], [1329, 237, 25, "#e1bdcb"]],
  "herdr-deepseek-orca": [[1512, 132], [1312, 236, 20, "#ffb782", "M-56 -72L96 -72 96 80 -24 80 -32 16Z"], [1385, 205, 27, "#fd9c7a"]],
  "herdr-qwen-zither": [[1512, 111], [1346, 269, 22, "#e2b4a6"], [1423, 237, 25, "#e7bbb0"]],
  "herdr-claude-astral": [[1558, 143], [1337, 219, 25, "#c96e9a"], [1444, 189, 31, "#c26988"]],
  "herdr-gpt-flight": [[1335, 96], [1241, 247, 18, "#f9c27b"], [1318, 205, 30, "#feb885"]],
  "herdr-grok-vinyl": [[1461, 114], [1311, 264, 26, "#fc9379"], [1409, 214, 32, "#fc977c"]],
  "herdr-gemini-veil": [[1478, 117], [1306, 211, 17, "#e78a9e"], [1376, 179, 28, "#f0a3b0"]],
  "herdr-deepseek-beads": [[1499, 117], [1313, 266, 28, "#eab7af"], [1420, 226, 34, "#ebbaaf"]],
  "herdr-qwen-dune": [[1444, 161], [1277, 270, 17, "#ea866f"], [1341, 237, 25, "#eb947b"]],
  "herdr-claude-studio": [[1498, 132], [1320, 255, 27, "#f3a27d"], [1427, 212, 31, "#f5af8e"]],
  "herdr-gpt-song": [[1522, 149], [1293, 243, 25, "#d97c59"], [1384, 194, 31, "#dd8563"]],
  "herdr-grok-slope": [[1495, 133], [1291, 270, 28, "#eda584"], [1398, 230, 34, "#f4b196"]],
  "herdr-gemini-atlas": [[1425, 87], [1258, 251, 18, "#8d8da9"], [1318, 218, 25, "#e4aa9b"]],
  "herdr-deepseek-night": [[1465, 81], [1292, 223, 26, "#995fa1"], [1386, 179, 30, "#aa6fb1"]],
  "herdr-qwen-tea": [[1490, 140], [1290, 277, 19, "#e8a078"], [1372, 244, 26, "#ecad9b"]],
  "herdr-claude-autumn": [[1494, 148], [1329, 273, 27, "#fba46f"], [1437, 230, 33, "#fba26e"]],
  "herdr-gpt-mint": [[1498, 159], [1281, 248, 29, "#f9a07d"], [1377, 196, 34, "#fc9b7a"]],
  "herdr-grok-arcade": [[1480, 117], [1329, 278, 23, "#c88397"], [1423, 234, 31, "#e9a0a1"]],
  "herdr-gemini-tea": [[1506, 177], [1331, 235, 20, "#fbc3d7"], [1408, 200, 27, "#f4c0d8"]],
  "herdr-deepseek-horizon": [[1514, 139], [1285, 218, 22, "#f19d61"], [1386, 184, 34, "#f9946d"]],
  "herdr-qwen-chess": [[1545, 162], [1298, 335, 22, "#d59681"], [1375, 309, 28, "#d39a85"]],
  "herdr-claude-coffee": [[1514, 152], [1341, 275, 27, "#bb7458"], [1450, 240, 33, "#c57f65"]],
  "herdr-gpt-moss": [[1529, 155], [1282, 266, 23, "#c48c36"], [1360, 217, 29, "#d89d6d"]],
  "herdr-grok-sax": [[1478, 125], [1326, 271, 27, "#b67c66"], [1422, 230, 31, "#e9ab92"]],
  "herdr-gemini-rose": [[1456, 124], [1309, 224, 17, "#f39991"], [1369, 188, 26, "#ee9694"]],
  "herdr-deepseek-storm": [[1510, 218], [1308, 324, 20, "#8b6a60", "M-51 -54L99 -76 99 96 -18 96 -20 29Z"], [1387, 289, 30, "#ab857b"]],
  "herdr-qwen-kite": [[1521, 101], [1308, 213, 21, "#feb989"], [1393, 201, 28, "#fdbb8f"]],
  "herdr-claude-breeze": [[1471, 158], [1305, 289, 24, "#fdb977"], [1401, 247, 31, "#fcbf7c"]],
  "herdr-gpt-cinema": [[1493, 405], [1298, 320, 19, "#d68e5f"], [1385, 277, 29, "#c8825e"]],
  "herdr-grok-comet": [[1455, 112], [1311, 272, 24, "#94779b"], [1407, 219, 31, "#a584a4"]],
  "herdr-gemini-piano": [[1515, 101], [1336, 188, 16, "#bb87cf"], [1402, 159, 25, "#b089cd"]],
  "herdr-deepseek-otter": [[1491, 136], [1325, 273, 25, "#dc9d80", "M-62 -82Q-82 4 -69 20Q-39 38 -33 86H96V-82Z"], [1429, 228, 32, "#dea183", "M-96 -78L32 -51Q54 -32 78 9L96 36V96H-96Z"]],
  "herdr-qwen-lotus": [[1486, 145], [1281, 277, 22, "#f8b5a7"], [1360, 240, 25, "#fabdad"]],
  "herdr-claude-ball": [[1506, 144], [1340, 265, 28, "#dc785c"], [1444, 229, 32, "#df7e61"]],
  "herdr-gpt-honey": [[1510, 144], [1284, 226, 25, "#ec9968"], [1373, 180, 28, "#ee9868"]],
  "herdr-grok-metro": [[1472, 121], [1321, 257, 28, "#eaab84"], [1417, 217, 30, "#edb28a"]],
  "herdr-gemini-butterfly": [[1514, 124], [1294, 215, 21, "#b76d85", "M-74 -56Q12 -88 75 -20Q62 10 -63 52Z"], [1387, 204, 31, "#d0889c"]],
  "herdr-deepseek-cloud": [[1546, 138], [1348, 227, 24, "#f2c0d7"], [1442, 198, 29, "#efc7dd"]],
  "herdr-qwen-lion": [[1533, 150], [1325, 279, 21, "#fb9a86"], [1406, 247, 27, "#fe9f8d"]],
  "herdr-gpt-porcelain": [[1517, 171], [1297, 245, 26, "#edc2be"], [1395, 201, 30, "#eec6c1"]],
  "herdr-grok-garage": [[1471, 120], [1331, 263, 25, "#e7856d"], [1422, 220, 31, "#eb978c"]],
  "herdr-gemini-candle": [[1452, 105], [1260, 274, 22, "#e5a186"], [1342, 223, 29, "#e49a83"]],
  "herdr-deepseek-sand": [[1504, 230], [1308, 263, 19, "#f8caaa"], [1390, 234, 28, "#f7bda5"]],
  "herdr-qwen-scroll": [[1522, 131], [1344, 246, 20, "#ecb69f"], [1421, 217, 25, "#eabdac"]],
  "herdr-gpt-chess": [[1518, 156], [1299, 233, 25, "#c18167"], [1392, 195, 28, "#c88f77"]],
  "herdr-grok-raven": [[1453, 123], [1319, 261, 24, "#cd8395"], [1410, 224, 28, "#e098a3"]],
  "herdr-gemini-lavender": [[1410, 171], [1250, 300, 16, "#ce97a5"], [1309, 263, 26, "#cd939d"]],
  "herdr-deepseek-cave": [[1499, 138], [1307, 223, 24, "#a592a6"], [1408, 192, 30, "#ac98aa"]],
  "herdr-qwen-tile": [[1505, 136], [1287, 274, 22, "#e7c0bd"], [1366, 235, 26, "#e9c5c3"]],
  "herdr-gpt-garden": [[1289, 312], [1346, 231, 25, "#f09374"], [1433, 191, 18, "#ee9674"]],
  "herdr-grok-surf": [[1477, 121], [1309, 280, 30, "#efb5aa"], [1420, 232, 36, "#fbbab3"]],
  "herdr-gemini-skate": [[1438, 107], [1271, 232, 21, "#f6b8af"], [1358, 187, 28, "#fab3a7"]],
  "herdr-deepseek-lotus": [[1446, 135], [1271, 309, 26, "#f29f7e"], [1372, 266, 31, "#f6ac8a"]],
  "herdr-qwen-ginkgo": [[1513, 125], [1297, 276, 22, "#fa9a70"], [1380, 235, 31, "#fc9e75"]],
  "herdr-gpt-vault": [[1489, 147], [1256, 240, 24, "#a09091"], [1346, 190, 30, "#ac9594"]],
  "herdr-grok-prism": [[1501, 142], [1325, 312, 27, "#74545c"], [1438, 259, 35, "#977279"]],
  "herdr-gemini-circus": [[1490, 210], [1327, 363, 21, "#d38b9a"], [1405, 309, 31, "#cc8b9f"]],
  "herdr-deepseek-cafe": [[1485, 104], [1322, 232, 24, "#e29269"], [1420, 185, 32, "#e0966f"]],
  "herdr-qwen-osmanthus": [[1454, 346], [1305, 206, 18, "#f4bfc9"], [1371, 212, 26, "#f8b4bd"]],
  "herdr-gpt-apple": [[1486, 231], [1270, 253, 19, "#f8c797"], [1342, 223, 26, "#fdb680"]],
  "herdr-grok-drum": [[1519, 124], [1375, 244, 24, "#f99078"], [1459, 213, 28, "#fc9984"]],
  "herdr-gemini-rainbow": [[1456, 119], [1288, 232, 20, "#efb27f"], [1363, 207, 27, "#fab37d"]],
  "herdr-deepseek-map": [[1486, 130], [1326, 226, 23, "#dd9e81"], [1418, 191, 28, "#e7af92"]],
  "herdr-qwen-opera": [[1507, 346], [1290, 298, 27, "#f7a19c"], [1390, 256, 33, "#f9a59e"]],
  "herdr-gpt-ink": [[1509, 166], [1267, 274, 27, "#dfa891"], [1364, 217, 31, "#e7b19d"]],
  "herdr-grok-canyon": [[1458, 145], [1315, 281, 24, "#eb965d"], [1413, 237, 29, "#ec965f"]],
  "herdr-gemini-dream": [[1468, 99], [1301, 233, 20, "#f9c0d1"], [1379, 194, 28, "#f5bdd2"]],
  "herdr-deepseek-reef": [[1538, 152], [1284, 301, 33, "#f498a0"], [1415, 238, 39, "#f69da4"]],
  "herdr-qwen-boat": [[1498, 130], [1319, 283, 20, "#e0c1b8"], [1389, 251, 25, "#e6c7bd"]],
  "herdr-gpt-koi": [[1503, 140], [1244, 267, 21, "#f1b4ad"], [1341, 205, 30, "#f2b6b8"]],
  "herdr-grok-pilot": [[1510, 140], [1332, 281, 26, "#fb9d69"], [1425, 239, 32, "#fca06c"]],
  "herdr-gemini-opal": [[1398, 130], [1180, 305, 19, "#a780c6"], [1258, 276, 27, "#c99ec8"]],
  "herdr-deepseek-moon": [[1510, 137], [1349, 248, 24, "#dd9dae"], [1445, 212, 29, "#e9a9b8"]],
  "herdr-qwen-cloud": [[1543, 126], [1355, 245, 19, "#e8a6ac"], [1427, 212, 26, "#e5abb1"]],
  "herdr-gpt-bell": [[1505, 159], [1274, 247, 24, "#f6baa3"], [1372, 196, 30, "#f7bdaa"]],
  "herdr-grok-pool": [[1501, 156], [1323, 318, 30, "#9c6752"], [1441, 293, 34, "#b87661"]],
  "herdr-gemini-nova": [[1491, 104], [1303, 231, 24, "#f884bc"], [1393, 187, 31, "#f67db8"]],
  "herdr-deepseek-rain": [[1498, 136], [1324, 247, 22, "#d8aca4"], [1423, 203, 29, "#d7aea8"]],
  "herdr-qwen-study": [[1514, 134], [1309, 287, 22, "#cb7763"], [1383, 258, 25, "#bc756b"]],
};

// Each layer shares the right half of the original artboard. The collar is the
// pivot for head motion. The outer mask fades into the stationary foreground.
function cageMountRig(scene, id, intensity) {
  const [cx, eyeLine, size, contour] = cageSceneRigs[id];
  const role = id.split("-")[1];
  scene.dataset.character = ["gpt", "grok", "gemini", "deepseek", "qwen"].includes(role) ? role : "claude";
  const px = x => (x - 836) / 836 * 100 + "%";
  const py = y => y / 941 * 100 + "%";
  const points = [];
  for (let i = 0; i < contour.length; i += 2) {
    points.push(px(contour[i]) + " " + py(contour[i + 1]));
  }

  function layer(parent, name) {
    const node = document.createElement("span");
    node.className = name;
    parent.append(node);
    return node;
  }
  const rig = layer(scene, "expression-rig");
  // Both rain profiles share the same drawing. Pivot near the jaw to keep
  // the mouth aligned with the stationary edge of the illustration.
  const profile = id === "herdr-rain" || id === "herdr-rain-original";
  rig.style.setProperty("--outline", "polygon(" + points.join(",") + ")");
  rig.style.setProperty("--pivot", profile ? px(1373) + " " + py(458) : px(cx) + " " + py(eyeLine + size * .34));
  rig.style.setProperty("--center", px(cx) + " " + py(eyeLine - size * .08));
  rig.style.setProperty("--face-width", size * .65 / 836 * 100 + "%");
  rig.style.setProperty("--face-height", py(size * .69));
  rig.style.setProperty("--chest-width", size * 1.16 / 836 * 100 + "%");
  rig.style.setProperty("--chest-height", py(size * .93));
  rig.style.setProperty("--raise", py(-size * (intensity === "full" ? .014 : .008)));
  rig.style.setProperty("--cycle", (4.7 + size % 17 / 10) + "s");
  layer(rig, "expression-chest");
  const turn = layer(rig, "expression-turn");
  const head = layer(turn, "expression-head");
  const face = layer(head, "expression-face");

  function place(node, x, y, width) {
    node.style.left = px(x);
    node.style.top = py(y);
    node.style.width = width / 836 * 100 + "%";
    head.append(node);
  }

  // Anchor inside the nearest contour so the hair stays attached on profiles.
  function temple(side, y) {
    let distance = size * .38;
    for (let i = 0, j = contour.length - 2; i < contour.length; j = i, i += 2) {
      const x1 = contour[j], y1 = contour[j + 1];
      const x2 = contour[i], y2 = contour[i + 1];
      if ((y1 > y) === (y2 > y)) continue;
      const edge = x1 + (x2 - x1) * (y - y1) / (y2 - y1);
      const offset = (edge - cx) * side;
      if (offset > 0) distance = Math.min(distance, offset);
    }
    return cx + side * Math.max(0, distance - size * .10);
  }

  const style = getComputedStyle(scene);
  const ink = style.getPropertyValue("--lock-color").trim();
  const shine = style.getPropertyValue("--lock-light").trim();
  for (const side of [-1, 1]) {
    const lock = document.createElement("canvas");
    lock.width = 256;
    lock.height = 360;
    lock.className = "expression-lock";
    const ctx = lock.getContext("2d");
    if (!ctx) continue;
    if (side === 1) {
      ctx.translate(256, 0);
      ctx.scale(-1, 1);
    }
    ctx.fillStyle = ink;
    ctx.fill(new Path2D("M227 0 C228 110 26 130 71 257 Q87 295 133 309 Q78 291 66 259 C15 127 219 88 227 0Z"));
    ctx.fillStyle = shine;
    ctx.fill(new Path2D("M218 11 C214 104 48 137 65 236 C37 134 213 95 218 11Z"));
    ctx.fill(new Path2D("M213 30 C155 145 34 123 32 225 Q31 276 97 284 Q28 282 30 225 C31 120 152 142 213 30Z"));
    lock.style.width = size * .43 / 836 * 100 + "%";
    const y = eyeLine - size * (side === -1 ? .23 : .26);
    lock.style.left = px(temple(side, y) - size * .43 * (side === -1 ? .88 : .12));
    lock.style.top = py(y);
    head.insertBefore(lock, face);
  }

  return { place, faceSize: size, profile };
}

// The far eye meets the silhouette and the near one disappears under the
// fringe. Trace them independently in the unrotated 192px eye canvases.
function cageMacaronLid(far) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 96;
  const ctx = tile.getContext("2d");
  ctx.scale(.5, .5);
  ctx.translate(96, 96);
  const paint = (path, fill) => {
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(path));
  };
  const outline = far
    ? "M-56 -34 Q-18 -63 32 -37 Q52 -22 47 10 Q26 36 -3 42 Q-10 19 -34 2Z"
    : "M-62 14 Q-56 -25 8 -42 Q27 -38 48 -47 L76 -34 L67 -26 Q50 35 -19 40 Q-47 40 -62 14Z";
  // The cheek gets darker toward the fringe. The far lid sits beside
  // the bright bridge of the nose, so its light falls in reverse.
  const skin = far ? ctx.createLinearGradient(-12, -6, 50, 3) : ctx.createLinearGradient(-24, 1, 42, 15);
  skin.addColorStop(0, far ? "#f39ebd" : "#fbbccd");
  skin.addColorStop(.55, far ? "#f9abc5" : "#faacc3");
  skin.addColorStop(.83, far ? "#fbb6cd" : "#fba6c1");
  skin.addColorStop(1, far ? "#ffd6e1" : "#fba2bf");
  ctx.filter = "blur(1.2px)";
  paint(outline, skin);
  paint(outline, skin);
  ctx.filter = "none";
  if (!far) {
    const shadow = ctx.createLinearGradient(-28, -33, -24, 5);
    shadow.addColorStop(0, "#f499b9a3");
    shadow.addColorStop(1, "#f499b900");
    ctx.globalCompositeOperation = "source-atop";
    paint(outline, shadow);
  } else {
    paint("M-34 2 Q-13 12 4 40 L-2 37 Q-14 14 -34 2Z", "#fff2eaab");
    paint("M-36 0 Q-14 14 -3 37 Q-13 12 -36 0", "#934679");
  }
  return tile;
}

function cageMacaronBlink(ctx, tile, far, t) {
  const mix = (open, shut) => open + (shut - open) * t;
  const opening = Math.max(0, 1 - t / .65);
  const paint = (path, fill) => {
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(path));
  };
  const edge = far
    ? "M40 5 Q-3 " + mix(-36, 34) + " -35 -5"
    : "M-43 22 C-24 " + mix(-16, 29) + " 16 " + mix(-20, 20) + " 62 -22";
  const aperture = far
    ? " Q-3 " + mix(60, 34) + " 40 5Z"
    : " C16 " + mix(31, 20) + " -24 " + mix(38, 29) + " -43 22Z";
  ctx.save();
  ctx.save();
  ctx.clip(new Path2D("M-96 -96H96V96H-96Z " + edge + aperture), "evenodd");
  ctx.drawImage(tile, -96, -96, 192, 192);
  ctx.restore();

  const lash = far
    ? " Q-7 " + mix(-59, 20) + " 40 5Z"
    : " C14 " + mix(-40, 3) + " -31 " + mix(-26, 27) + " -43 22Z";
  const fold = far
    ? "M33 -10 Q-1 " + mix(-51, 11) + " -38 -20 Q-1 " + mix(-56, 6) + " 33 -10Z"
    : "M-40 9 Q-4 " + mix(-43, 20) + " 43 -30 Q-7 " + mix(-48, 15) + " -40 9Z";
  paint(fold, "#a4407080");
  if (opening) {
    ctx.save();
    ctx.globalAlpha = .58 * opening;
    const lower = far ? " Q-3 " + mix(68, 34) + " 40 5Z" :
      " C16 " + mix(37, 20) + " -24 " + mix(40, 29) + " -43 22Z";
    const rim = far ? "M40 5 Q-3 " + mix(60, 34) + " -35 -5" :
      "M-43 22 C-24 " + mix(38, 29) + " 16 " + mix(31, 20) + " 62 -22";
    paint(rim + lower, "#842047");
    ctx.restore();
  }
  ctx.save();
  ctx.translate(0, 3);
  paint(edge + lash, "#d1397066");
  ctx.restore();
  const ink = ctx.createLinearGradient(far ? 40 : -43, 0, far ? -40 : 62, 0);
  ink.addColorStop(0, "#9b3658");
  ink.addColorStop(.36, "#4d1a43");
  ink.addColorStop(.82, "#211132");
  ink.addColorStop(1, "#140d2a");
  paint(edge + lash, ink);
  if (opening) {
    ctx.save();
    ctx.globalAlpha = .65 * opening;
    paint(edge + lash, "#0b0511");
    // Follow the top edge until the upper lashes turn under.
    for (const u of [.16, .26, .32, .42, .55, .64, .75]) {
      const v = 1 - u;
      const x = far ? -35 * v * v - 14 * u * v + 40 * u * u :
        62 * v ** 3 + 42 * v * v * u - 93 * v * u * u - 43 * u ** 3;
      const y = far ? -5 * v * v + 2 * u * v * mix(-59, 20) + 5 * u * u :
        -22 * v ** 3 + 3 * v * v * u * mix(-40, 3) + 3 * v * u * u * mix(-26, 27) + 22 * u ** 3;
      ctx.save();
      ctx.translate(x, y + 1);
      ctx.scale((far ? -1 : 1) * (.9 - u), opening * (1.4 - u));
      paint("M-4 2 Q4 0 8 -11 Q8 -2 2 2Z", "#25132c");
      ctx.restore();
    }
    ctx.restore();
  }
  // Each tuft grows from a point on its moving lid. The far lashes turn
  // toward the face outline while the near lashes sweep under the fringe.
  for (const [u, length] of [[.96, 1.04], [.92, .68], [.855, .82], [.73, .59], [.66, .38]]) {
    const v = 1 - u;
    const x = far ? 40 * v * v - 6 * u * v - 35 * u * u :
      -43 * v ** 3 - 72 * v * v * u + 48 * v * u * u + 62 * u ** 3;
    const y = far ? 5 * v * v + 2 * u * v * mix(-36, 34) - 5 * u * u :
      22 * v ** 3 + 3 * v * v * u * mix(-16, 29) + 3 * v * u * u * mix(-20, 20) - 22 * u ** 3;
    ctx.save();
    ctx.translate(x, y - 1);
    ctx.scale((far ? -.74 : 1) * length, length);
    ctx.rotate(mix(-.8, .24 + v * 1.55));
    paint("M-3 -2 Q8 2 16 -6 Q11 2 1 2Z", "#241131");
    paint("M-2 0 Q5 3 12 1 Q7 4 0 2Z", "#45142e");
    ctx.restore();
  }
  ctx.restore();
  cageFadeLids(ctx, t);
}

function cageSceneExpression(host, id, intensity) {
  const [pin, ...eyes] = cageExpressions[id];
  const [x, y] = eyes[0];
  const [u, v] = eyes.at(-1);
  const tilt = Math.atan2(v - y, u - x);
  const frame = document.createElement("span");
  frame.className = "expression-frame";
  frame.setAttribute("aria-hidden", "true");
  const scene = document.createElement("span");
  scene.className = "expression-scene";
  scene.dataset.pose = id;
  scene.dataset.level = intensity || "soft";
  frame.append(scene);

  const parent = host.querySelector(".scene-art") || host;
  parent.prepend(frame);
  const { place, faceSize, profile } = cageMountRig(scene, id, intensity);
  const pupils = [];
  const highlights = [];
  const lids = [];
  const macaron = id === "herdr-gemini-macaron";
  const art = macaron ? null : new Image();
  for (const [cx, cy, radius, skin, contour] of eyes) {
    // Keep the painted iris color and lashes. Only the pupil moves inside the aperture.
    const iris = document.createElement("span");
    iris.className = "expression-iris";
    const pupil = document.createElement("span");
    pupil.className = "expression-pupil";
    const width = radius * 1.6;
    pupil.style.backgroundSize = 1672 / width * 100 + "% " + 941 / width * 100 + "%";
    pupil.style.backgroundPosition = (cx - width / 2) / (1672 - width) * 100 + "% " +
      (cy - width / 2) / (941 - width) * 100 + "%";
    iris.append(pupil);
    place(iris, cx, cy, width);
    pupils.push(pupil);
    const lid = document.createElement("canvas");
    lid.className = "expression-lid";
    lid.width = lid.height = macaron ? 96 : 192;
    const ctx = lid.getContext("2d");
    if (!ctx) { frame.remove(); return; }
    ctx.scale(lid.width / 192, lid.height / 192);
    ctx.translate(96, 96);
    const mask = contour && new Path2D(contour);
    const angle = profile ? .12 : tilt * .78;
    const flip = profile || cx === u ? -1 : 1;
    const scale = radius * 3.5 / 192;
    let texture = macaron ? cageMacaronLid(cx === x) : null;
    art?.addEventListener("load", () => {
      if (scene.isConnected) texture = cageLidTexture(art, skin, cx, cy, angle, flip * scale, scale, 1672, 941, profile);
    }, { once: true });
    lids.push(closed => {
      // Clear before clipping so a profile's antialiased edge leaves no residue.
      ctx.clearRect(-96, -96, 192, 192);
      if (!closed) return;
      if (macaron) return cageMacaronBlink(ctx, texture, cx === x, closed);
      ctx.save();
      if (mask) ctx.clip(mask);
      ctx.rotate(angle);
      ctx.scale(flip, 1);
      cageDrawLid(ctx, skin, closed, profile, texture);
      ctx.restore();
      cageFadeLids(ctx, closed);
    });
    const light = document.createElement("span");
    light.className = "expression-light";
    place(light, cx, cy, radius * .32);
    highlights.push(light);
    place(lid, cx, cy, radius * 3.5);
  }
  const source = getComputedStyle(scene).backgroundImage.match(/^url\("(.+)"\)$/);
  if (art && source) art.src = source[1];
  const star = document.createElement("span");
  star.className = "expression-star";
  place(star, pin[0], pin[1], eyes.at(-1)[2] * 1.9);
  function paint(dx, dy) {
    const amount = Math.min(1, Math.hypot(dx, dy) * 3);
    for (const pupil of pupils) {
      pupil.style.opacity = amount;
      pupil.style.transform = "translate(" + (dx * 12) + "%," + (dy * 6) + "%)";
    }
    for (const light of highlights) {
      light.style.opacity = amount * .24;
      light.style.transform = "translate(" + (dx * 80 - 30) + "%," + (dy * 55 - 25) + "%)";
    }
  }

  paint(0, 0);
  return cageTrackPortrait(host, frame, scene, intensity, {
    eyeX: (x + u) / (2 * 1672), eyeY: (y + v) / (2 * 941), tilt, paint,
    reach: .32, faceSize, profile,
    paintLids(closed) {
      for (const draw of lids) draw(closed);
    },
  });
}
