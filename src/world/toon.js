// 卡通渲染：暖光冷影阶梯 + 边缘光 + 反向外壳描边
//
// 为什么不是「把 PBR 换成 MeshToonMaterial」就完事
// 那样只会得到「平涂 + 变黑」，看起来像贴纸。
// 3D 动画（Pixar / Disney / Animal Crossing）的立体感来自三件事：
//
//   1. 暗部有颜色。阴影不是「同色变黑」，而是偏向蓝紫的冷色。
//      这一步决定了画面是「脏」还是「通透」。
//   2. 边缘光。物体轮廓上有一道比本体更亮的细光，
//      把物体从背景里「剥离」出来，这是体积感的主要来源。
//   3. 描边。轮廓线让形状可读，但必须真的画出来（见下方 bug 说明）。
//
// 阶梯只分 3 档。档位多了会退回写实，少了会变成两色剪纸。
import * as THREE from 'three';

/* ══════════════════════════════════════════════════════════
   阶梯渐变图
   ══════════════════════════════════════════════════════════ */
let _grad = null;

const GRAD_FLOOR = 0.52;   // 与下面 steps[0] 保持一致

export function toonGradient() {
  if (_grad) return _grad;
  // 三档：背光 / 侧光 / 正光。
  // 最暗档不能太低——它还要和环境光叠加，太低会糊成纯黑。
  const steps = [GRAD_FLOOR, 0.78, 1.0];
  const data = new Uint8Array(steps.map(v => Math.round(v * 255)));
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _grad = tex;
  return tex;
}

/* ══════════════════════════════════════════════════════════
   光照注入
   替换 three 的 lights_toon_pars_fragment，把「阶梯 × 光色」
   改成「阶梯 × 暖光冷影」。
   ══════════════════════════════════════════════════════════ */
const LIGHTS_TOON_PARS = /* glsl */`
varying vec3 vViewPosition;

struct ToonMaterial {
  vec3 diffuseColor;
};

uniform vec3 uShadowTint;
uniform float uShadowFloor;
uniform vec3 uRimColor;
uniform float uRim;
uniform float uRimPower;

void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  float band = getGradientIrradiance( geometryNormal, directLight.direction ).r;
  // 阶梯值 → 受光比例（0 = 背光档，1 = 正光档）
  float lit = clamp( ( band - uShadowFloor ) / max( 1.0 - uShadowFloor, 1e-3 ), 0.0, 1.0 );
  // 暖光冷影：暗部不是变黑，而是压暗并向蓝紫偏移
  vec3 shade = directLight.color * uShadowTint;
  vec3 lightCol = mix( shade, directLight.color, lit );
  reflectedLight.directDiffuse += lightCol * BRDF_Lambert( material.diffuseColor );
}

void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  // 环境光（半球光 / IBL）不加 tint：它本身就是冷色，
  // 再乘一次会让暗部直接塌成黑。
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}

#define RE_Direct         RE_Direct_Toon
#define RE_IndirectDiffuse  RE_IndirectDiffuse_Toon
`;

/* ══════════════════════════════════════════════════════════
   材质
   ══════════════════════════════════════════════════════════ */
const _matCache = new Map();

// 默认冷影色：比本体暗，但蓝分量高。数值来自反复对比截图，
// 太蓝会像「塑料玩具」，太灰又退回「脏」。
const DEFAULT_SHADOW_TINT = new THREE.Color(0.46, 0.54, 0.82);
const DEFAULT_RIM = new THREE.Color(1.0, 0.97, 0.88);

/**
 * 卡通材质。
 * @param {number|THREE.Color} color
 * @param {object} opts
 *   fog        是否受雾影响（远景需要）
 *   flat       是否用面法线（硬边几何感）
 *   map        可选贴图
 *   side       渲染面
 *   name       材质名（用于运行时按名字识别，例如灯罩）
 *   emissive   自发光色
 *   rim        边缘光强度（0 = 关；大面积平面必须关，否则远处整片发光）
 *   shadowTint 冷影色
 */
export function toonMaterial(color, opts = {}) {
  const key = [
    new THREE.Color(color).getHex(),
    opts.fog !== false ? 1 : 0,
    opts.flat ? 1 : 0,
    opts.map?.uuid || '',
    opts.side || 0,
    opts.name || '',
    opts.emissive ?? '',
    opts.rim ?? 0.13,
    opts.shadowTint ? new THREE.Color(opts.shadowTint).getHex() : '',
    opts.vertexColors ? 1 : 0,
  ].join('|');
  if (_matCache.has(key)) return _matCache.get(key);

  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
    fog: opts.fog !== false,
    map: opts.map || null,
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
  });
  m.flatShading = !!opts.flat;
  // 顶点色必须在材质创建时就设好：它是 program 的编译期宏（USE_COLOR），
  // 事后改 needsUpdate 不会重建 program，顶点色会静默失效。
  m.vertexColors = !!opts.vertexColors;
  if (opts.name) m.name = opts.name;

  const shadowTint = opts.shadowTint
    ? new THREE.Color(opts.shadowTint) : DEFAULT_SHADOW_TINT.clone();
  const rimStrength = opts.rim ?? 0.13;
  const rimColor = opts.rimColor ? new THREE.Color(opts.rimColor) : DEFAULT_RIM;

  m.userData.toon = { shadowTint, rim: rimStrength, rimColor };

  m.onBeforeCompile = (shader) => {
    shader.uniforms.uShadowTint = { value: shadowTint };
    shader.uniforms.uShadowFloor = { value: GRAD_FLOOR };
    shader.uniforms.uRim = { value: rimStrength };
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uRimPower = { value: 3.4 };

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_toon_pars_fragment>',
      LIGHTS_TOON_PARS,
    );

    // 边缘光：在最亮的一笔上加轮廓辉光。
    // 必须放在 opaque_fragment 之前，那之后才用 outgoingLight。
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */`
      if ( uRim > 0.001 ) {
        float fres = 1.0 - clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 );
        fres = pow( fres, uRimPower );
        outgoingLight += uRimColor * fres * uRim;
      }
      #include <opaque_fragment>`,
    );
  };
  // 同一份缓存 key 必须复用同一份 program，否则每次 compile 都会重建
  m.customProgramCacheKey = () => `toon_${key}`;

  _matCache.set(key, m);
  return m;
}

