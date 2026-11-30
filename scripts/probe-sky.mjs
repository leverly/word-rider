// 调试：读天空 shader 的 uniform 与场景状态
// 用法：node scripts/probe-sky.mjs [port]
import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';

const PORT = Number(process.argv[2] || 8899);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9362;
const PROFILE = '/tmp/wr-chrome-probe';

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
}

async function main() {
  await rm(PROFILE, { recursive: true, force: true });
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
    const st = await cdp.eval(`JSON.stringify({hasWorld: !!window.__world, ready: window.__world ? window.__world.ready : null, boot: document.getElementById('boot-hint') ? document.getElementById('boot-hint').textContent : null, err: window.__err || null})`).catch(e => 'err:' + e.message);
    if (i % 6 === 0) console.log('  poll', st);
    if (st && st.includes('"ready":true')) break;
  }

  const out = await cdp.eval(`(() => {
    const w = window.__world;
    const sky = w.sky?.object;
    const mat = sky?.material;
    const u = mat?.uniforms || {};
    const g = (n) => u[n]?.value?.getHexString?.() ?? u[n]?.value;
    return JSON.stringify({
      skyExists: !!sky,
      matType: mat?.type,
      uniforms: Object.keys(u),
      top: g('uTop'), mid: g('uMid'), bottom: g('uBottom'),
      horizon: g('uHorizon'), bandHard: u.uBandHard?.value,
      renderOrder: sky?.renderOrder,
      depthTest: mat?.depthTest,
      camFar: w.camera.far,
      fogNear: w.scene.fog?.near, fogFar: w.scene.fog?.far,
      fogColor: w.scene.fog?.color?.getHexString(),
      exposure: w.renderer.toneMappingExposure,
      bg: w.scene.background ? 'set' : 'null',
      grade: {
        sat: w.gradePass.uniforms.uSaturation.value,
        con: w.gradePass.uniforms.uContrast.value,
        lift: w.gradePass.uniforms.uLift.value.toArray().map(v=>+v.toFixed(3)),
      },
      clouds: w.clouds ? w.clouds.object.children.length : -1,
    }, null, 2);
  })()`);
  console.log(out);

  await cdp.send('Browser.close').catch(() => {});
  chrome.kill();
  process.exit(0);
}

main().catch(e => { console.error('✘', e.message); process.exit(1); });
