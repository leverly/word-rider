// 卡通风格验收截图：四套天气 + 骑行中 + 答题，全部先关掉开始页
// 用法：node scripts/shoot-cartoon.mjs <outDir> [port]
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

const OUT = process.argv[2] || 'screenshots/cartoon';
const PORT = Number(process.argv[3] || 8899);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DBG = 9361;
const PROFILE = '/tmp/wr-chrome-cartoon';
const W = 1600, H = 900;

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
  constructor(ws) { this.ws = ws; this.id = 0; this.waits = new Map(); this.logs = []; }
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
        return;
      }
      if (msg.method === 'Runtime.consoleAPICalled') {
        const p = msg.params;
        const text = (p.args || []).map(a => a.value ?? a.description ?? '').join(' ');
        c.logs.push(`[${p.type}] ${text}`);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        c.logs.push(`[EXC] ${d.exception?.description || d.text}`);
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry;
        c.logs.push(`[${e.level}] ${e.text}`);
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
      throw new Error((r.exceptionDetails.exception?.description || 'eval error').slice(0, 400));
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
    '--headless=new',
    `--remote-debugging-port=${DBG}`,
    `--user-data-dir=${PROFILE}`,
    `--window-size=${W},${H}`,
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--use-angle=metal',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    'about:blank',
  ], { stdio: 'ignore' });

  const page = await findPage();
  const cdp = await CDP.connect(page.webSocketDebuggerUrl);
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H, deviceScaleFactor: 1, mobile: false,
  });

  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });

  let ready = false;
  for (let i = 0; i < 90; i++) {
    await sleep(500);
    try {
      const st = await cdp.eval(
        `window.__world ? (window.__world.ready ? 'ready' : 'loading') : 'none'`,
      );
      if (st === 'ready') { ready = true; break; }
    } catch { /* not ready */ }
  }
  console.log('  world ready:', ready);
  if (!ready) {
    for (const l of [...new Set(cdp.logs)].slice(0, 20)) console.log(l);
    chrome.kill();
    process.exit(1);
  }

  // 关掉覆盖层，露出纯 3D 画面（HUD 单独控制）
  const hideOverlays = `(() => {
    for (const el of document.querySelectorAll('.layer.overlay, #screen-start, .screen')) {
      el.classList.add('hidden');
      el.style.display = 'none';
    }
    for (const el of document.querySelectorAll('.hud, #hud, .hud-layer')) {
      el.style.display = 'none';
    }
    return 1;
  })()`;
  const showHud = `(() => {
    for (const el of document.querySelectorAll('.hud, #hud, .hud-layer')) {
      el.style.display = '';
    }
    return 1;
  })()`;

  await sleep(1500);
  await cdp.eval(hideOverlays);
  await sleep(700);

  for (const w of ['day', 'night', 'rain', 'snow']) {
    try {
      await cdp.eval(`(async () => {
        await window.__world.setWeather('${w}');
        return 1;
      })()`);
      await sleep(2400);
      await cdp.eval(hideOverlays);
      await sleep(300);
      await cdp.shot(join(OUT, `01-场景-${w}.png`));
    } catch (e) {
      console.log('  ! weather', w, e.message);
    }
  }

  // 开局骑行（带 HUD）
  try {
    await cdp.eval(`(async () => { await window.__world.setWeather('day'); return 1; })()`);
    await sleep(1200);
    await cdp.eval(`(() => {
      for (const el of document.querySelectorAll('.layer.overlay, #screen-start')) {
        el.classList.add('hidden'); el.style.display = 'none';
      }
      const btn = document.querySelector('#btn-start');
      if (btn) btn.click();
      return 1;
    })()`);
    await cdp.eval(showHud);
    await sleep(6000);
    await cdp.shot(join(OUT, `02-骑行.png`));
    await sleep(3500);
    await cdp.shot(join(OUT, `03-骑行2.png`));
  } catch (e) {
    console.log('  ! play:', e.message);
  }

  console.log('─── 控制台 ───');
  for (const l of [...new Set(cdp.logs)].slice(0, 30)) console.log(l);

  await cdp.send('Browser.close').catch(() => {});
  chrome.kill();
  process.exit(0);
}

main().catch(e => { console.error('✘', e.message); process.exit(1); });
