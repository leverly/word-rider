// UI：透明 3D 开始页 / 车库抽屉 / 任务与成就 / 错题本 / 高对比度 HUD / 暂停设置 / 轮间 / 结算与战绩海报
import { CONFIG } from '../core/config.js';
import { PALETTES } from '../world/weather-themes.js';
import {
  GARAGE_VEHICLES, GARAGE_ROUTES, GARAGE_TRAILS, ACHIEVEMENTS,
} from '../core/profile.js';

const TYPE_LABEL = {
  word2meaning: '看词选义',
  audio2meaning: '听音选义',
  meaning2word: '看义选词',
  cloze: '例句填空',
  spell: '拼写补全',
};

const ICO = {
  coin: '<svg class="ui-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc233" stroke="#b87408" stroke-width="1.8"/><text x="12" y="16.5" text-anchor="middle" font-size="13" font-weight="900" fill="#7a4600">¥</text></svg>',
  flame: '<svg class="ui-ico" viewBox="0 0 24 24"><path d="M12.5 2.5c.8 3.6-2.5 5.4-2.5 8.5 0 1.4 1 2.5 2.3 2.5 1.8 0 2.7-1.6 2.5-3.4 2.5 1.7 4.2 4.3 4.2 7.1A7 7 0 0 1 5 17.2c0-4.4 3.4-7.6 5.5-10.7 1-1.5 1.7-2.8 2-4z" fill="#ff7433" stroke="#b83b0a" stroke-width="1.2"/></svg>',
  bike: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.5" cy="17" r="3.5"/><circle cx="17.5" cy="17" r="3.5"/><path d="M6.5 17L10 9h4.5l3 8M10 9l-2-3h3M14.5 9l1-3h2.5"/></svg>',
  scooter: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 18h7l1-11h2.5M6 15.5l2.5-2.5"/></svg>',
  target: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="#e65540" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.6" fill="#e65540"/></svg>',
  book: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="#1fa2c4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/></svg>',
  trophy: '<svg class="ui-ico" viewBox="0 0 24 24" fill="#f5a623" stroke="#9e6204" stroke-width="1.4"><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8.5 20h7" fill="none" stroke="#9e6204" stroke-width="1.8" stroke-linecap="round"/></svg>',
  bolt: '<svg class="ui-ico" viewBox="0 0 24 24" fill="#f5a623" stroke="#9e6204" stroke-width="1.2"><path d="M13 2L4.5 13.5H11L10 22l9.5-12H13z"/></svg>',
  sun: '<svg class="ui-ico" viewBox="0 0 24 24" fill="#f5a623" stroke="#c47d0a" stroke-width="1.6"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke-linecap="round"/></svg>',
  moon: '<svg class="ui-ico" viewBox="0 0 24 24" fill="#4f6fd8" stroke="#2c4499" stroke-width="1.4"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  rain: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="#2589e6" stroke-width="2" stroke-linecap="round"><path d="M7 15a4 4 0 0 1 0-8 5 5 0 0 1 9.7 1.3A3.5 3.5 0 0 1 17.5 15H7z" fill="#bfe3ff"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/></svg>',
  snow: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="#2ea7d6" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/></svg>',
  tour: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="#e066a0" stroke-width="2" stroke-linecap="round"><path d="M4 17a8 8 0 0 1 16 0" stroke="#ef5350"/><path d="M7 17a5 5 0 0 1 10 0" stroke="#f5a623"/><path d="M10 17a2 2 0 0 1 4 0" stroke="#1fa2c4"/></svg>',
  flag: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="#1f9d5c" stroke-width="2" stroke-linecap="round"><path d="M5 3v18M5 4h12l-2.5 4.5L17 13H5" fill="#d7f7e6"/></svg>',
  crown: '<svg class="ui-ico" viewBox="0 0 24 24" fill="#ffc233" stroke="#9e6204" stroke-width="1.5" stroke-linejoin="round"><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4z"/></svg>',
  spark: '<svg class="ui-ico" viewBox="0 0 24 24" fill="#ffc233" stroke="#9e6204" stroke-width="1.2"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/></svg>',
  spk: '<svg class="ui-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M4 9.5h3.2L12 5.2v13.6L7.2 14.5H4z"/><path d="M15.6 8.6a4.6 4.6 0 0 1 0 6.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  camera: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 8z"/><circle cx="12" cy="13.5" r="3.2"/></svg>',
};
const ico = k => ICO[k] || '';

const $ = sel => document.querySelector(sel);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};

