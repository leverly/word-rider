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
   最终调色：治愈系（Studio Ghibli / A Short Hike / Animal Crossing 那一路）

   与赛车风格的取舍
   - 赛车：强对比、死黑阴影、青蓝暗部、重暗角、高速强模糊
   - 治愈：低对比、抬亮的阴影、暖阳光、几乎无暗角、柔和的气流感

   治愈系的核心不是「加复古滤镜」，而是这三件事：
   1. 阴影不是黑的，而是被环境光填满的柔和蓝紫
   2. 高光不刺眼，而是奶油色的柔光
   3. 中间调饱和度更高，颜色鲜亮但不扎眼
   ══════════════════════════════════════════════════════════ */
const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.22 },
    uContrast: { value: 0.94 },      // <1：降低对比
    uVignette: { value: 0.18 },      // 几乎不要暗角
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(0xffffff) },
    uSpeed: { value: 0 },
    uSpeedLines: { value: 0 },
    uBoost: { value: 0 },
    uShake: { value: 0 },
    uAberration: { value: 0.0 },
    uGrain: { value: 0.004 },        // 颗粒几乎去掉（治愈系画面是干净的）
    // 阴影抬升：把黑提到柔和的暖灰蓝，这是治愈系最关键的一步
    uLift: { value: new THREE.Color(0.085, 0.095, 0.135) },
    uGain: { value: new THREE.Color(1.04, 1.015, 0.965) },  // 高光偏暖
    uTint: { value: new THREE.Color(1.015, 1.0, 0.985) },   // 整体极轻的暖偏移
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
      vec3 shadowMask = 1.0 - col;
      shadowMask = shadowMask * shadowMask * sqrt(max(shadowMask, vec3(0.0)));
      col = col + uLift * shadowMask;

      // ── 2. 饱和度 ──
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaturation);

      // ── 3. 对比：温柔的 S 曲线，不是硬拐点 ──
      col = clamp(col, vec3(0.0), vec3(1.0));
      vec3 s = col * col * (3.0 - 2.0 * col);           // smoothstep S
      col = mix(col, s, 0.30);                           // 只用 30%，保持柔和
      col = (col - 0.5) * uContrast + 0.5;               // uContrast < 1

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

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // 环境相关
  renderer.info.autoReset = true;
  return renderer;
}

/* ══════════════════════════════════════════════════════════
   Composer：Render → GTAO → Bloom → Grade → Output → SMAA
   GTAO 让接触阴影（车与地面、树与草地之间）成立，
   这是「有重量感」的关键，纯直射光永远做不出来。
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
      quality === 'high' ? 0.20 : 0.14,
      0.85,   // radius 大 → 光晕柔而散
      0.88,   // 阈值高 → 只有真正亮的东西才发光
    );
    composer.addPass(bloom);
  }

  // 顺序很关键：先 OutputPass 做色调映射 + sRGB 编码，
  // 调色再作用在显示空间（0..1）上，这才是正确的色彩管线。
  composer.addPass(new OutputPass());

  const grade = new ShaderPass(GRADE_SHADER);
  composer.addPass(grade);

  if (quality === 'high') {
    const smaa = new SMAAPass(width, height);
    composer.addPass(smaa);
  }

  return { composer, gradePass: grade, bloomPass: bloom, gtaoPass: null };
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
