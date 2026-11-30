// 道路与地形：真实 PBR 沥青、湿滑反射、路缘、标线、草地与湖面
//
// 做法要点
// - 路面用 ambientCG 的沥青贴图（颜色/法线/粗糙度），按世界坐标平铺
// - 湿滑靠 roughnessMap 全图压暗 + 一点金属度，让环境反射出现
// - 标线是独立网格，抬高 1mm 避免 z-fighting，用多边形偏移兜底
// - 草地用真实草地贴图 + 远处低频色变，避免大面积重复感
// - 湖面用 Reflector（真实平面反射），不是假高光
import * as THREE from 'three';
import { CONFIG } from '../core/config.js';
import { loadTexture } from './assets.js';
import { toonMaterial } from './toon.js';

const ROAD_LEN = 1600;
const Z_FAR = -ROAD_LEN * 0.75;
const Z_NEAR = ROAD_LEN * 0.25;

/* 世界坐标平铺的 UV 缩放：1 单位 = 1 米 */
function uvScaleFor(geo, metersPerTile) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / metersPerTile, pos.getZ(i) / metersPerTile);
  }
  uv.needsUpdate = true;
}

/* ══════════════════════════════════════════════════════════
   草地色块纹理
   3D 动画的草地不是均匀的绿，而是由几块不同的绿拼成。
   顶点色做不到这一点（受网格密度限制），所以画一张平铺贴图：
   在低分辨率画布上撒随机圆斑，用 NearestFilter 放大，
   得到边缘硬朗的色块 —— 正是手绘动画的笔触感。
   ══════════════════════════════════════════════════════════ */