export class UI {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.current = 'start';
    this._lastSum = null;
    this._lastRewards = null;
    this._buildStart();
    this._buildHud();
    this._buildPause();
    this._buildRoundEnd();
    this._buildResult();
    this._buildCountdown();
    this._buildDrawers();
  }

  /* ── 透明 3D 实时展示开始页 ── */
  _buildStart() {
    const s = $('#screen-start');
    s.innerHTML = `
      <div class="start-top">
        <div class="brand-cluster">
          <div class="brand-badge">
            <span class="logo-cn">词速骑行</span>
            <span class="logo-en">WORD RIDER</span>
          </div>
          <div class="rider-card" id="start-rider-card">
            <div class="rc-lv" id="rc-lv">Lv.1</div>
            <div class="rc-info">
              <div class="rc-title" id="rc-title">见习骑手</div>
              <div class="rc-xp"><i id="rc-xp-bar"></i></div>
            </div>
          </div>
          <div class="streak-pill" id="start-streak" title="连续打卡天数">
            ${ico('flame')}<b id="rc-streak">1</b><small>天连胜</small>
          </div>
        </div>

        <div class="top-actions">
          <div class="coin-pill" title="金币可在车库解锁座驾、涂装与尾迹">
            ${ico('coin')}<b id="rc-coins">120</b>
          </div>
          <button class="nav-pill" id="btn-open-garage">${ico('bike')}<span>车库</span></button>
          <button class="nav-pill" id="btn-open-missions">
            ${ico('target')}<span>任务</span><i class="dot" id="dot-missions"></i>
          </button>
          <button class="nav-pill" id="btn-open-mistakes">
            ${ico('book')}<span>错题本</span><em class="cnt" id="cnt-mistakes">0</em>
          </button>
        </div>
      </div>

      <div class="start-dock">
        <div class="dock-card">
          <div class="picker" id="picker-wrap" style="display:none">
            <div class="pick-group" id="pick-bank-group" style="display:none">
              <label class="lbl">词库</label>
              <div class="cards compact" data-group="bank"></div>
            </div>
          </div>

          <div class="dock-row">
            <label class="lbl">风景路线</label>
            <div class="route-chips" id="start-routes"></div>
          </div>

          <div class="dock-row">
            <label class="lbl">玩法模式</label>
            <div class="seg" data-group="mode">
              <button data-v="standard" class="on">${ico('trophy')} 三轮锦标赛</button>
              <button data-v="quick">${ico('bolt')} 极速单轮</button>
              <button data-v="mistakes" id="btn-mode-mistakes">${ico('target')} 错题特训</button>
            </div>
          </div>

          <div class="dock-row">
            <label class="lbl">骑行难度</label>
            <div class="seg" data-group="gear">
              <button data-v="0">慢慢骑</button>
              <button data-v="1">有点快</button>
              <button data-v="2" class="on">正好</button>
              <button data-v="3">很快</button>
              <button data-v="4">飞起来</button>
            </div>
          </div>

          <div class="stats" id="start-stats"></div>

          <div class="dock-cta">
            <button class="btn-primary" id="btn-start">
              <span>出发骑行！</span>
              <kbd>↵</kbd>
            </button>
          </div>

          <div class="keys">
            <span><kbd>←</kbd><kbd>→</kbd> 换道</span>
            <span><kbd>1</kbd>-<kbd>4</kbd> 直选</span>
            <span><kbd>↑</kbd><kbd>↓</kbd> 调档</span>
            <span><kbd>空格</kbd> 道具</span>
            <span><kbd>R</kbd> 重听</span>
            <span><kbd>Esc</kbd> 暂停</span>
          </div>
        </div>
      </div>
    `;

    this.startOpts = {
      gear: 2, includeNew: true, bank: null, mode: 'standard', rounds: CONFIG.roundsPerMatch,
    };

    s.querySelectorAll('.seg').forEach(seg => {
      seg.addEventListener('click', e => {
        const btn = e.target.closest('button');
        if (!btn || btn.disabled) return;
        seg.querySelectorAll('button').forEach(b => b.classList.remove('on'));
        btn.classList.add('on');
        const g = seg.dataset.group;
        const v = btn.dataset.v;
        if (g === 'gear') this.startOpts.gear = Number(v);
        if (g === 'mode') {
          this.startOpts.mode = v;
          this.startOpts.rounds = v === 'standard' ? CONFIG.roundsPerMatch : 1;
        }
        this.cb.onClick?.();
      });
    });

    $('#btn-start').addEventListener('click', () => this.cb.onStart?.({ ...this.startOpts }));
    $('#btn-open-garage').addEventListener('click', () => this.openGarage(true));
    $('#btn-open-missions').addEventListener('click', () => this.openMissions(true));
    $('#btn-open-mistakes').addEventListener('click', () => this.openMistakes(true));
  }

  /* ── 车库 / 任务 / 错题本 抽屉与弹窗 ── */
  _buildDrawers() {
    $('#drawer-garage').innerHTML = `
      <div class="drawer-backdrop" data-close="garage"></div>
      <aside class="drawer-panel">
        <div class="drawer-head">
          <div>
            <h3>骑手车库</h3>
            <p class="muted">实时 3D 预览 · 用骑行金币解锁装扮</p>
          </div>
          <div class="coin-pill sm">${ico('coin')}<b id="garage-coins">0</b></div>
          <button class="close-btn" data-close="garage">✕</button>
        </div>
        <div class="drawer-body" id="garage-body"></div>
      </aside>
    `;

    $('#modal-missions').innerHTML = `
      <div class="drawer-backdrop" data-close="missions"></div>
      <div class="modal-card">
        <div class="drawer-head">
          <div>
            <h3>每日任务 & 成就勋章</h3>
            <p class="muted">完成目标领取金币，冲击传奇骑手称号</p>
          </div>
          <button class="close-btn" data-close="missions">✕</button>
        </div>
        <div class="modal-body" id="missions-body"></div>
      </div>
    `;

    $('#modal-mistakes').innerHTML = `
      <div class="drawer-backdrop" data-close="mistakes"></div>
      <div class="modal-card">
        <div class="drawer-head">
          <div>
            <h3>我的错题本</h3>
            <p class="muted">点击喇叭重听标准发音，或一键开启错题特训</p>
          </div>
          <button class="close-btn" data-close="mistakes">✕</button>
        </div>
        <div class="modal-body" id="mistakes-body"></div>
      </div>
    `;

    document.querySelectorAll('[data-close="garage"]').forEach(b => b.addEventListener('click', () => this.openGarage(false)));
    document.querySelectorAll('[data-close="missions"]').forEach(b => b.addEventListener('click', () => this.openMissions(false)));
    document.querySelectorAll('[data-close="mistakes"]').forEach(b => b.addEventListener('click', () => this.openMistakes(false)));
  }

  openGarage(open) {
    const w = $('#drawer-garage');
    w.classList.toggle('open', !!open);
    document.body.classList.toggle('garage-open', !!open);
    this.cb.onGarageToggle?.(!!open);
    if (open) this.cb.onClick?.();
  }

  openMissions(open) {
    $('#modal-missions').classList.toggle('open', !!open);
    if (open) this.cb.onClick?.();
  }

  openMistakes(open) {
    $('#modal-mistakes').classList.toggle('open', !!open);
    if (open) this.cb.onClick?.();
  }

  closeAllModals() {
    this.openGarage(false);
    this.openMissions(false);
    this.openMistakes(false);
  }

  /** 刷新开始页、车库、任务、错题本的商业化数据 */
  syncProfile(profile, bankId) {
    const d = profile.data;
    const lv = profile.getLevelInfo();
    const mistakes = profile.getMistakes(bankId);

    $('#rc-lv').textContent = `Lv.${lv.lv}`;
    $('#rc-title').textContent = lv.title;
    $('#rc-xp-bar').style.width = `${Math.round(lv.pct * 100)}%`;
    $('#rc-streak').textContent = d.streak || 1;
    $('#rc-coins').textContent = d.coins;
    const gc = $('#garage-coins');
    if (gc) gc.textContent = d.coins;

    const unclaimed = profile.getUnclaimedMissionCount();
    const dot = $('#dot-missions');
    if (dot) dot.classList.toggle('show', unclaimed > 0);

    const cntM = $('#cnt-mistakes');
    if (cntM) cntM.textContent = mistakes.length;
    const mBtn = $('#btn-mode-mistakes');
    if (mBtn) {
      mBtn.disabled = mistakes.length === 0;
      mBtn.title = mistakes.length ? `特训 ${mistakes.length} 个错词` : '暂无错题，先去骑行吧';
    }

    // 开始页快捷路线按钮
    const rBox = $('#start-routes');
    if (rBox) {
      rBox.innerHTML = GARAGE_ROUTES.map(r => {
        const owned = profile.isOwned('routes', r.id);
        const on = d.equipped.route === r.id;
        return `<button class="route-chip${on ? ' on' : ''}${owned ? '' : ' locked'}" data-route="${r.id}" title="${r.desc}">
          ${ico(r.icon)}<span>${r.name}</span>${owned ? '' : `<small>${ico('coin')}${r.price}</small>`}
        </button>`;
      }).join('');
      rBox.querySelectorAll('.route-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const rid = btn.dataset.route;
          const r = GARAGE_ROUTES.find(x => x.id === rid);
          if (!r) return;
          if (!profile.isOwned('routes', rid)) {
            this.cb.onGarageSelect?.('routes', rid, r.price, 'route', rid);
          } else {
            this.cb.onRouteChange?.(rid);
          }
        });
      });
    }

    this._renderGarage(profile);
    this._renderMissions(profile);
    this._renderMistakes(mistakes);
  }

  _renderGarage(profile) {
    const body = $('#garage-body');
    if (!body) return;
    const d = profile.data;
    const curVehicle = d.equipped.vehicle || 'bike';
    const pals = PALETTES[curVehicle] || PALETTES.bike;

    body.innerHTML = `
      <div class="g-sec">
        <div class="g-title">座驾车型</div>
        <div class="g-grid two">
          ${GARAGE_VEHICLES.map(v => {
            const owned = profile.isOwned('vehicles', v.id);
            const eq = curVehicle === v.id;
            return `<button class="g-item${eq ? ' on' : ''}${owned ? '' : ' locked'}"
              data-cat="vehicles" data-id="${v.id}" data-price="${v.price}" data-eqk="vehicle" data-eqv="${v.id}">
              <b>${ico(v.id)} ${v.name}</b>
              <small>${v.desc}</small>
              <span class="g-tag">${eq ? '已装备' : owned ? '点击装备' : `${ico('coin')} ${v.price}`}</span>
            </button>`;
          }).join('')}
        </div>
      </div>

      <div class="g-sec">
        <div class="g-title">车身涂装</div>
        <div class="g-grid two">
          ${pals.map(p => {
            const pid = `${curVehicle}:${p.id}`;
            const owned = profile.isOwned('palettes', pid);
            const eq = d.equipped.palette === p.id;
            return `<button class="g-item${eq ? ' on' : ''}${owned ? '' : ' locked'}"
              data-cat="palettes" data-id="${pid}" data-price="${p.price || 0}" data-eqk="palette" data-eqv="${p.id}">
              <div class="g-swatch-row"><i class="swatch" style="background:${p.swatch}"></i><b>${p.name}</b></div>
              <span class="g-tag">${eq ? '已装备' : owned ? '点击装备' : `${ico('coin')} ${p.price}`}</span>
            </button>`;
          }).join('')}
        </div>
      </div>

      <div class="g-sec">
        <div class="g-title">骑行尾迹</div>
        <div class="g-grid three">
          ${GARAGE_TRAILS.map(t => {
            const owned = profile.isOwned('trails', t.id);
            const eq = d.equipped.trail === t.id;
            return `<button class="g-item${eq ? ' on' : ''}${owned ? '' : ' locked'}"
              data-cat="trails" data-id="${t.id}" data-price="${t.price}" data-eqk="trail" data-eqv="${t.id}">
              <div class="g-swatch-row"><i class="swatch" style="background:${t.swatch}"></i><b>${t.name}</b></div>
              <small>${t.desc}</small>
              <span class="g-tag">${eq ? '已装备' : owned ? '点击装备' : `${ico('coin')} ${t.price}`}</span>
            </button>`;
          }).join('')}
        </div>
      </div>

      <div class="g-sec">
        <div class="g-title">风景路线</div>
        <div class="g-grid two">
          ${GARAGE_ROUTES.map(r => {
            const owned = profile.isOwned('routes', r.id);
            const eq = d.equipped.route === r.id;
            return `<button class="g-item${eq ? ' on' : ''}${owned ? '' : ' locked'}"
              data-cat="routes" data-id="${r.id}" data-price="${r.price}" data-eqk="route" data-eqv="${r.id}">
              <b>${ico(r.icon)} ${r.name}</b>
              <small>${r.desc}</small>
              <span class="g-tag">${eq ? '已装备' : owned ? '点击装备' : `${ico('coin')} ${r.price}`}</span>
            </button>`;
          }).join('')}
        </div>
      </div>
    `;

    body.querySelectorAll('.g-item').forEach(btn => {
      btn.addEventListener('click', () => {
        this.cb.onGarageSelect?.(
          btn.dataset.cat,
          btn.dataset.id,
          Number(btn.dataset.price || 0),
          btn.dataset.eqk,
          btn.dataset.eqv,
        );
      });
    });
  }

  _renderMissions(profile) {
    const body = $('#missions-body');
    if (!body) return;
    const items = profile.data.daily?.items || [];
    const unlocked = new Set(profile.data.achievements || []);

    body.innerHTML = `
      <div class="m-sec">
        <div class="g-title">今日任务</div>
        <div class="m-list">
          ${items.map(m => {
            const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
            const done = m.progress >= m.target;
            return `<div class="m-card${done ? ' done' : ''}">
              <div class="m-info">
                <b>${m.label}</b>
                <div class="m-bar"><i style="width:${pct}%"></i></div>
                <small>${m.progress} / ${m.target}</small>
              </div>
              <button class="m-btn${done && !m.claimed ? ' ready' : ''}" data-claim="${m.id}" ${done && !m.claimed ? '' : 'disabled'}>
                ${m.claimed ? '已领取' : done ? `领取 ${ico('coin')}${m.reward}` : `${ico('coin')}${m.reward}`}
              </button>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="m-sec">
        <div class="g-title">骑手成就（${unlocked.size}/${ACHIEVEMENTS.length}）</div>
        <div class="ach-grid">
          ${ACHIEVEMENTS.map(a => {
            const ok = unlocked.has(a.id);
            return `<div class="ach-card${ok ? ' ok' : ''}">
              <span class="ach-ico">${ico(a.icon)}</span>
              <div>
                <b>${a.name}</b>
                <small>${a.desc}</small>
              </div>
              <em class="ach-rew">${ok ? '已达成' : `${ico('coin')}${a.reward}`}</em>
            </div>`;
          }).join('')}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-claim]').forEach(btn => {
      btn.addEventListener('click', () => this.cb.onClaimMission?.(btn.dataset.claim));
    });
  }

  _renderMistakes(mistakes) {
    const body = $('#mistakes-body');
    if (!body) return;
    if (!mistakes.length) {
      body.innerHTML = `<div class="empty-box"><b>错题本空空如也</b><p class="muted">目前没有待攻克的错词，保持连击记录！</p></div>`;
      return;
    }
    body.innerHTML = `
      <div class="mb-top">
        <span>共 <b>${mistakes.length}</b> 个易错词</span>
        <button class="btn-primary sm" id="btn-sprint-mistakes">${ico('bolt')} 立即开启错题特训</button>
      </div>
      <div class="mb-list">
        ${mistakes.map(m => `
          <div class="rev-card">
            <div class="rev-top">
              <span class="rev-q">${escapeHtml(m.stem)}</span>
              ${m.phonetic ? `<span class="rev-ph">${escapeHtml(m.phonetic)}</span>` : ''}
              <span class="mb-cnt">错 ${m.count} 次</span>
              <button class="mini-spk" data-speak="${escapeHtml(m.speakAfter || m.stem)}" title="听发音">${ico('spk')}</button>
              <button class="mini-ok" data-del="${escapeHtml(m.id)}" title="标记已掌握">✓ 已会</button>
            </div>
            <div class="rev-ans"><span class="rev-correct">✓ ${escapeHtml(m.answerText)}</span></div>
            ${m.explain ? `<div class="rev-exp">${escapeHtml(m.explain)}</div>` : ''}
          </div>
        `).join('')}
      </div>
    `;
    $('#btn-sprint-mistakes')?.addEventListener('click', () => {
      this.openMistakes(false);
      this.cb.onStartMistakes?.();
    });
    body.querySelectorAll('[data-speak]').forEach(b => {
      b.addEventListener('click', () => this.cb.onSpeakWord?.(b.dataset.speak));
    });
    body.querySelectorAll('[data-del]').forEach(b => {
      b.addEventListener('click', () => this.cb.onRemoveMistake?.(b.dataset.del));
    });
  }

  toast(text, icon = '★') {
    const layer = $('#toast-layer');
    if (!layer) return;
    const badge = ICO[icon] || `<span>${escapeHtml(icon)}</span>`;
    const t = el('div', 'toast', `${badge}<b>${escapeHtml(text)}</b>`);
    layer.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2400);
    setTimeout(() => t.remove(), 2800);
  }

  /** 设置可选词库（只有 2 个以上才显示） */
  setBankOptions(banks, currentId) {
    const wrap = document.getElementById('picker-wrap');
    const group = document.getElementById('pick-bank-group');
    const box = document.querySelector('.cards[data-group="bank"]');
    if (!group || !box) return;
    if (!banks || banks.length < 2) {
      group.style.display = 'none';
      if (wrap) wrap.style.display = 'none';
      this.startOpts.bank = currentId;
      return;
    }
    if (wrap) wrap.style.display = '';
    group.style.display = '';
    box.innerHTML = banks.map(b => `
      <button class="card${b.id === currentId ? ' on' : ''}" data-v="${b.id}">
        <b>${b.name || b.id}</b>
        ${b.count ? `<small>${b.count} 词</small>` : ''}
      </button>
    `).join('');
    this.startOpts.bank = currentId;
    box.addEventListener('click', e => {
      const btn = e.target.closest('.card');
      if (!btn) return;
      box.querySelectorAll('.card').forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      this.startOpts.bank = btn.dataset.v;
      this.cb.onBankChange?.(btn.dataset.v);
    });
  }

  setStartStats(stats, best) {
    const box = $('#start-stats');
    if (!box) return;
    box.innerHTML = `
      <div class="stat"><b>${stats.due}</b><span>今天要练</span></div>
      <div class="stat"><b>${stats.unseen}</b><span>还没见过</span></div>
      <div class="stat"><b>${stats.mastered}</b><span>已经学会</span></div>
      <div class="stat gold"><b>${best || 0}</b><span>最高纪录</span></div>
    `;
  }

  /* ── HUD ── */
  _buildHud() {
    const h = $('#hud');
    h.innerHTML = `
      <div class="hud-top">
        <div class="hud-left">
          <div class="pill score"><span class="ico">★</span><b id="hud-score">0</b><small>分</small></div>
          <div class="pill combo" id="hud-combo">
            <span class="ico flame">${ico('flame')}</span><span>连击</span><b id="hud-combo-val">0</b>
            <em class="fever-tag" id="hud-fever-tag">狂热</em>
          </div>
          <div class="pill rounds" id="hud-rounds"></div>
          <div class="effects" id="hud-effects"></div>
        </div>

        <div class="ask" id="hud-ask">
          <div class="ask-top">
            <span class="ask-type" id="hud-q-type">准备</span>
            <span class="ask-hint" id="hud-q-hint"></span>
            <span class="ask-retry" id="hud-q-retry">🔁 重做</span>
            <span class="ask-star" id="hud-star">★ 答对得道具</span>
          </div>
          <div class="ask-row">
            <button class="spk" id="btn-replay" title="重听 (R)">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9.5h3.2L12 5.2v13.6L7.2 14.5H4z" fill="currentColor"/>
                <path d="M15.6 8.6a4.6 4.6 0 0 1 0 6.8M18.2 6a8 8 0 0 1 0 12"
                      fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
              </svg>
            </button>
            <div class="ask-text">
              <b id="hud-q-main">准备出发…</b>
              <small id="hud-q-sub"></small>
            </div>
          </div>
          <div class="ask-bar"><i id="hud-read-bar"></i></div>
        </div>

        <div class="hud-right">
          <div class="timer">
            <svg viewBox="0 0 144 144">
              <circle class="tr" cx="72" cy="72" r="57"/>
              <circle class="pr" id="hud-timer-ring" cx="72" cy="72" r="57"/>
            </svg>
            <b id="hud-time">03:00</b>
          </div>
          <div class="pill gear"><small>档位</small>
            <div class="bars" id="hud-gear-bars"></div>
            <b id="hud-gear">3</b>
          </div>
          <button class="icon-btn" id="btn-pause" title="暂停 (Esc)">❚❚</button>
        </div>
      </div>

      <div class="hud-slots" id="hud-slots"></div>

      <div class="hud-bottom">
        <div class="feedback" id="hud-feedback"></div>
        <div class="opts" id="hud-opts"></div>
      </div>
      <div class="rider-line" id="hud-rider"></div>
    `;
    $('#btn-pause').addEventListener('click', () => this.cb.onTogglePause?.());
    $('#btn-replay').addEventListener('click', () => this.cb.onReplay?.());

    const bars = $('#hud-gear-bars');
    for (let i = 0; i < 5; i++) bars.appendChild(el('i'));

    const opts = $('#hud-opts');
    for (let i = 0; i < 4; i++) {
      const o = el('div', 'opt');
      o.dataset.i = i;
      o.innerHTML = `<span class="n">${i + 1}</span><span class="t"></span><span class="star-mini">★</span>`;
      o.addEventListener('click', () => this.cb.onPickLane?.(i));
      opts.appendChild(o);
    }
  }

  /* ── 暂停与实时音画设置 ── */
  _buildPause() {
    const s = $('#screen-pause');
    s.innerHTML = `
      <div class="dialog">
        <h2>已暂停</h2>
        <p class="muted">倒计时与车辆都已停下</p>
        <button class="btn-primary" id="btn-resume">继续骑行 <kbd>Esc</kbd></button>
        <div class="dialog-row">
          <button class="btn-ghost" id="btn-restart">重新开始</button>
          <button class="btn-ghost" id="btn-quit">回到首页</button>
        </div>
        <div class="dialog-opts">
          <label class="slider-row"><span>音乐音量</span><input type="range" id="rng-bgm" min="0" max="100" value="55"></label>
          <label class="slider-row"><span>音效音量</span><input type="range" id="rng-sfx" min="0" max="100" value="85"></label>
          <label class="slider-row"><span>语音音量</span><input type="range" id="rng-voice" min="0" max="100" value="100"></label>
          <label><input type="checkbox" id="chk-sound" checked> 开启全部声音</label>
          <label><input type="checkbox" id="chk-quality" checked> 高清抗锯齿画质（实时生效）</label>
        </div>
      </div>
    `;
    $('#btn-resume').addEventListener('click', () => this.cb.onResume?.());
    $('#btn-restart').addEventListener('click', () => this.cb.onRestart?.());
    $('#btn-quit').addEventListener('click', () => this.cb.onQuit?.());
    $('#chk-sound').addEventListener('change', e => this.cb.onToggleSound?.(e.target.checked));
    $('#chk-quality').addEventListener('change', e => this.cb.onSetQuality?.(e.target.checked));
    $('#rng-bgm').addEventListener('input', e => this.cb.onAudioChange?.('bgm', Number(e.target.value) / 100));
    $('#rng-sfx').addEventListener('input', e => this.cb.onAudioChange?.('sfx', Number(e.target.value) / 100));
    $('#rng-voice').addEventListener('input', e => this.cb.onAudioChange?.('voice', Number(e.target.value) / 100));
  }

  syncSettings(audioCfg, quality) {
    if ($('#rng-bgm')) $('#rng-bgm').value = Math.round((audioCfg.bgm ?? 0.55) * 100);
    if ($('#rng-sfx')) $('#rng-sfx').value = Math.round((audioCfg.sfx ?? 0.85) * 100);
    if ($('#rng-voice')) $('#rng-voice').value = Math.round((audioCfg.voice ?? 1.0) * 100);
    if ($('#chk-sound')) $('#chk-sound').checked = !audioCfg.muted;
    if ($('#chk-quality')) $('#chk-quality').checked = quality === 'high';
  }

  /* ── 结算 ── */
  _buildResult() {
    const s = $('#screen-result');
    s.innerHTML = `
      <div class="result-wrap">
        <div class="result-head">
          <div class="grade" id="res-grade">A</div>
          <div class="score-block">
            <div class="res-title" id="res-title">最终成绩</div>
            <div class="big-score" id="res-score">0</div>
            <div class="muted">分 · 评级 <b id="res-grade-text">A</b></div>
          </div>
        </div>

        <div class="res-rewards" id="res-rewards"></div>
        <div class="res-rounds" id="res-rounds"></div>
        <div class="result-stats" id="res-stats"></div>
        <div class="review" id="res-review"></div>

        <div class="result-actions">
          <button class="btn-primary" id="btn-again">再来一局 <kbd>↵</kbd></button>
          <button class="btn-ghost" id="btn-poster">${ico('camera')} 保存战绩海报</button>
          <button class="btn-ghost" id="btn-home">返回首页</button>
        </div>
      </div>
    `;
    $('#btn-again').addEventListener('click', () => this.cb.onRestart?.());
    $('#btn-home').addEventListener('click', () => this.cb.onQuit?.());
    $('#btn-poster').addEventListener('click', () => this._downloadPoster());
  }

  /* ── 轮间过渡 ── */
  _buildRoundEnd() {
    const s = $('#screen-round');
    s.innerHTML = `
      <div class="round-wrap">
        <div class="round-head">
          <span class="round-tag" id="re-tag">第 1 轮结束</span>
          <div class="round-score"><b id="re-score">0</b><small>分</small></div>
          <div class="round-grade" id="re-grade">C</div>
        </div>
        <div class="round-stats" id="re-stats"></div>
        <div class="round-compare" id="re-compare"></div>
        <div class="round-actions" id="re-actions"></div>
      </div>
    `;
  }

  showRoundEnd(payload, onNext) {
    const { roundIndex, isLast } = payload;

    $('#re-tag').textContent = `第 ${roundIndex + 1} 轮结束`;
    $('#re-score').textContent = payload.score;
    $('#re-grade').textContent = payload.grade;
    $('#re-grade').dataset.grade = payload.grade;

    const acc = Math.round(payload.accuracy * 100);
    $('#re-stats').innerHTML = `
      <div class="stat"><b>${acc}%</b><span>正确率</span></div>
      <div class="stat"><b>${payload.correct}/${payload.answered}</b><span>答对/作答</span></div>
      <div class="stat"><b>${payload.maxCombo}</b><span>最高连击</span></div>
      <div class="stat gold"><b>+${payload.coinsEarned || 0}</b><span>本轮金币</span></div>
    `;

    const cmp = this._roundBars || [];
    cmp.push({ round: roundIndex + 1, score: payload.score });
    this._roundBars = cmp;
    const max = Math.max(...cmp.map(c => c.score), 1);
    $('#re-compare').innerHTML = `
      <div class="cmp-title">已完成的轮次</div>
      <div class="cmp-rows">
        ${cmp.map(c => `
          <div class="cmp-row${c.score === max ? ' best' : ''}">
            <span class="cmp-lbl">第 ${c.round} 轮</span>
            <i class="cmp-bar"><u style="width:${Math.max(4, (c.score / max) * 100)}%"></u></i>
            <b>${c.score}</b>
          </div>
        `).join('')}
      </div>
    `;

    const act = $('#re-actions');
    if (isLast) {
      act.innerHTML = `<button class="btn-primary" id="btn-round-final">查看最终成绩 <kbd>↵</kbd></button>`;
      $('#btn-round-final').onclick = () => onNext('finish');
    } else {
      act.innerHTML = `<button class="btn-primary" id="btn-round-next">进入第 ${roundIndex + 2} 轮 <kbd>↵</kbd></button>`;
      $('#btn-round-next').onclick = () => onNext('next');
    }

    this.show('round');
  }

  resetRoundBars() { this._roundBars = []; }

  /* ── 倒计时 ── */
  _buildCountdown() {
    const c = $('#countdown');
    c.innerHTML = `
      <div class="count-wrap">
        <div class="count-num" id="count-num">3</div>
        <div class="count-hint">← → 换道 · 1-4 直选 · 过门即作答</div>
      </div>
    `;
  }

  /* ── 屏幕切换 ── */
  show(name) {
    for (const k of ['start', 'hud', 'pause', 'result', 'round', 'countdown']) {
      const e = $(`#screen-${k}`) || $(`#${k}`);
      if (e) e.classList.toggle('active', k === name);
    }
    if (name !== 'start') this.closeAllModals();
    this.current = name;
    document.body.dataset.screen = name;
  }

  /* ── HUD 更新 ── */
  updateHud(hud, gateQ) {
    const scoreEl = $('#hud-score');
    if (scoreEl.textContent !== String(hud.score)) {
      scoreEl.textContent = hud.score;
      scoreEl.classList.remove('bump');
      void scoreEl.offsetWidth;
      scoreEl.classList.add('bump');
    }

    const rBox = $('#hud-rounds');
    if (rBox && hud.round) {
      const sig = `${hud.round}/${hud.totalRounds}`;
      if (rBox.dataset.sig !== sig) {
        rBox.dataset.sig = sig;
        rBox.innerHTML = `<span>第 <b>${hud.round}</b>/${hud.totalRounds} 轮</span>`;
      }
    }

    const comboBox = $('#hud-combo');
    $('#hud-combo-val').textContent = hud.combo;
    comboBox.classList.toggle('active', hud.combo >= 2);
    comboBox.classList.toggle('hot', hud.combo >= 5);
    comboBox.classList.toggle('fever', hud.combo >= 10);
    const ft = $('#hud-fever-tag');
    if (ft) ft.textContent = hud.combo >= 10 ? '狂热 +2' : '升温 +1';

    $('#hud-time').textContent = hud.timeText;
    const ring = $('#hud-timer-ring');
    const C = 2 * Math.PI * 57;
    ring.style.strokeDasharray = `${C}`;
    ring.style.strokeDashoffset = `${C * (1 - hud.remaining / CONFIG.durationSec)}`;
    ring.classList.toggle('rush', hud.remaining <= 10);

    const bars = $('#hud-gear-bars').children;
    for (let i = 0; i < bars.length; i++) bars[i].classList.toggle('on', i <= hud.gear);
    $('#hud-gear').textContent = hud.gear + 1;

    const fx = [];
    for (const [k, v] of Object.entries(hud.active)) {
      if (v > 0) {
        const p = CONFIG.powerups[k];
        fx.push(`<div class="fx" style="--c:${p.color}">
          <span class="fi">${p.icon}</span><span>${p.label}</span><b>${Math.ceil(v)}s</b>
        </div>`);
      }
    }
    if (hud.shield) fx.push(`<div class="fx" style="--c:#1e7be0"><span class="fi">🛡</span><span>护盾</span></div>`);
    $('#hud-effects').innerHTML = fx.join('');

    const slots = $('#hud-slots');
    if (slots.dataset.sig !== hud.slots.join(',')) {
      slots.dataset.sig = hud.slots.join(',');
      slots.innerHTML = (hud.slots.length ? '<span class="slots-lbl">道具 [空格]</span>' : '') + hud.slots.map((k, i) => {
        const p = CONFIG.powerups[k];
        return `<button class="slot" data-k="${k}" data-i="${i}" title="${p.label}" style="--c:${p.color}">
          <span>${p.icon}</span>
        </button>`;
      }).join('');
      slots.querySelectorAll('.slot').forEach(b => {
        b.addEventListener('click', () => this.cb.onUsePowerup?.(Number(b.dataset.i)));
      });
    }

    if (gateQ) {
      const ask = $('#hud-ask');
      const main = $('#hud-q-main');
      const sub = $('#hud-q-sub');
      const q = gateQ.question;
      const mainText = q.stem.audioOnly ? '听读音，选出它的含义' : q.stem.text;
      const sig = `${q.id}|${q.type}|${q.answer}|${mainText}`;
      if (main.dataset.sig !== sig) {
        main.dataset.sig = sig;
        if (q.stem.blank) main.innerHTML = spellStemHtml(q.stem);
        else main.textContent = mainText;
        const len = mainText.length;
        main.classList.toggle('long', len > 40);
        main.classList.toggle('mid', len > 20 && len <= 40);
      }

      const parts = [];
      if (q.stem.phonetic && !q.stem.audioOnly) parts.push(q.stem.phonetic);
      if (q.stem.pos) parts.push(q.stem.pos);
      if (q.stem.sub) parts.push(q.stem.sub);
      sub.textContent = parts.join('  ');
      sub.classList.toggle('hide', parts.length === 0);

      $('#hud-q-type').textContent = TYPE_LABEL[q.type] || '选一题';

      const dist = Math.max(0, -gateQ.z);
      const window0 = gateQ.activeDist || gateQ.gap || CONFIG.gateGapVocab;
      const left = Math.min(1, dist / window0);
      const bar = $('#hud-read-bar');
      bar.style.transform = `scaleX(${1 - left})`;
      const secs = dist / Math.max(1, hud.speed || CONFIG.gears[hud.gear]);
      $('#hud-q-hint').textContent = secs >= 0.4
        ? `${secs.toFixed(1)}s 后过门`
        : '锁定车道';
      ask.classList.toggle('urgent', left < 0.3);
      ask.classList.toggle('locked', !!hud.locked);

      ask.classList.toggle('audio-only', !!q.stem.audioOnly);
      ask.classList.toggle('starred', !!gateQ.star);
      $('#hud-q-retry').classList.toggle('on', !!gateQ.retry);

      const opts = $('#hud-opts').children;
      const letters = q.type === 'spell';
      for (let i = 0; i < 4; i++) {
        const o = opts[i];
        const t = o.querySelector('.t');
        if (t.textContent !== q.options[i]) t.textContent = q.options[i];
        o.classList.toggle('letters', letters);
        o.classList.toggle('selected', i === hud.lane);
        o.classList.toggle('star', !!gateQ.star && i === q.answer);
        o.classList.toggle('locked', !!hud.locked);
      }
      $('#hud-opts').classList.toggle('locked', !!hud.locked);
      document.documentElement.style.setProperty('--lane', hud.lane);
    }
  }

  /** 答后反馈：位于 .hud-bottom 内部，不占屏幕中心 */
  showAnswer({ correct, gained, combo, explain, answerText, shielded, answerIndex, chosen }) {
    const opts = $('#hud-opts');
    const bar = $('.hud-bottom');

    if (opts) {
      const kids = opts.children;
      for (let i = 0; i < kids.length; i++) {
        kids[i].classList.remove('reveal-ok', 'reveal-bad');
        if (i === answerIndex) kids[i].classList.add('reveal-ok');
        else if (!correct && i === chosen) kids[i].classList.add('reveal-bad');
      }
      opts.classList.add('revealed');
    }

    const fb = $('#hud-feedback');
    if (fb) {
      if (correct) {
        fb.className = 'feedback on-bar good';
        fb.innerHTML = `<span class="fb-mark">✓</span><b>+${gained}</b>`
          + `${gained >= 10 ? '<em class="fb-tag">双倍</em>' : ''}`
          + `${combo >= 10 ? '<em class="fb-tag fever">狂热</em>' : ''}`
          + `<em>${escapeHtml(answerText)}</em>`;
        this.floatScore(`+${gained}`, combo >= 10 ? 'fever' : 'good');
      } else if (shielded) {
        fb.className = 'feedback on-bar shield';
        fb.innerHTML = `<span class="fb-mark">🛡</span><b>护盾抵挡</b><em>${escapeHtml(answerText)}</em>`;
      } else {
        fb.className = 'feedback on-bar bad';
        fb.innerHTML = `<span class="fb-mark">✕</span><b>${escapeHtml(answerText)}</b>`
          + `<em>${escapeHtml(explain || '')}</em>`;
      }
      if (fb && !fb.querySelector('.fb-skip')) {
        const skip = el('span', 'fb-skip', '任意键继续');
        fb.appendChild(skip);
      }
      fb.classList.add('show');
    }
    if (bar) bar.classList.add('revealed');

    clearTimeout(this._fbTimer);
    this._fbTimer = setTimeout(() => this.clearAnswer(),
      (correct ? CONFIG.feedbackHoldCorrect : CONFIG.feedbackHoldWrong) * 1000 + 800);
  }

  clearAnswer() {
    const fb = $('#hud-feedback');
    if (fb) { fb.classList.remove('show'); fb.className = 'feedback'; }
    const opts = $('#hud-opts');
    if (opts) {
      opts.classList.remove('revealed');
      for (const k of opts.children) k.classList.remove('reveal-ok', 'reveal-bad');
    }
    const bar = $('.hud-bottom');
    if (bar) bar.classList.remove('revealed');
  }

  /** 分数旁轻飘字，不挡赛道中心 */
  floatScore(text, kind = 'good') {
    const layer = $('#hud-emotes');
    if (!layer) return;
    const p = el('div', `score-pop ${kind}`, text);
    layer.appendChild(p);
    setTimeout(() => p.remove(), 950);
  }

  emote(kind, intensity = 1) {
    const layer = $('#hud-emotes');
    if (!layer) return;
    const SVG = {
      star: '<svg viewBox="0 0 24 24" fill="#ffd166" stroke="#a87000" stroke-width="1.4" stroke-linejoin="round"><path d="M12 2.6l2.7 6.1 6.6.6-5 4.5 1.5 6.5L12 16.9l-5.8 3.4 1.5-6.5-5-4.5 6.6-.6z"/></svg>',
      heart: '<svg viewBox="0 0 24 24" fill="#ff5d7a" stroke="#b01838" stroke-width="1.2"><path d="M12 21c-6-4-9-7.6-9-11a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 10c0 3.4-3 7-9 11z"/></svg>',
      note: '<svg viewBox="0 0 24 24" fill="#7ee0a8" stroke="#1f6b3f" stroke-width="1.2"><path d="M9 18.5a2.5 2.5 0 1 1-2-2.45V6.5l10-2v9a2.5 2.5 0 1 1-2-2.45V6.9L9 8.4z"/></svg>',
      question: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#9cc4ff" stroke="#1f3d78" stroke-width="1.6"/><text x="12" y="17" text-anchor="middle" font-size="13" font-weight="900" fill="#1f3d78" font-family="ui-rounded,Helvetica,Arial">?</text></svg>',
      sweat: '<svg viewBox="0 0 24 24"><path d="M12 2.5c3.4 4.6 6 8 6 11.2A6 6 0 0 1 6 13.7c0-3.2 2.6-6.6 6-11.2z" fill="#8fd6ff" stroke="#1a5680" stroke-width="1.4"/></svg>',
      exclaim: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffd166" stroke="#a87000" stroke-width="1.6"/><rect x="10.9" y="5.5" width="2.2" height="8.4" rx="1.1" fill="#a87000"/><circle cx="12" cy="17.2" r="1.5" fill="#a87000"/></svg>',
    };
    const MAP = {
      cheer: intensity >= 1.15 ? 'star' : 'note',
      superCheer: intensity >= 1.3 ? 'heart' : 'star',
      oops: intensity >= 1.2 ? 'sweat' : 'question',
      powerup: 'exclaim',
    };
    const icon = SVG[MAP[kind] || 'note'];
    if (!icon) return;

    const count = kind === 'superCheer' ? 3 : kind === 'oops' ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const b = el('div', 'emote-bubble', icon);
      b.style.setProperty('--dx', `${(Math.random() - 0.5) * 90}px`);
      b.style.setProperty('--rot', `${(Math.random() - 0.5) * 34}deg`);
      b.style.setProperty('--delay', `${i * 0.09}s`);
      b.style.fontSize = `${26 + (kind === 'superCheer' ? 16 : 8) + Math.random() * 10}px`;
      layer.appendChild(b);
      setTimeout(() => b.remove(), 1500);
    }
  }

  milestone(text, kind = 'combo') {
    const layer = $('#hud-emotes');
    if (!layer) return;
    const b = el('div', 'milestone ' + kind, text);
    layer.appendChild(b);
    setTimeout(() => b.remove(), 1800);
  }

  setQuestion(gate) {
    const ask = $('#hud-ask');
    ask.classList.toggle('starred', !!gate?.star);
    $('#hud-star').classList.toggle('on', !!gate?.star);
    $('#hud-q-retry').classList.toggle('on', !!gate?.retry);
  }

  setCountdown(n) {
    const num = $('#count-num');
    if (!num) return;
    num.textContent = n === 0 ? 'GO!' : n;
    num.classList.remove('pop');
    void num.offsetWidth;
    num.classList.add('pop');
    num.classList.toggle('go', n === 0);
  }

  /* ── 商业化结算渲染 ── */
  showResult(sum, rewards = null) {
    this._lastSum = sum;
    this._lastRewards = rewards;

    $('#res-grade').textContent = sum.grade;
    $('#res-grade-text').textContent = sum.grade;
    $('#res-score').textContent = sum.score;
    $('#res-grade').dataset.grade = sum.grade;

    const titleEl = $('#res-title');
    if (titleEl) {
      titleEl.textContent = sum.roundsPlayed > 1
        ? `最终成绩 · ${sum.roundsPlayed} 轮取最高`
        : '本场成绩';
    }

    const rewBox = $('#res-rewards');
    if (rewBox && rewards) {
      rewBox.innerHTML = `
        <div class="rew-chip coin">${ico('coin')}<b>+${rewards.totalCoins}</b><small>金币（答题 +${rewards.coinsFromAnswers} / 评级 +${rewards.gradeCoin}）</small></div>
        <div class="rew-chip xp">${ico('bolt')}<b>+${rewards.xpGain} XP</b><small>Lv.${rewards.newLevel.lv} ${rewards.newLevel.title}${rewards.leveledUp ? ' · 升级！' : ''}</small></div>
        ${(rewards.newAchievements || []).map(a => `<div class="rew-chip ach">${ico(a.icon)}<b>成就：${a.name}</b><small>+${ico('coin')}${a.reward}</small></div>`).join('')}
      `;
      rewBox.style.display = '';
    } else if (rewBox) {
      rewBox.style.display = 'none';
    }

    const rounds = sum.rounds || [];
    if (rounds.length > 1) {
      const maxScore = Math.max(...rounds.map(r => r.score), 1);
      const bestIdx = rounds.findIndex(r => r.score === sum.score);
      $('#res-rounds').innerHTML = `
        <div class="rr-title">三轮成绩 <span class="muted">（最高分计入最终成绩）</span></div>
        <div class="rr-list">
          ${rounds.map((r, i) => `
            <div class="rr-card${i === bestIdx ? ' best' : ''}">
              <div class="rr-head">
                <span class="rr-n">第 ${r.round} 轮</span>
                ${i === bestIdx ? '<span class="rr-crown">最高</span>' : ''}
              </div>
              <b class="rr-score">${r.score}</b>
              <div class="rr-bar"><u style="width:${Math.max(4, (r.score / maxScore) * 100)}%"></u></div>
              <div class="rr-meta">${Math.round(r.accuracy * 100)}% · ${r.correct}/${r.answered}</div>
            </div>
          `).join('')}
        </div>
      `;
      $('#res-rounds').style.display = '';
    } else {
      $('#res-rounds').style.display = 'none';
    }

    const acc = Math.round(sum.accuracy * 100);
    $('#res-stats').innerHTML = `
      <div class="stat"><b>${acc}%</b><span>总正确率</span></div>
      <div class="stat"><b>${sum.correct}/${sum.answered}</b><span>答对/作答</span></div>
      <div class="stat"><b>${sum.maxCombo}</b><span>最高连击</span></div>
      <div class="stat"><b>${sum.starsEarned}</b><span>拿到道具</span></div>
      <div class="stat"><b>${sum.reviewed}</b><span>复习词条</span></div>
      <div class="stat"><b>${sum.upgraded}</b><span>记忆升级</span></div>
    `;

    const rev = $('#res-review');
    if (!sum.mistakes.length) {
      rev.innerHTML = `<h3>${ico('spark')} 全部答对</h3><p class="muted">这一批没有错题，间隔重复已安排好下次复习。</p>`;
    } else {
      const cards = sum.mistakes.map(m => `
        <div class="rev-card">
          <div class="rev-top">
            <span class="rev-q">${m.blank ? spellStemHtml({ blank: m.blank }) : escapeHtml(m.stem)}</span>
            ${m.phonetic ? `<span class="rev-ph">${escapeHtml(m.phonetic)}</span>` : ''}
            <button class="mini-spk" data-speak="${escapeHtml(m.speakAfter || m.stem)}" title="听读音">${ico('spk')}</button>
          </div>
          <div class="rev-ans">
            <span class="rev-correct">✓ ${escapeHtml(m.answerFull || m.options[m.answer])}</span>
            <span class="rev-wrong">${m.answerFull
              ? `你填了 ${escapeHtml(m.options[m.chosen] ?? '—')}`
              : `你选了 ${escapeHtml(m.options[m.chosen] ?? '—')}`}</span>
          </div>
          ${m.explain ? `<div class="rev-exp">${escapeHtml(m.explain)}</div>` : ''}
        </div>
      `).join('');
      rev.innerHTML = `
        <h3>错题回顾 <span class="muted">（已自动收录至错题本 · ${sum.mistakes.length}）</span></h3>
        <div class="rev-list">${cards}</div>
      `;
      rev.querySelectorAll('[data-speak]').forEach(b => {
        b.addEventListener('click', () => this.cb.onSpeakWord?.(b.dataset.speak));
      });
    }
    this.show('result');
  }

  /** 生成可保存分享的高清战绩海报 PNG */
  _downloadPoster() {
    const sum = this._lastSum;
    if (!sum) return;
    const W = 900, H = 1120;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');

    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#4cb8e8');
    bg.addColorStop(0.5, '#89d4f5');
    bg.addColorStop(1, '#fff5de');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 奶油主卡
    g.fillStyle = 'rgba(255,251,242,0.96)';
    roundRect(g, 56, 70, W - 112, H - 140, 36);
    g.fill();

    g.fillStyle = '#3d3228';
    g.font = '900 44px "PingFang SC", sans-serif';
    g.textAlign = 'center';
    g.fillText('词速骑行 · WORD RIDER', W / 2, 160);
    g.fillStyle = '#8e806f';
    g.font = '600 22px "PingFang SC", sans-serif';
    g.fillText('3D 沉浸式背单词战绩卡', W / 2, 202);

    // 评级徽章
    g.fillStyle = '#ffc247';
    g.beginPath(); g.arc(W / 2, 345, 92, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3d3228';
    g.font = '900 104px Arial, sans-serif';
    g.fillText(sum.grade, W / 2, 382);

    // 分数
    g.fillStyle = '#d98c00';
    g.font = '900 92px Arial, sans-serif';
    g.fillText(`${sum.score} 分`, W / 2, 520);

    // 四宫格数据
    const stats = [
      ['正确率', `${Math.round(sum.accuracy * 100)}%`],
      ['答对题数', `${sum.correct}/${sum.answered}`],
      ['最高连击', `${sum.maxCombo} 连击`],
      ['记忆升级', `${sum.upgraded} 词`],
    ];
    stats.forEach(([k, v], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 110 + col * 350, y = 590 + row * 150;
      g.fillStyle = '#f6efe2';
      roundRect(g, x, y, 320, 122, 22);
      g.fill();
      g.fillStyle = '#2196b8';
      g.font = '900 42px Arial, sans-serif';
      g.fillText(v, x + 160, y + 66);
      g.fillStyle = '#7a6c5d';
      g.font = '600 22px "PingFang SC", sans-serif';
      g.fillText(k, x + 160, y + 102);
    });

    const lv = this._lastRewards?.newLevel;
    if (lv) {
      g.fillStyle = '#3d3228';
      g.font = '700 26px "PingFang SC", sans-serif';
      g.fillText(`骑手等级：Lv.${lv.lv} ${lv.title}  ·  本场获得 +${this._lastRewards.totalCoins} 金币`, W / 2, 955);
    }

    g.fillStyle = '#9b8d7c';
    g.font = '600 20px "PingFang SC", sans-serif';
    g.fillText(new Date().toLocaleDateString('zh-CN'), W / 2, 1005);

    const a = document.createElement('a');
    a.download = `word-rider-${sum.grade}-${sum.score}.png`;
    a.href = cv.toDataURL('image/png');
    a.click();
    this.toast('战绩海报已保存！', '📸');
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function spellStemHtml(stem) {
  const { pre, len, post } = stem.blank;
  const slot = `<i class="hole" style="width:${(len * 0.68).toFixed(2)}em"></i>`;
  return `${escapeHtml(pre)}${slot}${escapeHtml(post)}`;
}
