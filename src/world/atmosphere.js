// 大气效果：雨、雪、星空、车灯
//
// 做法要点
// - 雨用「面向相机的细长面片」而非线段：有宽度、能进 bloom、随速度倾斜
// - 雪用柔边 sprite：真实雪花不是方块
// - 星空用 shader 点：有大小差、有闪烁、有银河带
// - 车灯是真 SpotLight，能照亮路面与地面雾
import * as THREE from 'three';
import { toonMaterial } from './toon.js';

/* ══════════════════════════════════════════════════════════
   雨：InstancedMesh 的细长面片（真正的 3D 雨丝）
   Points 只能画方形/贴图点，做不到「长条雨丝」，
   而且 gl_PointSize 有上限（通常 63px），远处就成了点。
   用 instanced 薄片才能得到正确的雨丝形态。
   ══════════════════════════════════════════════════════════ */
export function createRain(count = 1400) {
  const AREA = 44;
  const H = 24;

  // 单位雨丝：沿 Y 轴长 1、宽 0.012 的薄片
  const geo = new THREE.PlaneGeometry(0.016, 1, 1, 1);
  geo.translate(0, 0.5, 0);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uTilt: { value: 0 },
      uHeight: { value: H },
    },
    vertexShader: /* glsl */`
      attribute vec3 iOffset;   // 基础位置
      attribute vec3 iData;     // x: 速度, y: 长度, z: 相位
      uniform float uTime;
      uniform float uTilt;
      uniform float uHeight;
      varying vec2 vUv;
      varying float vAlpha;
      void main(){
        vUv = uv;
        vec3 p = position;
        // 沿 Y 拉长，并按速度下落
        float fall = mod(iOffset.y - uTime * iData.x, uHeight);
        p.y *= iData.y;
        p.y += fall;
        // 随车速向后倾斜（雨丝被风吹斜）。
        // ⚠️ 倾斜量必须按「雨丝自身长度」算，不能按 fall。
        // 按 fall 算时（fall 最大 24）整条雨丝会横移 5 米，
        // 在近处变成一根贯穿画面的长斜线 —— 这就是那两条竖线的来源。
        p.z += (iData.y * 0.5) * uTilt * 0.8;
        // 水平微摆
        p.x += sin(uTime * 2.0 + iData.z) * 0.10;
        vec3 world = vec3(iOffset.x, 0.0, iOffset.z) + p;
        vec4 mv = modelViewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        // 近处（d < 2）完全淡出：贴着镜头的雨丝会被拉成一根粗线，
        // 那是 3D 雨的经典瑕疵。
        vAlpha = smoothstep(64.0, 5.0, d) * smoothstep(2.0, 4.5, d);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vAlpha;
      void main(){
        // 竖向拉出渐变（头亮尾淡），横向收边
        float edge = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float tail = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        float a = edge * tail * vAlpha * uOpacity;
        if (a < 0.004) discard;
        gl_FragColor = vec4(0.82, 0.89, 0.96, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const offset = new Float32Array(count * 3);
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    offset[i * 3] = (Math.random() - 0.5) * AREA;
    offset[i * 3 + 1] = Math.random() * H;
    offset[i * 3 + 2] = (Math.random() - 0.5) * AREA - 8;
    data[i * 3] = 30 + Math.random() * 24;        // 下落速度
    data[i * 3 + 1] = 0.45 + Math.random() * 0.75; // 雨丝长度
    data[i * 3 + 2] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute('iOffset', new THREE.InstancedBufferAttribute(offset, 3));
  geo.setAttribute('iData', new THREE.InstancedBufferAttribute(data, 3));

  return {
    object: mesh,
    setOpacity(v) { mat.uniforms.uOpacity.value = v; },
    update(dt, speed, time, camera) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uTilt.value = THREE.MathUtils.clamp(speed / 22, 0, 1);
      mesh.position.set(camera.position.x, 0, camera.position.z - 8);
    },
  };
}

/* ══════════════════════════════════════════════════════════
   雪
   ══════════════════════════════════════════════════════════ */
export function createSnow(count = 1600) {
  const AREA = 56;
  const H = 26;

  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  const phase = new Float32Array(count);
  const size = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * AREA;
    pos[i * 3 + 1] = Math.random() * H;
    pos[i * 3 + 2] = (Math.random() - 0.5) * AREA - 10;
    speed[i] = 1.2 + Math.random() * 2.4;
    phase[i] = Math.random() * Math.PI * 2;
    size[i] = 0.10 + Math.random() * 0.22;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));

  // 柔边雪花（六角形太脆，用圆形 + 内核）
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.35, 'rgba(248,252,255,0.85)');
  rg.addColorStop(0.72, 'rgba(230,242,255,0.35)');
  rg.addColorStop(1, 'rgba(220,236,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: tex },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */`
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main(){
        vec3 p = position;
        p.y = mod(p.y - uTime * aSpeed, ${H.toFixed(1)});
        // 侧向飘摆（每片相位不同）
        p.x += sin(uTime * 0.9 + aPhase) * 0.55;
        p.z += cos(uTime * 0.7 + aPhase * 1.7) * 0.42;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vAlpha = smoothstep(62.0, 8.0, d) * smoothstep(0.4, 2.5, d);
        gl_PointSize = aSize * 340.0 * uPixelRatio / max(d, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex;
      uniform float uOpacity;
      varying float vAlpha;
      void main(){
        vec4 t = texture2D(uTex, gl_PointCoord);
        if (t.a < 0.02) discard;
        gl_FragColor = vec4(t.rgb, t.a * vAlpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return {
    object: points,
    setOpacity(v) { mat.uniforms.uOpacity.value = v; },
    update(dt, speed, time, camera) {
      mat.uniforms.uTime.value = time;
      points.position.set(camera.position.x, 0, camera.position.z - 10);
    },
  };
}

/* ══════════════════════════════════════════════════════════
   卡通天空
   HDRI 照片天空是「写实感」的最大来源：真实云层的细节
   和场景里平涂的色块完全不是一个语汇。

   3D 动画的天空不是「渐变」，是几条色带：
   天顶深、中空饱和、接近地平线时向暖白过渡。
   过渡要窄（几度的范围），才有「画出来的」感觉。
   ══════════════════════════════════════════════════════════ */
export function createToonSky() {
  // 半径要大：小于远裁剪面且不跟随相机时，边缘会露出球形轮廓
  const geo = new THREE.SphereGeometry(1200, 40, 24);
  const uniforms = {
    uTop: { value: new THREE.Color(0x2f7fd0) },
    uMid: { value: new THREE.Color(0x7fc4f0) },
    uBottom: { value: new THREE.Color(0xd4ecf8) },
    uHorizon: { value: new THREE.Color(0xf6f0e2) },
    uSunDir: { value: new THREE.Vector3(-0.5, 0.62, 0.6).normalize() },
    uSunColor: { value: new THREE.Color(0xfff4c0) },
    uSunSize: { value: 0.026 },
    uSunGlow: { value: 1.0 },
    uBandHard: { value: 0.55 },   // 色带硬度：越大越「画」
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uMid, uBottom, uHorizon, uSunDir, uSunColor;
      uniform float uSunSize, uSunGlow, uBandHard;
      varying vec3 vDir;

      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;

        // ── 色带阈值必须落在相机实际能看到的仰角范围内 ──
        // 相机 FOV 50° 且略向下看，画面顶端的仰角只有约 25°（h≈0.42）。
        // 之前 t3 设在 h=0.50，深蓝的天顶色永远进不了画面，
        // 整片天空只剩中空的淡青 —— 这是「天空发白」的真正原因之一。
        // 现在三档压到 0.02 / 0.10 / 0.26，都在可见范围内。
        float w = mix( 0.13, 0.022, uBandHard );

        float t1 = smoothstep( -0.015 - w, -0.015 + w, h );  // 地平线 → 低空
        float t2 = smoothstep(  0.060 - w,  0.060 + w, h );  // 低空 → 中空
        float t3 = smoothstep(  0.230 - w,  0.230 + w, h );  // 中空 → 天顶

        vec3 col = mix( uHorizon, uBottom, t1 );
        col = mix( col, uMid, t2 );
        col = mix( col, uTop, t3 );

        // 太阳：硬边圆盘 + 一圈柔和光晕
        float sd = dot( d, normalize( uSunDir ) );
        float disc = smoothstep( 1.0 - uSunSize, 1.0 - uSunSize * 0.72, sd );
        float halo = pow( max( sd, 0.0 ), 90.0 ) * 0.55 * uSunGlow;
        float halo2 = pow( max( sd, 0.0 ), 8.0 ) * 0.10 * uSunGlow;
        col += uSunColor * ( disc * 1.4 + halo + halo2 );

        gl_FragColor = vec4( col, 1.0 );
      }
    `,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  sky.renderOrder = -100;

  return {
    object: sky,
    applyTheme(w) {
      const t = SKY_PRESETS[w.id] || SKY_PRESETS.day;
      uniforms.uTop.value.setHex(t.top);
      uniforms.uMid.value.setHex(t.mid);
      uniforms.uBottom.value.setHex(t.bottom);
      uniforms.uHorizon.value.setHex(t.horizon);
      uniforms.uSunColor.value.setHex(t.sun);
      uniforms.uSunDir.value.set(...w.sunDir).normalize();
      uniforms.uSunSize.value = t.sunSize;
      uniforms.uSunGlow.value = t.sunGlow;
      uniforms.uBandHard.value = t.bandHard ?? 0.55;
    },
  };
}

const SKY_PRESETS = {
  // 动画天空的关键是「蓝色要占到画面的 3/4」。
  // 之前 mid/bottom 太亮，渐变在 h<0.35 就冲到近白，
  // 整片天空看起来像阴天。现在四档都保持明显的蓝色，
  // 只有最贴近地平线的一条才转成浅色。
  day: {
    top: 0x1d6ec4, mid: 0x4aa8e8, bottom: 0x8fd0f4, horizon: 0xd4ecf8,
    sun: 0xfff6c8, sunSize: 0.024, sunGlow: 1.0, bandHard: 0.60,
  },
  night: {
    top: 0x081226, mid: 0x152c54, bottom: 0x2a4878, horizon: 0x4e6a94,
    sun: 0xd8e8ff, sunSize: 0.030, sunGlow: 0.55, bandHard: 0.45,
  },
  rain: {
    // 阴天不是「灰白一片」：天顶是深的灰蓝，只有地平线转亮。
    // 灰到发白会让整个画面失去层次，看起来像没渲染完。
    top: 0x3a4a5e, mid: 0x5e7288, bottom: 0x8b9fb2, horizon: 0xbccad6,
    sun: 0xe0e8f0, sunSize: 0.018, sunGlow: 0.30, bandHard: 0.30,
  },
  snow: {
    top: 0x7a9cbc, mid: 0xa8c6de, bottom: 0xd2e6f4, horizon: 0xeef6fc,
    sun: 0xf8fcff, sunSize: 0.020, sunGlow: 0.70, bandHard: 0.40,
  },
};

/* ══════════════════════════════════════════════════════════
   卡通云
   3D 动画的云是「积云」：底部平、顶部一团团鼓起来，
   受光面亮白、背光面偏冷蓝。

   旧做法是压扁的球（scale.y=0.62）+ 一片更扁的阴影贴片，
   结果在夜里变成一排飞碟。现在改成：
   用真实球体堆出积云形状，交给阶梯光照去打光，
   底部单独一层冷色，形成「云底阴影」。
   ══════════════════════════════════════════════════════════ */
export function createToonClouds(count = 34) {
  const group = new THREE.Group();

  // 云体：用项目统一的 toon 材质（阶梯 + 暖光冷影）。
  // 冷影色要特别蓝：动画云的暗面是「蓝紫」而不是灰，
  // 这是它看起来「在天空里」而不是「贴上去的纸片」的关键。
  const bodyMat = toonMaterial(0xffffff, {
    fog: false,
    rim: 0,
    shadowTint: new THREE.Color(0.52, 0.62, 0.92),
  });
  bodyMat.emissive = new THREE.Color(0x93a8c8);
  bodyMat.emissiveIntensity = 0.06;
  // 云底：更冷的蓝，压在最下面
  const baseMat = toonMaterial(0xc8d8ec, {
    fog: false,
    rim: 0,
    shadowTint: new THREE.Color(0.40, 0.50, 0.82),
  });
  baseMat.emissive = new THREE.Color(0x7f94b4);
  baseMat.emissiveIntensity = 0.10;

  const clouds = [];

  // 一朵积云：底部一排在 y=0，顶部球体往上堆并缩小
  const makeCloud = () => {
    const g = new THREE.Group();
    const puffs = [];

    // 底部：3~5 个横向排开的扁球，形成平坦的云底
    const nb = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < nb; i++) {
      const r = 10 + Math.random() * 6;
      const t = nb === 1 ? 0.5 : i / (nb - 1);
      puffs.push({
        x: (t - 0.5) * nb * r * 1.05,
        y: r * 0.34,
        z: (Math.random() - 0.5) * r * 0.5,
        r,
        sy: 0.62,
      });
    }
    // 顶部：2~4 个更小的球，往上鼓
    const nt = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < nt; i++) {
      const r = 7 + Math.random() * 6;
      puffs.push({
        x: (Math.random() - 0.5) * nb * 8,
        y: 8 + Math.random() * 7,
        z: (Math.random() - 0.5) * 8,
        r,
        sy: 0.92,
      });
    }

    const body = new THREE.Group();
    for (const p of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 12, 9), bodyMat);
      m.position.set(p.x, p.y, p.z);
      m.scale.set(1, p.sy, 1);
      body.add(m);
    }
    g.add(body);

    // 云底：一条压在 y≈0 的冷色薄层
    const span = nb * 11;
    const base = new THREE.Mesh(new THREE.SphereGeometry(span * 0.5, 14, 7), baseMat);
    base.position.set(0, 1.2, 0);
    base.scale.set(1, 0.26, 0.62);
    g.add(base);

    return g;
  };

  for (let i = 0; i < count; i++) {
    const cg = makeCloud();
    // 云要「远」才像云：贴近相机的大团云会变成贴纸。
    // 但也不能太小太散，否则天空显得空。
    // 实测 0.45~0.95 的尺寸 + 1100~1800m 的距离最像动画天空。
    const s = 0.45 + Math.random() * 0.50;
    cg.scale.setScalar(s);
    cg.position.set(
      -1500 + Math.random() * 3000,
      200 + Math.random() * 200,
      -1150 - Math.random() * 650,
    );
    cg.rotation.y = Math.random() * Math.PI * 2;
    cg.userData = { speed: 0.5 + Math.random() * 1.0 };
    group.add(cg);
    clouds.push(cg);
  }

  return {
    object: group,
    setOpacity(v) { group.visible = v > 0.01; },
    applyTheme(w) {
      const night = w.id === 'night';
      const rain = w.id === 'rain';
      const snow = w.snow > 0;
      // 雨天云要「厚」不是「黑」：底色抬亮 + 靠 emissive 自发光
      // 补一点天光，否则云会变成天空上的深色斑块。
      bodyMat.color.setHex(night ? 0x3c4e6e : rain ? 0xc8d4e0 : 0xffffff);
      baseMat.color.setHex(night ? 0x28354e : rain ? 0xa8b8c8 : 0xd8e4f2);
      bodyMat.emissiveIntensity = night ? 0.05 : rain ? 0.16 : 0.10;
      baseMat.emissiveIntensity = night ? 0.06 : rain ? 0.12 : 0.14;
      // 雪天云最厚，不隐藏
      group.visible = true;
    },
    update(dt, speed, time) {
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 1650) c.position.x = -1650;
      }
    },
  };
}

/* ══════════════════════════════════════════════════════════
   趣味粒子层
   治愈系的关键不是「写实」，而是场景里始终有生命在动。
   白天：飘絮 / 花粉；夜里：萤火虫；两者都用同一套 sprite 系统。
   ══════════════════════════════════════════════════════════ */

function makeSoftSprite(inner, outer) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  rg.addColorStop(0, inner);
  rg.addColorStop(0.32, outer);
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 飘絮 / 花粉：白天空中缓慢飘浮的暖白小点 */
export function createPollen(count = 420) {
  const AREA = 46;
  const H = 14;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const speed = new Float32Array(count);
  const size = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * AREA;
    pos[i * 3 + 1] = Math.random() * H;
    pos[i * 3 + 2] = (Math.random() - 0.5) * AREA - 6;
    phase[i] = Math.random() * Math.PI * 2;
    speed[i] = 0.28 + Math.random() * 0.55;
    size[i] = 0.055 + Math.random() * 0.085;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));

  const tex = makeSoftSprite('rgba(255,252,225,0.95)', 'rgba(255,240,180,0.42)');

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: tex },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uDrift: { value: 0 },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */`
      attribute float aPhase, aSpeed, aSize;
      uniform float uTime, uDrift, uPixelRatio;
      varying float vA;
      void main(){
        vec3 p = position;
        // 缓慢上浮 + 三轴摆动（每颗相位不同，避免成群同步）
        p.y = mod(p.y + uTime * aSpeed * 0.42, ${H.toFixed(1)});
        p.x += sin(uTime * 0.55 + aPhase) * 1.6;
        p.z += cos(uTime * 0.44 + aPhase * 1.6) * 1.4;
        // 随车速整体后飘
        p.z += uDrift;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vA = smoothstep(52.0, 4.0, d) * smoothstep(0.4, 2.4, d);
        gl_PointSize = aSize * 620.0 * uPixelRatio / max(d, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex;
      uniform float uOpacity;
      varying float vA;
      void main(){
        vec4 t = texture2D(uTex, gl_PointCoord);
        if (t.a < 0.01) discard;
        gl_FragColor = vec4(t.rgb, t.a * vA * uOpacity);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;

  return {
    object: pts,
    setOpacity(v) { mat.uniforms.uOpacity.value = v; },
    update(dt, speed, time, camera) {
      mat.uniforms.uTime.value = time;
      // 车速把飘絮往后带（速度感 + 生命感同时成立）
      mat.uniforms.uDrift.value = (mat.uniforms.uDrift.value + speed * dt * 0.30) % 60;
      pts.position.set(camera.position.x, 0, camera.position.z - 6);
    },
  };
}

/** 萤火虫：夜间路两侧草丛里的暖黄小光点，会呼吸 */
export function createFireflies(count = 260) {
  const AREA = 40;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const size = new Float32Array(count);
  const bob = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // 只在路两侧的草带里（中间路面不放，避免挡视线）
    const side = Math.random() < 0.5 ? -1 : 1;
    pos[i * 3] = side * (8 + Math.random() * 16);
    pos[i * 3 + 1] = 0.35 + Math.random() * 2.2;
    pos[i * 3 + 2] = (Math.random() - 0.5) * AREA - 10;
    phase[i] = Math.random() * Math.PI * 2;
    size[i] = 0.10 + Math.random() * 0.13;
    bob[i] = 0.25 + Math.random() * 0.6;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aBob', new THREE.BufferAttribute(bob, 1));

  const tex = makeSoftSprite('rgba(255,255,215,1)', 'rgba(210,255,130,0.45)');

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: tex },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */`
      attribute float aPhase, aSize, aBob;
      uniform float uTime, uPixelRatio;
      varying float vA;
      void main(){
        vec3 p = position;
        // 缓慢游走 + 上下浮动
        p.x += sin(uTime * 0.42 + aPhase * 1.4) * 1.3;
        p.y += sin(uTime * aBob + aPhase) * 0.5;
        p.z += cos(uTime * 0.36 + aPhase) * 1.1;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        // 呼吸闪烁：每只节奏不同
        float blink = 0.30 + 0.70 * pow(0.5 + 0.5 * sin(uTime * 1.5 + aPhase * 3.0), 2.0);
        vA = blink * smoothstep(46.0, 5.0, d) * smoothstep(1.0, 3.0, d);
        gl_PointSize = aSize * 420.0 * uPixelRatio / max(d, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex;
      uniform float uOpacity;
      varying float vA;
      void main(){
        vec4 t = texture2D(uTex, gl_PointCoord);
        if (t.a < 0.01) discard;
        gl_FragColor = vec4(t.rgb, t.a * vA * uOpacity);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;

  return {
    object: pts,
    setOpacity(v) { mat.uniforms.uOpacity.value = v; },
    update(dt, speed, time, camera) {
      mat.uniforms.uTime.value = time;
      pts.position.set(camera.position.x, 0, camera.position.z - 8);
      // 萤火虫不随车速后飘（它们是「停在那儿」的生物）
    },
  };
}

/** 蝴蝶：白天在路侧草丛上方飞舞，有翅膀扇动 */
export function createButterflies(count = 14) {
  const group = new THREE.Group();
  const wings = [];

  // 翅膀形状：一片小椭圆
  const wingShape = new THREE.Shape();
  wingShape.ellipse(0, 0, 0.16, 0.11, 0, Math.PI * 2, false, 0);
  const wingGeo = new THREE.ShapeGeometry(wingShape, 8);

  const COLORS = [0xfff0a8, 0xffd0e0, 0xa8e8ff, 0xffc890];

  for (let i = 0; i < count; i++) {
    const b = new THREE.Group();
    const col = COLORS[i % COLORS.length];
    const mat = new THREE.MeshBasicMaterial({
      color: col, transparent: true, opacity: 0.92,
      side: THREE.DoubleSide, depthWrite: false,
    });

    const wl = new THREE.Mesh(wingGeo, mat);
    wl.position.x = -0.14;
    const wr = new THREE.Mesh(wingGeo, mat);
    wr.position.x = 0.14;
    wr.scale.x = -1;
    b.add(wl, wr);

    // 小身体
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.018, 0.10, 3, 6),
      new THREE.MeshBasicMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.85 }),
    );
    body.rotation.z = Math.PI / 2;
    b.add(body);

    const side = i % 2 === 0 ? -1 : 1;
    b.userData = {
      side,
      x0: side * (8 + Math.random() * 9),
      z0: (Math.random() - 0.5) * 60 - 6,
      y0: 0.9 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      speed: 0.7 + Math.random() * 0.8,
      flap: 8 + Math.random() * 6,
      wl, wr,
    };
    group.add(b);
    wings.push(b);
  }

  return {
    object: group,
    setOpacity(v) { group.visible = v > 0.01; },
    update(dt, speed, time, camera) {
      if (!group.visible) return;
      group.position.z = camera.position.z * 0 + 0;   // 蝴蝶绑定世界坐标，不跟相机
      for (const b of wings) {
        const u = b.userData;
        const t = time * u.speed + u.phase;
        // 8 字形飘飞
        b.position.set(
          u.x0 + Math.sin(t * 0.8) * 2.2,
          u.y0 + Math.sin(t * 1.6) * 0.42,
          u.z0 + Math.cos(t * 0.6) * 2.6,
        );
        b.rotation.y = Math.sin(t * 0.5) * 0.9;
        b.rotation.z = Math.sin(t * 1.3) * 0.15;
        // 扇翅
        const f = Math.sin(time * u.flap + u.phase);
        u.wl.rotation.z = f * 0.9;
        u.wr.rotation.z = -f * 0.9;
      }
    },
  };
}

/* ══════════════════════════════════════════════════════════
   星空
   ══════════════════════════════════════════════════════════ */
export function createStars(count = 2200) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const mag = new Float32Array(count);
  const phase = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // 上半球
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.96 + 0.04);
    const r = 900;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) + 40;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    // 星等：多数暗、少数亮（幂律分布才自然）
    mag[i] = 0.35 + Math.pow(Math.random(), 3.2) * 2.6;
    phase[i] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 1 },
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */`
      attribute float aMag;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vBright;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        // 闪烁
        float tw = 0.75 + 0.25 * sin(uTime * 1.6 + aPhase * 4.0);
        vBright = aMag * tw;
        gl_PointSize = (1.4 + aMag * 1.9) * uPixelRatio;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uOpacity;
      varying float vBright;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        // 核心亮 + 外圈柔光
        float core = smoothstep(0.5, 0.0, d * 2.2);
        vec3 col = mix(vec3(0.80, 0.86, 1.0), vec3(1.0, 0.96, 0.88), vBright * 0.3);
        gl_FragColor = vec4(col, core * vBright * 0.9 * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = -10;

  // 让星星跟着相机（天空球行为）
  points.userData.follow = true;
  return points;
}

/* ══════════════════════════════════════════════════════════
   车灯：真实 SpotLight + 体积光锥
   ══════════════════════════════════════════════════════════ */
export function createHeadlight() {
  const group = new THREE.Group();

  // 主光：照亮前方路面
  // 角度调大、衰减更柔：卡通场景里不要「聚光灯白斑」
  const spot = new THREE.SpotLight(0xfff3d8, 0, 46, 0.86, 0.95, 1.0);
  spot.position.set(0, 0.70, -0.45);
  spot.target.position.set(0, 0, -14);
  group.add(spot, spot.target);

  // 近处地面补光（让车头附近也亮）
  const near = new THREE.PointLight(0xffeec8, 0, 7, 2.0);
  near.position.set(0, 0.55, -1.0);
  group.add(near);

  // 体积光锥（加法混合的锥面，夜里能看见光柱）
  const coneGeo = new THREE.ConeGeometry(2.6, 11, 20, 1, true);
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: /* glsl */`
      varying float vZ;
      void main(){
        vZ = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uOpacity;
      varying float vZ;
      void main(){
        // 从灯口到远端淡出
        float a = smoothstep(0.0, 0.30, vZ) * (1.0 - smoothstep(0.55, 1.0, vZ));
        gl_FragColor = vec4(1.0, 0.94, 0.78, a * uOpacity * 0.028);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.rotation.x = Math.PI / 2 + 0.10;
  cone.position.set(0, 0.62, -7.2);
  group.add(cone);

  return {
    object: group,
    spot,
    attach(parent) {
      if (group.parent) group.parent.remove(group);
      parent.add(group);
      group.position.set(0, 0, 0);
    },
    setIntensity(v) {
      spot.intensity = v * 14;
      near.intensity = v * 1.1;
      coneMat.uniforms.uOpacity.value = v;
      group.visible = v > 0.01;
    },
  };
}
