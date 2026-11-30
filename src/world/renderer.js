// 渲染核心：PBR 管线、HDRI 环境光、阴影、后处理
//
// 与旧版的根本区别
// 旧：MeshToonMaterial + 反向外壳描边 + 纯色天空盒 → 卡通 demo 味
// 新：MeshStandardMaterial + HDR 环境贴图（IBL）+ 级联软阴影 + GTAO 环境光遮蔽
//     + ACES 色调映射 + 轻量调色 → 商业游戏观感
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

/* ══════════════════════════════════════════════════════════
   最终调色：3D 动画（Pixar / Disney / Animal Crossing）

   与「治愈系写实」的区别
   治愈系：低对比、雾感、柔光、低饱和 —— 追求「舒服」
   动画感：明暗分离硬、色彩饱和、暗部偏冷、无雾感 —— 追求「形」

   动画画面靠这四件事成立：
   1. 暗部不是黑，是偏蓝紫的深色（阴影里有颜色）
   2. 明暗交界清楚（S 曲线要陡）
   3. 整体饱和度高（低饱和会立刻退回「写实摄影」）
   4. 没有灰雾（雾会吃掉饱和度，是「远处发灰」的元凶）
   ══════════════════════════════════════════════════════════ */
const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.18 },
    uContrast: { value: 1.05 },
    uVignette: { value: 0.10 },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(0xffffff) },
    uSpeed: { value: 0 },
    uSpeedLines: { value: 0 },
    uBoost: { value: 0 },
    uShake: { value: 0 },
    uAberration: { value: 0.0 },
    uGrain: { value: 0.002 },        // 动画画面是干净的，颗粒只为防色带
    // 阴影抬升：抬到「深蓝紫」而不是「灰」。
    // 抬升不足会死黑，抬太多会像蒙了一层灰膜。
    uLift: { value: new THREE.Color(0.055, 0.060, 0.105) },
    uGain: { value: new THREE.Color(1.035, 1.010, 0.975) },  // 高光偏暖
    uTint: { value: new THREE.Color(1.0, 1.0, 1.0) },        // 不做整体偏移
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uSaturation, uContrast, uVignette, uTime, uFlash;
    uniform float uSpeed, uSpeedLines, uBoost, uShake, uAberration, uGrain;
    uniform vec3 uFlashColor, uLift, uGain, uTint;
    varying vec2 vUv;

    float hash(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }

    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);

      // ── 柔和的速度气流 ──
      // 治愈系不需要「拉丝」，但高速时边缘有一点流动感仍然舒服。
      // 强度只有赛车版的 1/4，且只作用在最外圈。
      float blurAmt = (uSpeed * uSpeed * 0.013 + uBoost * 0.010);
      vec3 col;
      if (blurAmt > 0.0010) {
        float edge = smoothstep(0.10, 0.42, r2);
        float amt = blurAmt * edge;
        vec3 acc = vec3(0.0);
        float wsum = 0.0;
        for (int i = 0; i < 7; i++) {
          float t = float(i) / 6.0;
          float w = 1.0 - t * 0.60;
          acc += texture2D(tDiffuse, uv - c * t * amt).rgb * w;
          wsum += w;
        }
        col = acc / wsum;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }

      // 色散：只留一丝，几乎不可见
      float ab = uAberration + uSpeed * 0.0006;
      if (ab > 0.0002) {
        vec2 off = c * ab;
        col.r = mix(col.r, texture2D(tDiffuse, uv + off).r, 0.7);
        col.b = mix(col.b, texture2D(tDiffuse, uv - off).b, 0.7);
      }

      // ── 1. 抬阴影（去死黑）──
      // 这一步在对比度调整之前做，否则先压对比会把黑压得更死。
      // 用 lift*(1-col) 的形状：越暗抬得越多，亮部几乎不动。
      // ⚠️ 指数从 2.5 降到 1.6：过陡的曲线只抬最暗的 10%，
      // 而天空这种中间调几乎不受影响 —— 真正的死黑反而没被救到。
      vec3 shadowMask = 1.0 - col;
      shadowMask = shadowMask * shadowMask;
      col = col + uLift * shadowMask;

      // ── 2. 饱和度（放在对比之前）──
      // 顺序很重要：对比会拉开通道差，先提饱和再拉对比，
      // 结果会过冲成荧光色；先拉对比再提饱和才是可控的。
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaturation);

      // ── 3. 对比：只作用于亮度，不动色相 ──
      // 关键：不能对 RGB 三个通道分别做 S 曲线。
      // 那样亮通道被推向 1、暗通道推向 0，等于把颜色「漂白」——
      // 天空的蓝就是这样被冲成淡青的。
      //
      // 正确做法：只改亮度，用「加法」而不是「乘法」。
      // 乘法 col *= lumS/lum 在暗部会放大成天文数字（lum→0 时爆炸），
      // 加法 delta 永远只搬动亮度，色相原封不动。
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float lumS = smoothstep(0.14, 0.88, clamp(lum, 0.0, 1.0));
      lumS = (lumS - 0.5) * uContrast + 0.5;
      col += vec3(lumS - lum);
      col = clamp(col, vec3(0.0), vec3(1.0));

      // ── 4. 暖偏移 ──
      col *= uTint * uGain;

      // 冲刺：轻微冷蓝提亮（不是「氮气」那种侵略性的偏移）
      col = mix(col, col * vec3(0.96, 0.99, 1.06), uBoost * 0.30);

      // ── 5. 极轻的暗角：只压最角上一点点，并不收注意力 ──
      float vig = uVignette + uSpeed * 0.06;
      float v = smoothstep(1.05, 0.15, r2 * vig * 2.2);
      col *= mix(1.0, v, 0.35);

      col = mix(col, uFlashColor, uFlash);

      // 几乎不可见的颗粒（只为了防色带）
      float g = hash(vUv * 1024.0 + fract(uTime)) - 0.5;
      col += g * (uGrain + uShake * 0.03);

      gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }
  `,
};

/* ══════════════════════════════════════════════════════════
   HDR 环境：同时作为背景和 IBL 光源
   ══════════════════════════════════════════════════════════ */
const hdrCache = new Map();

export function loadHDR(renderer, url) {
  if (hdrCache.has(url)) return hdrCache.get(url);
  const p = new Promise((res, rej) => {
    new HDRLoader()
      .setDataType(THREE.HalfFloatType)
      .load(url, (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.LinearSRGBColorSpace;
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const env = pmrem.fromEquirectangular(tex).texture;
        pmrem.dispose();
        tex.dispose();
        res(env);
      }, undefined, rej);
  });
  hdrCache.set(url, p);
  return p;
}

/* ══════════════════════════════════════════════════════════
   渲染器
   ══════════════════════════════════════════════════════════ */
export function createRenderer(canvas, width, height, quality = 'high') {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,          // 由 SMAA 负责，MSAA 在 HDR 管线里代价太高
    powerPreference: 'high-performance',
    alpha: false,
    stencil: false,
  });
  const dprCap = quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio, dprCap));
  renderer.setSize(width, height, false);

  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;

  // ── 色调映射：Neutral，不是 ACES ──
  // ACES 是为写实电影设计的：它把高光滚成白色，代价是
  // 高亮区的饱和度被大量抽走（film look）。对卡通画面这是灾难：
  // 饱和的蓝天一进 ACES 就变成淡青，鲜绿草地变成灰绿。
  // NeutralToneMapping 保色相、只压过曝，正是动画渲染需要的。
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // 环境相关
  renderer.info.autoReset = true;
  return renderer;
}

/* ══════════════════════════════════════════════════════════
   Composer：Render → Bloom → Output → Grade → SMAA

   卡通画面不要 Bloom 太重：光晕会把平涂色块糊成雾。
   阈值调高、强度压低，只让太阳和灯真正发光。
   ══════════════════════════════════════════════════════════ */
export function createComposer(renderer, scene, camera, width, height, quality = 'high') {
  const composer = new EffectComposer(renderer);
  composer.setSize(width, height);
  composer.setPixelRatio(renderer.getPixelRatio());

  composer.addPass(new RenderPass(scene, camera));

  let bloom = null;
  if (quality !== 'low') {
    bloom = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      quality === 'high' ? 0.16 : 0.11,
      0.62,   // radius 收紧：卡通的发光是「一圈硬光晕」，不是大片雾
      0.92,   // 阈值高 → 只有真正亮的东西才发光
    );
    composer.addPass(bloom);
  }

  // 顺序很关键：先 OutputPass 做色调映射 + sRGB 编码，
  // 调色再作用在显示空间（0..1）上，这才是正确的色彩管线。
  composer.addPass(new OutputPass());

  const grade = new ShaderPass(GRADE_SHADER);
  composer.addPass(grade);

  const smaa = new SMAAPass(width, height);
  smaa.enabled = quality === 'high';
  composer.addPass(smaa);

  return { composer, gradePass: grade, bloomPass: bloom, smaaPass: smaa, gtaoPass: null };
}

/* ══════════════════════════════════════════════════════════
   灯光：太阳（带软阴影）+ 半球补光
   ══════════════════════════════════════════════════════════ */
export function createLights(scene, theme) {
  const t = theme?.light || {};

  const hemi = new THREE.HemisphereLight(
    t.hemiSky ?? 0xbdd8f0, t.hemiGround ?? 0x4a5a3c, t.hemiInt ?? 0.55,
  );
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(t.sunColor ?? 0xfff2dc, t.sunInt ?? 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 120;
  // 紧贴相机的视锥：阴影分辨率给到真正需要的地方
  const D = 30;
  Object.assign(sun.shadow.camera, { left: -D, right: D, top: D * 0.85, bottom: -D * 0.85 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.028;
  sun.shadow.radius = 2.2;      // PCF 采样半径：阴影边缘的柔化
  scene.add(sun);
  scene.add(sun.target);

  // 补光：模拟天光从反方向来的漫射，避免阴影死黑
  const fill = new THREE.DirectionalLight(t.fillColor ?? 0xa8c8e8, t.fillInt ?? 0.30);
  fill.position.set(18, 10, 26);
  scene.add(fill);

  function applyTheme(th) {
    const L = th.light || {};
    if (L.hemiSky != null) hemi.color.set(L.hemiSky);
    if (L.hemiGround != null) hemi.groundColor.set(L.hemiGround);
    if (L.hemiInt != null) hemi.intensity = L.hemiInt;
    if (L.sunColor != null) sun.color.set(L.sunColor);
    if (L.sunInt != null) sun.intensity = L.sunInt;
    if (L.fillColor != null) fill.color.set(L.fillColor);
    if (L.fillInt != null) fill.intensity = L.fillInt;
  }

  return { sun, hemi, fill, applyTheme };
}

/** 阴影相机跟随焦点（车），保证近处阴影始终高分辨率 */
export function followShadow(lights, focusZ) {
  const { sun } = lights;
  const dir = sun.userData.dir || new THREE.Vector3(-0.42, 0.78, 0.46).normalize();
  sun.position.set(
    dir.x * 46,
    dir.y * 46,
    focusZ + dir.z * 46,
  );
  sun.target.position.set(0, 0, focusZ - 6);
  sun.target.updateMatrixWorld();
}
