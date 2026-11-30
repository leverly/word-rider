// 二分排查天空过亮：绕过后处理直接渲染 / 强制天空纯色
// 用法：node scripts/probe-sky2.mjs [port]
import { spawn } from 'node:child_process';
import { rm, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const PORT = Number(process.argv[2] || 8899);
const OUT = process.argv[3] || 'screenshots/probe';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9363;
const PROFILE = '/tmp/wr-chrome-probe2';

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
    console.log('  📸', path);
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

  // 隐藏所有 UI
  await cdp.eval(`(() => {
    for (const el of document.querySelectorAll('.layer.overlay, #screen-start, .screen, .hud, #hud, .hud-layer')) {
      el.style.display = 'none';
    }
    return 1;
  })()`);
  await sleep(600);

  // ① 正常（带后处理）
  await cdp.shot(join(OUT, 'a-正常.png'));

  // ② 绕过后处理：直接 renderer.render
  await cdp.eval(`(() => {
    const w = window.__world;
    w.__origRender = w.render.bind(w);
    w.render = () => w.renderer.render(w.scene, w.camera);
    return 1;
  })()`);
  await sleep(900);
  await cdp.shot(join(OUT, 'b-无后处理.png'));

  // ③ 无后处理 + 天空强制纯红（验证天空球是否真的在画）
  await cdp.eval(`(() => {
    const u = window.__world.sky.object.material.uniforms;
    u.uTop.value.setRGB(1, 0, 0);
    u.uMid.value.setRGB(1, 0, 0);
    u.uBottom.value.setRGB(1, 0, 0);
    u.uHorizon.value.setRGB(1, 0, 0);
    u.uSunGlow.value = 0;
    return 1;
  })()`);
  await sleep(900);
  await cdp.shot(join(OUT, 'c-无后处理-纯红天空.png'));

  // ④ 恢复后处理 + 纯红天空
  await cdp.eval(`(() => {
    const w = window.__world;
    w.render = w.__origRender;
    return 1;
  })()`);
  await sleep(900);
  await cdp.shot(join(OUT, 'd-有后处理-纯红天空.png'));

  const px = await cdp.eval(`(() => {
    const w = window.__world;
    return JSON.stringify({
      toneMapping: w.renderer.toneMapping,
      exposure: w.renderer.toneMappingExposure,
      outputCS: w.renderer.outputColorSpace,
      colorMgmt: THREE.ColorManagement ? THREE.ColorManagement.enabled : 'n/a',
      uTopLinear: w.sky.object.material.uniforms.uTop.value.toArray(),
    });
  })()`).catch(e => 'err ' + e.message);
  console.log(px);

  await cdp.send('Browser.close').catch(() => {});
  chrome.kill();
  process.exit(0);
}

main().catch(e => { console.error('✘', e.message); process.exit(1); });