/** 运行时改边缘光（例如夜里给树加一点月光轮廓） */
export function setRim(mat, strength) {
  if (!mat?.userData?.toon) return;
  mat.userData.toon.rim = strength;
}

/* ══════════════════════════════════════════════════════════
   描边
   原理：复制一份几何，顶点沿法线外扩，只渲染背面。

   ⚠️ 曾经这里有个隐蔽 bug：
   MeshBasicMaterial 的顶点着色器只有在 USE_ENVMAP / USE_SKINNING
   时才会 include <beginnormal_vertex>。没有 envMap 时 objectNormal
   根本不存在，外扩量恒为 0 → 描边壳和本体完全重合，被本体挡住，
   等于从来没画出来。所以下面必须手动 include。
   ══════════════════════════════════════════════════════════ */
export const OUTLINE_COLOR = 0x2a2018;   // 深棕而非纯黑：纯黑在暖场景里显脏

/** 由本体色推一个「同色系的深色」描边，比统一黑更有动画感 */
export function outlineColorFor(color, k = 0.34) {
  const c = new THREE.Color(color);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  // 深色物体（树干、轮胎）不能继续压，否则描边看不见
  const f = lum < 0.22 ? 1.0 : k;
  return c.multiplyScalar(f).lerp(new THREE.Color(OUTLINE_COLOR), 0.45).getHex();
}

const _outlineCache = new Map();

export function outlineMaterial(width = 0.012, color = OUTLINE_COLOR, opacity = 1) {
  const key = `${width}|${color}|${opacity}`;
  if (_outlineCache.has(key)) return _outlineCache.get(key);

  const m = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
    transparent: opacity < 1,
    opacity,
    fog: true,
    // 写深度：描边壳要参与遮挡，否则远处树的描边会浮在近处物体前面
    depthWrite: true,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uOutline = { value: width };
    shader.vertexShader = 'uniform float uOutline;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      // objectNormal 需要自己算：这个材质没有 envMap，three 不会给
      `#include <beginnormal_vertex>
       #include <begin_vertex>
       transformed += normalize(objectNormal) * uOutline;`,
    );
  };
  m.customProgramCacheKey = () => `outline_${key}`;
  _outlineCache.set(key, m);
  return m;
}

/** 给单个 mesh 加描边（几何共享，只多一个 draw call） */
export function addOutline(mesh, width = 0.012, color = OUTLINE_COLOR, opacity = 1) {
  if (mesh.userData.__outlined) return mesh;
  if (mesh.userData.isOutline) return mesh;
  const o = new THREE.Mesh(mesh.geometry, outlineMaterial(width, color, opacity));
  o.renderOrder = (mesh.renderOrder || 0) - 1;
  o.castShadow = false;
  o.receiveShadow = false;
  o.userData.isOutline = true;
  mesh.add(o);
  mesh.userData.__outlined = true;
  return mesh;
}

/**
 * 给一个 glb 场景整体卡通化：
 * 把 MeshStandardMaterial 换成同色的 MeshToonMaterial。
 * 贴图保留（灯罩、轮胎这些需要），但去掉法线/粗糙度。
 */
export function toonifyObject(root, opts = {}) {
  const { keepMap = true, flatten = false, rim = 0.13, outline = 0 } = opts;
  const converted = new Map();
  const meshList = [];

  root.traverse((o) => {
    if (!o.isMesh) return;
    meshList.push(o);
    const src = Array.isArray(o.material) ? o.material : [o.material];
    const out = src.map((m) => {
      if (!m || m.isMeshToonMaterial) return m;
      if (!m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial) return m;
      const key = m.uuid;
      if (converted.has(key)) return converted.get(key);

      const color = m.color ? m.color.clone() : new THREE.Color(0xffffff);
      const mat = toonMaterial(color.getHex(), {
        fog: true,
        flat: flatten,
        map: keepMap ? (m.map || null) : null,
        side: m.side,
        name: m.name,
        rim,
      });
      // 深色件（轮胎、树干）在阶梯光照里会塌成纯黑，兜一点底
      const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
      if (lum < 0.055) mat.color.multiplyScalar(1.55);
      // 自发光要跟着搬：灯罩、车灯靠它
      if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.01) {
        mat.emissive.copy(m.emissive);
        mat.emissiveIntensity = m.emissiveIntensity ?? 1;
      }

      converted.set(key, mat);
      return mat;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });

  if (outline > 0) {
    for (const m of meshList) {
      const c = Array.isArray(m.material) ? m.material[0] : m.material;
      addOutline(m, outline, c?.color ? outlineColorFor(c.color.getHex()) : OUTLINE_COLOR);
    }
  }

  return root;
}

/** 释放缓存（切场景时调用） */
export function disposeToonCache() {
  for (const m of _matCache.values()) m.dispose();
  _matCache.clear();
  for (const m of _outlineCache.values()) m.dispose();
  _outlineCache.clear();
}
