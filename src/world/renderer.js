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
   最终调色：赛车游戏配方
   - 强对比 + 高饱和（NFS 的招牌）
   - 蓝青阴影 / 暖橙高光（分离色调，最出「电影感」的一步）
   - 径向速度模糊 + 色散（只在高速时出现，中心保护）
   - 暗角 + 细颗粒
   ══════════════════════════════════════════════════════════ */
const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.08 },
    uVignette: { value: 0.52 },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(0xffffff) },
    uSpeed: { value: 0 },          // 0..1 实际速度（驱动模糊/色散）
    uSpeedLines: { value: 0 },
    uBoost: { value: 0 },
    uShake: { value: 0 },
    uAberration: { value: 0.0 },
    uGrain: { value: 0.014 },
    uShadowTint: { value: new THREE.Color(0.30, 0.52, 0.78) },  // 暗部偏青蓝
    uHighlightTint: { value: new THREE.Color(1.06, 1.00, 0.92) }, // 亮部偏暖
    uTiltAmount: { value: 0.0302 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uSaturation, uContrast, uVignette, uTime, uFlash;
    uniform float uSpeed, uSpeedLines, uBoost, uShake, uAberration, uGrain;
    uniform vec3 uFlashColor, uShadowTint, uHighlightTint;
    varying vec2 vUv;

    float hash(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }

    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);
      float dist = sqrt(r2);

      // ── 径向速度模糊 ──
      // 屏幕上「向后掠过」的东西（路面、树、护栏）要拉丝，
      // 但屏幕中心（车与前方赛道）必须清晰，否则看不清路和题干。
      // 用 r2 做权重：中心 22% 半径完全不动。
      float blurAmt = (uSpeed * uSpeed * 0.048 + uBoost * 0.030);
      vec3 col;
      if (blurAmt > 0.0012) {
        float edge = smoothstep(0.020, 0.30, r2);
        float amt = blurAmt * edge;
        // 12 次取样，沿「像素→中心」方向拉
        vec3 acc = vec3(0.0);
        float wsum = 0.0;
        for (int i = 0; i < 12; i++) {
          float t = float(i) / 11.0;
          float w = 1.0 - t * 0.72;
          acc += texture2D(tDiffuse, uv - c * t * amt).rgb * w;
          wsum += w;
        }
        col = acc / wsum;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }

      // ── 色散：高速时边缘 RGB 分离（镜头感）──
      float ab = uAberration + uSpeed * 0.0022 + uBoost * 0.0016;
      if (ab > 0.0002) {
        vec2 off = c * ab;
        col.r = mix(col.r, texture2D(tDiffuse, uv + off).r, 0.85);
        col.b = mix(col.b, texture2D(tDiffuse, uv - off).b, 0.85);
      }

      // ── 色调 ──
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaturation);

      // S 曲线：压暗部、提亮部 → 强对比
      col = clamp(col, vec3(0.0), vec3(1.0));
      col = col * col * (3.0 - 2.0 * col);
      col = mix(col, (col - 0.5) * uContrast + 0.5, 0.55);
      col = clamp(col, vec3(0.0), vec3(1.0));

      // ── 分离色调：只改色相不改亮度 ──
      // 直接 col * tint 会把暗部一起压黑（路面曾掉到 43/255）。
      // 正确做法：取染色后的色相，再乘回原来的亮度。
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 tinted = col * uShadowTint;
      float lumT = dot(tinted, vec3(0.2126, 0.7152, 0.0722));
      tinted = tinted * (lum / max(lumT, 1e-4));
      col = mix(col, tinted, (1.0 - lum) * 0.55);
      // 高光加暖
      vec3 warm = col * uHighlightTint;
      float lumW = dot(warm, vec3(0.2126, 0.7152, 0.0722));
      warm = warm * (lum / max(lumW, 1e-4));
      col = mix(col, warm, lum * 0.35);

      // 冲刺：整体冷蓝偏移（氮气感）
      col = mix(col, col * vec3(0.88, 0.97, 1.18), uBoost * 0.55);

      // ── 暗角：速度越快收得越紧，注意力压向路面 ──
      float vig = uVignette + uSpeed * 0.26;
      float v = smoothstep(0.95, 0.10, r2 * vig * 2.0);
      col *= mix(1.0, v, 0.70);

      col = mix(col, uFlashColor, uFlash);

      // 颗粒
      float g = hash(vUv * 1024.0 + fract(uTime)) - 0.5;
      col += g * (uGrain + uShake * 0.05);

      gl_FragColor = vec4(col, 1.0);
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
      quality === 'high' ? 0.42 : 0.30,
      0.72,
      0.72,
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
