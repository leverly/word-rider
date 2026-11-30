// 大气效果：雨、雪、星空、车灯
//
// 做法要点
// - 雨用「面向相机的细长面片」而非线段：有宽度、能进 bloom、随速度倾斜
// - 雪用柔边 sprite：真实雪花不是方块
// - 星空用 shader 点：有大小差、有闪烁、有银河带
// - 车灯是真 SpotLight，能照亮路面与地面雾
import * as THREE from 'three';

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
        // 随车速向后倾斜（雨丝被风吹斜）
        p.z += (fall / uHeight) * uTilt * 5.0;
        // 水平微摆
        p.x += sin(uTime * 2.0 + iData.z) * 0.10;
        vec3 world = vec3(iOffset.x, 0.0, iOffset.z) + p;
        vec4 mv = modelViewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vAlpha = smoothstep(64.0, 5.0, d) * smoothstep(0.5, 2.0, d);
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
  const spot = new THREE.SpotLight(0xfff0d0, 0, 42, 0.52, 0.55, 1.4);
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
      spot.intensity = v * 34;
      near.intensity = v * 2.2;
      coneMat.uniforms.uOpacity.value = v;
      group.visible = v > 0.01;
    },
  };
}
