// 逐 uniform 二分：找出调色里哪一个把天空冲白
// 用法：node scripts/probe-grade.mjs [port]
import { spawn } from 'node:child_process';
import { rm, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const PORT = Number(process.argv[2] || 8899);
const OUT = process.argv[3] || 'screenshots/probe-grade';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9364;
const PROFILE = '/tmp/wr-chrome-pg';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${DBG}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page' && t.url === 'about:blank')
        || list.find(t => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page;
    } catch { /* not ready */ }
    await sleep(400);
  }
  throw new Error('CDP 未就绪');
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waits = new Map(); }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new CDP(ws);
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && c.waits.has(msg.id)) {
        const { res, rej } = c.waits.get(msg.id);
        c.waits.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      }
    };
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.waits.set(id, { res, rej }));
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error((r.exceptionDetails.exception?.description || 'eval error').slice(0, 600));
    }
    return r.result.value;
  }
  async shot(path) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    await writeFile(path, Buffer.from(r.data, 'base64'));
  }
}

async function main() {
  await rm(PROFILE, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${DBG}`,
    `--user-data-dir=${PROFILE}`, '--window-size=1600,900',
    '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist',
    'about:blank',
  ], { stdio: 'ignore' });

  const page = await findPage();
  const cdp = await CDP.connect(page.webSocketDebuggerUrl);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });

  for (let i = 0; i < 90; i++) {
    await sleep(500);
    const st = await cdp.eval(
      `JSON.stringify({r: !!(window.__world && window.__world.ready)})`,
    ).catch(() => '{}');
    if (st.includes('"r":true')) break;
  }

  await cdp.eval(`(() => {
    for (const el of document.querySelectorAll('.layer.overlay, #screen-start, .screen, .hud, #hud, .hud-layer')) {
      el.style.display = 'none';
    }
    return 1;
  })()`);
  await sleep(600);

  // 用 2x2 小图统计「天空区域」的平均色（取左上角一块纯天空）
  const sample = `(() => {
    const c = document.querySelector('canvas');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    const W = c.width, H = c.height;
    const px = new Uint8Array(4 * 40 * 40);
    // 读左上角 40x40（纯天空区域）
    g.readPixels(Math.floor(W*0.4), Math.floor(H*0.96), 40, 40, g.RGBA, g.UNSIGNED_BYTE, px);
    let r=0,gg=0,b=0;
    for (let i=0;i<40*40;i++){ r+=px[i*4]; gg+=px[i*4+1]; b+=px[i*4+2]; }
    const n = 40*40;
    return JSON.stringify({r: Math.round(r/n), g: Math.round(gg/n), b: Math.round(b/n)});
  })()`;

  const setU = (name, val) => `(() => {
    const u = window.__world.gradePass.uniforms['${name}'];
    ${val};
    return 1;
  })()`;

  const cases = [
    ['00-默认', null],
    ['E-只关bloom', `(() => { window.__world.bloomPass.enabled = false; return 1; })()`],
    ['F-关bloom+线性色调', `(() => {
      window.__world.renderer.toneMapping = 1;  // LinearToneMapping
      return 1;
    })()`],
    ['G-关bloom+无色调', `(() => {
      window.__world.renderer.toneMapping = 0;  // NoToneMapping
      return 1;
    })()`],
    ['H-恢复ACES+bloom', `(() => {
      window.__world.renderer.toneMapping = 4;
      window.__world.bloomPass.enabled = true;
      return 1;
    })()`],
    ['D-打印uniform', `(() => {
      const u = window.__world.sky.object.material.uniforms;
      return JSON.stringify({
        topHex: u.uTop.value.getHexString(),
        topLin: u.uTop.value.toArray().map(v=>+v.toFixed(4)),
        rendererCS: window.__world.renderer.outputColorSpace,
        toneMapping: window.__world.renderer.toneMapping,
      });
    })()`],
    ['A-关bloom', `(() => { window.__world.bloomPass.enabled = false; return 1; })()`],
    ['B-关bloom+全关调色', `(() => {
      const u = window.__world.gradePass.uniforms;
      u.uSaturation.value = 1; u.uContrast.value = 1;
      u.uLift.value.setRGB(0,0,0); u.uGain.value.setRGB(1,1,1);
      u.uTint.value.setRGB(1,1,1); u.uVignette.value = 0;
      return 1;
    })()`],
    ['C-跳过OutputPass', `(() => {
      const c = window.__world.composer;
      c.passes.forEach((p, i) => { p.__type = p.constructor.name; });
      return JSON.stringify(c.passes.map(p => p.constructor.name + ':' + (p.enabled !== false)));
    })()`],
    ['01-饱和=1', setU('uSaturation', 'u.value = 1.0')],
    ['02-对比=1', setU('uContrast', 'u.value = 1.0')],
    ['03-无lift', setU('uLift', 'u.value.setRGB(0,0,0)')],
    ['04-无gain', setU('uGain', 'u.value.setRGB(1,1,1)')],
    ['05-无tint', setU('uTint', 'u.value.setRGB(1,1,1)')],
    ['06-无vig', setU('uVignette', 'u.value = 0')],
    ['08-恢复bloom', `(() => { window.__world.bloomPass.enabled = true; return 1; })()`],
    ['07-全关', `(() => {
      const u = window.__world.gradePass.uniforms;
      u.uSaturation.value = 1; u.uContrast.value = 1;
      u.uLift.value.setRGB(0,0,0); u.uGain.value.setRGB(1,1,1);
      u.uTint.value.setRGB(1,1,1); u.uVignette.value = 0;
      return 1;
    })()`],
  ];

  for (const [name, script] of cases) {
    if (script) {
      await cdp.eval(script);
      await sleep(500);
    }
    await cdp.shot(join(OUT, name + '.png'));
    const s = await cdp.eval(sample);
    console.log(name.padEnd(14), s);
    if (script && script.includes('return JSON.stringify')) {
      console.log('   ->', await cdp.eval(script));
    }
  }

  await cdp.send('Browser.close').catch(() => {});
  chrome.kill();
  process.exit(0);
}

main().catch(e => { console.error('✘', e.message); process.exit(1); });