function makeGrassPatchTexture() {
  const N = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  // 底色：略低于 1.0，给色斑留出「变亮」和「变暗」两个方向
  g.fillStyle = '#f2f7ee';
  g.fillRect(0, 0, N, N);

  // 三档色块。对比度要够大：贴图是「乘算」的，
  // 只动几个百分点在 ACES 之后完全看不出来。
  // 这里直接给出 0.6~1.15 的亮度区间 + 明显的色相偏移。
  // 关键：色斑必须「叠加但不累积」。用普通 alpha 混合时，
  // 多个色斑重叠会越乘越暗（出现纯色黑洞）。
  // 改成先铺一层浅色底，再用 source-over 半透明圆斑，
  // 且 alpha 控制在 0.35~0.5，保证最暗处仍在 0.55 以上。
  const tones = [
    'rgba(215, 255, 150, 0.50)',   // 亮黄绿
    'rgba(150, 240, 175, 0.45)',   // 青绿
    'rgba(185, 210, 250, 0.34)',   // 冷蓝（阴影侧）
  ];
  let seed = 20241130;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 34; i++) {
    const x = rnd() * N, y = rnd() * N;
    const r = 5 + rnd() * 13;
    const tone = tones[Math.floor(rnd() * tones.length)];
    // 画两次（含环绕），保证平铺接缝处连续
    for (const ox of [-N, 0, N]) {
      for (const oy of [-N, 0, N]) {
        const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grd.addColorStop(0, tone);
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd;
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  // 线性过滤 + mipmap：远处会自然混成均值，不会闪
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ══════════════════════════════════════════════════════════
   路面纹理
   卡通路面不是纯灰：它有「补丁」——深浅不一的沥青块。
   只用平涂色会让路面变成一块塑料板，缺少质感。
   画法与草地同理：低分辨率画布 + 软边色斑 + 平铺。
   ══════════════════════════════════════════════════════════ */
function makeRoadPatchTexture() {
  const N = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.fillStyle = '#f4f4f6';
  g.fillRect(0, 0, N, N);

  const tones = [
    'rgba(210, 212, 220, 0.45)',   // 深一点
    'rgba(255, 255, 255, 0.32)',   // 浅一点
    'rgba(232, 234, 240, 0.40)',
  ];
  let seed = 77123;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 20; i++) {
    const x = rnd() * N, y = rnd() * N;
    const r = 6 + rnd() * 15;
    const tone = tones[Math.floor(rnd() * tones.length)];
    for (const ox of [-N, 0, N]) {
      for (const oy of [-N, 0, N]) {
        const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grd.addColorStop(0, tone);
        grd.addColorStop(1, 'rgba(244,244,246,0)');
        g.fillStyle = grd;
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ══════════════════════════════════════════════════════════
   地形高度
   景物（树 / 草 / 石头）必须和地面采样同一套函数，
   否则远处的东西会悬空或埋进土里。

   ⚠️ 起坡距离必须大于网格间距：
   地面网格是 GROUND_SEG 段铺满 GROUND_SIZE，一格 = GROUND_SIZE/GROUND_SEG。
   如果缓坡从「离路 6m」就开始，而一格有 12m，那么 x=0 的顶点（高度 0）
   和 x=12 的顶点（高度 3m）之间会被线性插值 —— 路边缘（x=7.2）就被
   抬到 1.8m，草坡直接把路面埋掉一半。起坡点必须落在「至少一格之外」。
   ══════════════════════════════════════════════════════════ */
export const GROUND_SIZE = 2400;
// 细分必须够密：一格 = GROUND_SIZE / GROUND_SEG。
// 220 段（一格 11m）时缓坡才平滑，但 4.8 万个顶点 × 每帧阴影 pass 太重，
// 截图脚本会超时。折中到 150 段（一格 16m），
// 同时把起坡距离提到一格之外，避免路边缘被插值抬起。
export const GROUND_SEG = 150;              // 一格约 16m
const RISE_START = 24;                      // 离路面多远才开始起坡（米）
const RISE_END = 150;                       // 到这个距离达到完整起伏

export function terrainHeight(x, z, roadHalf) {
  const distRoad = Math.abs(x) - roadHalf;
  const w = THREE.MathUtils.smoothstep(distRoad, RISE_START, RISE_END);
  if (w <= 0) return 0;
  const h1 = Math.sin(x * 0.0043 + 1.2) * Math.cos(z * 0.0038 - 0.7);
  const h2 = Math.sin(x * 0.0130 - 2.1) * Math.cos(z * 0.0110 + 1.6);
  const rise = (h1 * 0.72 + h2 * 0.28) * 34;
  return Math.max(0, rise) * w;
}

/**
 * @param {THREE.Scene} scene
 * @param {object} weather
 * @param {boolean} quality
 */
export async function buildEnvironment(scene, weather, quality = 'high') {
  const root = new THREE.Group();
  root.name = 'environment';
  scene.add(root);

  const { roadHalf } = CONFIG;
  const W = weather;

  // ── 贴图（并行） ─────────────────────────────────────
  const [asphaltC, asphaltN, asphaltR, grassC, grassN, grassR,
    rockC, rockN, snowC, snowN] = await Promise.all([
    loadTexture('assets/tex/asphalt_color.webp', { srgb: true }),
    loadTexture('assets/tex/asphalt_normal.webp'),
    loadTexture('assets/tex/asphalt_rough.webp'),
    loadTexture('assets/tex/grass_color.webp', { srgb: true }),
    loadTexture('assets/tex/grass_normal.webp'),
    loadTexture('assets/tex/grass_rough.webp'),
    loadTexture('assets/tex/rock_color.webp', { srgb: true }),
    loadTexture('assets/tex/rock_normal.webp'),
    loadTexture('assets/tex/snow_color.webp', { srgb: true }),
    loadTexture('assets/tex/snow_normal.webp'),
  ]);

  const isSnow = W.snow > 0;
  const isNight = W.id === 'night';

  /* ══════════════════════════════════════════════════════
     地面：草 / 雪
     ══════════════════════════════════════════════════════ */
  // 大平面 + 足够密的细分。细分密度直接决定缓坡的平滑度，
  // 也决定「路边缘会不会被插值抬起来」（见 terrainHeight 的说明）。
  const groundGeo = new THREE.PlaneGeometry(
    GROUND_SIZE, GROUND_SIZE, GROUND_SEG, GROUND_SEG,
  );
  groundGeo.rotateX(-Math.PI / 2);
  // 地面不投阴影（它自己不挡光），只接收——省掉一次 shadow pass
  groundGeo.attributes.position.setUsage(THREE.StaticDrawUsage);

  // ── 起伏：平坦地面一直铺到地平线是「假」的最大来源 ──
  // 3D 动画的草地一定有缓坡：远处的小丘把地平线切成不规则的线，
  // 画面立刻有了纵深。道路本身必须保持水平，所以只在离路 6m 外
  // 才开始抬升，且只往上不往下（往下会让路面悬空）。
  {
    const gp = groundGeo.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      // 注意：几何在 rotateX 之后，平面局部坐标里 z 对应世界 z，
      // 而整块地面随后还会被整体平移，所以这里用「局部坐标 + 世界偏移」
      // 的方式算高度，才能和 terrainHeight 对齐。
      gp.setY(i, terrainHeight(gp.getX(i), gp.getZ(i) + Z_FAR * 0.5, roadHalf));
    }
    gp.needsUpdate = true;
    groundGeo.computeVertexNormals();
  }

  // 草地纹理平铺：一张 64px 的色块图铺满 18m，
  // 这样每个色斑在世界里约 2~4m，是「脚下看得见、远处融成一片」的尺寸。
  // 平铺尺寸 11m：色斑在世界里约 1.5~2.5m，
  // 既能在脚下看出色块，远处又会被 mipmap 融成柔和的绿。
  uvScaleFor(groundGeo, isSnow ? 26 : 11);

  // 卡通地面：不要照片贴图。照片的细碎噪声是「写实感」和「脏」的来源。
  // 用平涂绿 + 顶点色做出色块变化，这才是手绘感。
  // 草地基色：不能太荧光。0x8ccf6a 在 sRGB 里接近荧光绿，
  // 而动画里的草是「带黄的绿」或「带青的绿」，明度稍低一点反而更耐看。
  // vertexColors 必须在创建时传进去：它是编译期宏，事后改会静默失效
  // （之前草地一片纯绿就是这个原因）。
  const grassTex = isSnow ? null : makeGrassPatchTexture();
  // 夜间草地不能太暗：卡通夜景里草地是「深蓝绿」，还能看出是草地。
  // 写实夜景才允许暗部死黑，动画里那会让画面塌成一片。
  const groundMat = toonMaterial(
    isSnow ? 0xeef6ff : (isNight ? 0x6f8f7e : 0x6cb85c),
    {
      fog: true, rim: 0,
      vertexColors: !isSnow,
      map: grassTex,
    },
  );
  // 雪天专用材质：无贴图、无顶点色、纯白偏冷
  const snowGroundMat = toonMaterial(0xf4f8ff, { fog: true, rim: 0 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(0, -0.02, Z_FAR * 0.5);
  ground.receiveShadow = true;
  root.add(ground);

  /* ── 草地色变：不用叠加平面（会盖住路面），改用顶点色 ──── */
  if (!isSnow) {
    const g = groundGeo.attributes.position;
    const colors = new Float32Array(g.count * 3);
    // 顶点色是「乘算」的，所以值围绕 1.0 上下波动。
    // 色相一起动：低档偏黄（R↑B↓），高档偏青（R↓B↑）。
    //
    // ⚠️ 顶点色受网格密度限制：一格 16m，插值后色块会被拉成一大片，
    // 看起来仍然均匀。所以这里只负责「大尺度的低频变化」，
    // 真正的「色块」交给下面的平铺纹理。
    for (let i = 0; i < g.count; i++) {
      const x = g.getX(i), z = g.getZ(i);
      const n = Math.sin(x * 0.0075) * Math.cos(z * 0.0062)
        + Math.sin(x * 0.0038 + 1.7) * 0.8;
      const t = THREE.MathUtils.clamp((n + 1.8) / 3.6, 0, 1);
      const step = Math.floor(t * 3) / 2;   // 0, 0.5, 1
      colors[i * 3] = 1.10 - step * 0.26;        // R：低档偏黄
      colors[i * 3 + 1] = 1.02 + step * 0.02;
      colors[i * 3 + 2] = 0.70 + step * 0.50;    // B：高档偏青
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  /* ══════════════════════════════════════════════════════
     路面
     ══════════════════════════════════════════════════════ */
  const roadGeo = new THREE.PlaneGeometry(roadHalf * 2, ROAD_LEN, 1, 1);
  roadGeo.rotateX(-Math.PI / 2);
  uvScaleFor(roadGeo, 7.0);

  const wet = W.roadWet;
  // 卡通路面：平涂，湿滑靠颜色变深来表达（不是靠 PBR 反射）
  const roadBase = isNight ? 0x3a3d48 : 0x74787f;
  const roadMat = toonMaterial(roadBase, {
    fog: true, map: makeRoadPatchTexture(),
  });

  const road = new THREE.Mesh(roadGeo, roadMat);
  road.position.set(0, 0, (Z_FAR + Z_NEAR) * 0.5);
  road.receiveShadow = true;
  root.add(road);

  /* ── 路肩（水泥板） ─────────────────────────────────── */
  const shoulderMat = toonMaterial(isSnow ? 0xeef4fa : 0xd8d2c0, { fog: true });
  const shoulderGeo = new THREE.BoxGeometry(1.5, 0.16, ROAD_LEN, 1, 1, 1);
  uvScaleFor(shoulderGeo, 4.0);
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(shoulderGeo, shoulderMat);
    sh.position.set(s * (roadHalf + 0.75), 0.07, (Z_FAR + Z_NEAR) * 0.5);
    sh.receiveShadow = true;
    sh.castShadow = false;
    root.add(sh);
  }

  /* ── 路缘石（红白相间，但要做得像真石头） ───────────── */
  const kerbGeo = new THREE.BoxGeometry(0.28, 0.20, 4.2);
  uvScaleFor(kerbGeo, 2.0);
  const kerbRed = toonMaterial(0xf2705a, { fog: true });
  const kerbWhite = toonMaterial(0xfdfbf4, { fog: true });
  const KERB_STEP = 4.4;
  const KERB_COUNT = Math.ceil(ROAD_LEN / KERB_STEP);
  const kerbInstances = [];
  const kerbColors = [];
  for (let i = 0; i < KERB_COUNT; i++) {
    for (const s of [-1, 1]) {
      kerbColors.push(i % 2 ? kerbRed : kerbWhite);
      kerbInstances.push({ s, z: Z_NEAR - i * KERB_STEP });
    }
  }
  // 用两个 InstancedMesh（红 / 白）分区，避免每组 300 draw call
  const redPos = [], whitePos = [];
  for (const k of kerbInstances) {
    (Math.round(-k.z / KERB_STEP) % 2 ? redPos : whitePos).push(k);
  }
  const mkKerbMesh = (mat, list) => {
    const im = new THREE.InstancedMesh(kerbGeo, mat, list.length);
    im.castShadow = false;
    im.receiveShadow = true;
    const m = new THREE.Matrix4();
    list.forEach((k, i) => {
      m.makeTranslation(k.s * (roadHalf + 0.70), 0.09, k.z);
      im.setMatrixAt(i, m);
    });
    im.instanceMatrix.needsUpdate = true;
    root.add(im);
    return im;
  };
  const kerbRedIM = mkKerbMesh(kerbRed, redPos);
  const kerbWhiteIM = mkKerbMesh(kerbWhite, whitePos);

  /* ══════════════════════════════════════════════════════
     标线：虚线 + 边线 + 车道序号
     ══════════════════════════════════════════════════════ */
  // 卡通标线：干净的白/黄，不平滑过渡
  const lineMat = toonMaterial(0xf6f2e6, { fog: true });
  lineMat.polygonOffset = true;
  lineMat.polygonOffsetFactor = -3;
  lineMat.polygonOffsetUnits = -3;
  const lineGroup = new THREE.Group();
  root.add(lineGroup);

  // 虚线：InstancedMesh
  const { laneX } = CONFIG;
  const DASH_LEN = 3.2;
  const DASH_GAP = 6.0;
  const dashGeo = new THREE.BoxGeometry(0.115, 0.010, DASH_LEN);
  const lanesBetween = [-1, 1, 3];  // 车道分隔在 x = ±(1,3) 附近
  const dashX = [];
  for (let i = 0; i < laneX.length - 1; i++) {
    dashX.push((laneX[i] + laneX[i + 1]) * 0.5);
  }
  const dashCount = Math.ceil(ROAD_LEN / (DASH_LEN + DASH_GAP));
  const dashIM = new THREE.InstancedMesh(dashGeo, lineMat,
    dashCount * dashX.length);
  const dm = new THREE.Matrix4();
  let di = 0;
  for (const x of dashX) {
    for (let i = 0; i < dashCount; i++) {
      dm.makeTranslation(x, 0.008, Z_NEAR - i * (DASH_LEN + DASH_GAP));
      dashIM.setMatrixAt(di++, dm);
    }
  }
  dashIM.instanceMatrix.needsUpdate = true;
  dashIM.receiveShadow = true;
  lineGroup.add(dashIM);

  // 两侧实线
  for (const s of [-1, 1]) {
    const sl = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.010, ROAD_LEN), lineMat,
    );
    sl.position.set(s * (roadHalf - 0.30), 0.008, (Z_FAR + Z_NEAR) * 0.5);
    lineGroup.add(sl);
  }

  /* ── 车道序号（贴在地面，随路面流动） ───────────────── */
  const numTex = [];
  for (let i = 0; i < 4; i++) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.font = '900 92px -apple-system, "Helvetica Neue", Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.fillText(String(i + 1), 64, 68);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    numTex.push(t);
  }
  const laneNums = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.6),
      new THREE.MeshBasicMaterial({
        map: numTex[i], transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.PI;
    m.position.set(laneX[i], 0.012, 0);
    lineGroup.add(m);
    laneNums.push(m);
  }

  /* ── 当前车道高亮（动态车道色光带 + 流动引导箭头） ───────── */
  const hlCv = document.createElement('canvas');
  hlCv.width = 128; hlCv.height = 512;
  const hg = hlCv.getContext('2d');
  // 横向：中间柔亮、两侧渐隐 + 双侧细边线
  const grad = hg.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.10, 'rgba(255,255,255,0.65)');
  grad.addColorStop(0.16, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.84, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.90, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  hg.fillStyle = grad;
  hg.fillRect(0, 0, 128, 512);
  // 前行箭头纹样（增强锁定车道的方向感）
  hg.strokeStyle = 'rgba(255,255,255,0.85)';
  hg.lineWidth = 6;
  hg.lineCap = 'round';
  hg.lineJoin = 'round';
  for (let cy = 64; cy < 512; cy += 128) {
    hg.beginPath();
    hg.moveTo(34, cy + 20);
    hg.lineTo(64, cy - 12);
    hg.lineTo(94, cy + 20);
    hg.stroke();
  }
  // 纵向：靠近骑手处清晰，向前平滑淡出
  hg.globalCompositeOperation = 'destination-in';
  const vg = hg.createLinearGradient(0, 512, 0, 0);
  vg.addColorStop(0, 'rgba(0,0,0,1)');
  vg.addColorStop(0.42, 'rgba(0,0,0,0.60)');
  vg.addColorStop(1, 'rgba(0,0,0,0)');
  hg.fillStyle = vg;
  hg.fillRect(0, 0, 128, 512);
  const hlTex = new THREE.CanvasTexture(hlCv);
  hlTex.wrapS = THREE.ClampToEdgeWrapping;
  hlTex.wrapT = THREE.RepeatWrapping;
  hlTex.colorSpace = THREE.SRGBColorSpace;
  const hlMat = new THREE.MeshBasicMaterial({
    map: hlTex, transparent: true, opacity: isNight ? 0.34 : 0.22,
    depthWrite: false,
    color: CONFIG.laneColors[1],
    polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
  });
  const hl = new THREE.Mesh(new THREE.PlaneGeometry(3.35, 110), hlMat);
  hl.rotation.x = -Math.PI / 2;
  hl.position.set(laneX[1], 0.015, -44);
  root.add(hl);
  const _hlColor = new THREE.Color(CONFIG.laneColors[1]);
  const _hlTarget = new THREE.Color(CONFIG.laneColors[1]);

  /* ══════════════════════════════════════════════════════
     湖面（真实平面反射）
     ══════════════════════════════════════════════════════ */
  let lake = null;
  const LAKE_X = -(roadHalf + 34);
  {
    const waterN = await loadTexture('assets/tex/rock_normal.webp', {
      repeat: [26, 26],
    });
    // 卡通水面：一块平涂的蓝，靠颜色和形状说话
    const lakeMat = toonMaterial(isNight ? 0x1e3a5c : 0x59b8e8, { fog: true });
    const lakeGeo = new THREE.PlaneGeometry(90, ROAD_LEN);
    lakeGeo.rotateX(-Math.PI / 2);
    lake = new THREE.Mesh(lakeGeo, lakeMat);
    lake.position.set(LAKE_X, -0.26, (Z_FAR + Z_NEAR) * 0.5);
    lake.userData.baseHex = isNight ? 0x1e3a5c : 0x59b8e8;
    lake.receiveShadow = true;
    root.add(lake);

    // 岸边沙滩（缓冲带，避免水直接切草地）
    const shoreMat = toonMaterial(0xe8dcc0, { fog: true });
    const shoreGeo = new THREE.PlaneGeometry(9, ROAD_LEN);
    shoreGeo.rotateX(-Math.PI / 2);
    uvScaleFor(shoreGeo, 5);
    const shore = new THREE.Mesh(shoreGeo, shoreMat);
    shore.position.set(-(roadHalf + 4.2), -0.06, (Z_FAR + Z_NEAR) * 0.5);
    shore.receiveShadow = true;
    root.add(shore);
  }

  /* ══════════════════════════════════════════════════════
     每帧
     ══════════════════════════════════════════════════════ */
  let scroll = 0;
  let _isNight = isNight;
  const DASH_STEP = DASH_LEN + DASH_GAP;
  const KERB_PERIOD = KERB_STEP * 2;

  function update(dt, speed, laneFloat, time = 0, fever = false) {
    scroll += speed * dt;

    // 真实路面流速：沥青补丁纹理 + 车道虚线 + 红白路缘石全部按周期向 +Z 滚动
    if (roadMat.map) roadMat.map.offset.y = -(scroll / 7.0) % 1;
    dashIM.position.z = scroll % DASH_STEP;
    const kerbZ = scroll % KERB_PERIOD;
    kerbRedIM.position.z = kerbZ;
    kerbWhiteIM.position.z = kerbZ;

    // 车道号：每 30 米一轮，跟着路面流
    for (let i = 0; i < 4; i++) {
      laneNums[i].position.z = 8 - (scroll % 30);
    }

    // 当前车道高亮平滑跟随 + 车道色渐变 + 狂热态金光
    const { laneX: lx } = CONFIG;
    const f = Math.max(0, Math.min(3, laneFloat));
    const i0 = Math.floor(f);
    const tt = f - i0;
    hl.position.x = lx[i0] * (1 - tt) + lx[Math.min(3, i0 + 1)] * tt;
    const laneIdx = Math.round(f);
    _hlTarget.setHex(fever ? 0xffd166 : (CONFIG.laneColors[laneIdx] || 0x3fb6d6));
    _hlColor.lerp(_hlTarget, Math.min(1, dt * 10));
    hlMat.color.copy(_hlColor);
    const baseOp = _isNight ? 0.34 : 0.22;
    hlMat.opacity = fever ? (baseOp + 0.14 + Math.sin(time * 9) * 0.04) : baseOp;

    // 卡通水面：颜色极缓慢地明暗呼吸，暗示水在动
    if (lake) {
      const baseL = lake.userData.baseLum ?? 1;
      const pulse = 1 + Math.sin(time * 0.6) * 0.035;
      lake.material.color.setHex(lake.userData.baseHex);
      lake.material.color.multiplyScalar(pulse * baseL);
    }
  }

  function applyWeather(next) {
    const snow = next.snow > 0;
    const night = next.id === 'night';
    _isNight = night;
    const wet2 = next.roadWet;

    // 卡通化后只需换颜色：湿路面更深、雪地更亮
    roadMat.color.setHex(
      night ? 0x343742
        : snow ? 0xa8b0bc
          : wet2 > 0.4 ? 0x5c606a : 0x74787f,
    );
    hlMat.opacity = night ? 0.34 : 0.22;

    // 雪天换一套「纯雪」材质：草地贴图 + 顶点色都是草专属的外观，
    // 留着会让雪地上透出绿色的草纹。
    // 换材质而不是改材质：map / vertexColors 都是编译期宏，
    // 运行时改它们不会重建 program，只会静默失效。
    ground.material = snow ? snowGroundMat : groundMat;
    groundMat.color.setHex(night ? 0x6f8f7e : 0x6cb85c);

    if (lake) {
      lake.userData.baseHex = night ? 0x1e3a5c : snow ? 0x9cc4dc : 0x59b8e8;
      lake.material.color.setHex(lake.userData.baseHex);
    }
  }

  function dispose() {
    root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) m.dispose();
    });
    if (root.parent) root.parent.remove(root);
  }

  return {
    root, update, dispose, applyWeather,
    get scroll() { return scroll; },
    materials: { roadMat, groundMat, lineMat, hlMat, shoulderMat },
  };
}
