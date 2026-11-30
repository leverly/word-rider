// 逐 pass 隔离：找出 composer 里哪一段把天空冲白
// 用法：node scripts/probe-passes.mjs [port]
import { spawn } from 'node:child_process';
import { rm, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const PORT = Number(process.argv[2] || 8899);
const OUT = process.argv[3] || 'screenshots/probe-passes';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9365;
const PROFILE = '/tmp/wr-chrome-pp';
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
  await sleep(800);

  const setPasses = (expr) => `(() => {
    const c = window.__world.composer;
    const names = c.passes.map(p => p.constructor.name);
    c.passes.forEach((p, i) => { p.enabled = (${expr})(names[i], i); });
    return JSON.stringify(c.passes.map((p,i) => names[i] + '=' + p.enabled));
  })()`;

  const cases = [
    ['00-全部开启', null],
    ['01-只RenderPass', setPasses(`(n)=> n === 'RenderPass'`)],
    ['02-Render+Output', setPasses(`(n)=> n === 'RenderPass' || n === 'OutputPass'`)],
    ['03-Render+Output+Grade', setPasses(`(n)=> n !== 'UnrealBloomPass' && n !== 'SMAAPass'`)],
    ['04-Render+Grade(无Output)', setPasses(`(n)=> n === 'RenderPass' || n === 'ShaderPass'`)],
    ['05-无SMAA', setPasses(`(n)=> n !== 'SMAAPass'`)],
  ];

  for (const [name, script] of cases) {
    if (script) {
      const r = await cdp.eval(script);
      if (name === '00-全部开启') console.log('  passes:', r);
      await sleep(600);
    } else {
      console.log('  passes:', await cdp.eval(`JSON.stringify(window.__world.composer.passes.map(p=>p.constructor.name))`));
    }
    await cdp.shot(join(OUT, name + '.png'));
    console.log('  拍完', name);
  }

  await cdp.send('Browser.close').catch(() => {});
  chrome.kill();
  process.exit(0);
}

main().catch(e => { console.error('✘', e.message); process.exit(1); });
