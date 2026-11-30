// 主入口：装配各模块、商业化成长系统、输入、渲染循环
import { CONFIG } from './core/config.js';
import { loadBank, loadBankList, ttsUrlFor } from './core/bank.js';
import { SRS } from './core/srs.js';
import { Profile } from './core/profile.js';
import { World } from './world/world.js';
import { Game, STATE } from './game/game.js';
import { Sfx, Bgm, Voice } from './audio/audio.js';
import { UI } from './ui/ui.js';
import { PALETTES } from './world/weather-themes.js';
import { createLoop } from './core/utils.js';

const BEST_KEY = id => `wordrider:best:${id}`;
const TOUR_WEATHERS = ['day', 'night', 'snow'];

async function main() {
  const canvas = document.getElementById('game');
  const bootHint = document.getElementById('boot-hint');

  /* ── 成长档案与持久化设置 ── */
  const profile = new Profile();
  const eq = profile.data.equipped;

  /* ── 音频（语音朗读自动闪避 BGM） ── */
  const sfx = new Sfx();
  const bgm = new Bgm(sfx);
  const voice = new Voice(sfx);
  const acfg = profile.data.audio;
  sfx.setBgmVolume(acfg.bgm ?? 0.55);
  sfx.setSfxVolume(acfg.sfx ?? 0.85);
  voice.setVolume(acfg.voice ?? 1.0);
  if (acfg.muted) {
    sfx.setEnabled(false);
    bgm.enabled = false;
    voice.enabled = false;
  }

  /* ── 画质 ── */
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  let quality = profile.data.quality || (isMobile ? 'medium' : 'high');

  /* ── 3D 世界（按玩家车库装备实时初始化） ── */
  bootHint.textContent = '正在构建 3D 赛道…';
  const initWeather = eq.route === 'tour' ? TOUR_WEATHERS[0] : (eq.route || 'day');
  const world = new World(canvas, innerWidth, innerHeight, quality, {
    weather: initWeather,
    vehicle: eq.vehicle || 'bike',
    palette: eq.palette || null,
    trail: eq.trail || 'wind',
  });
  window.__world = world;

  /* ── 题库 ── */
  bootHint.textContent = '正在载入题库…';
  let bank;
  let srs;
  let bankList = [];
  try {
    bankList = await loadBankList();
    const id = (bankList[0] && bankList[0].id) || 'zhongkao';
    bank = await loadBank(id);
    srs = new SRS(id);
    if (!bank.vocab.length) throw new Error('题库为空');
    bootHint.textContent = `已载入 ${bank.vocab.length} 个单词`;
  } catch (e) {
    console.error(e);
    bootHint.innerHTML = `题库载入失败：${e.message}<br>请确认通过本地服务器打开（不能直接双击 HTML）`;
    return;
  }

  let bestKey = BEST_KEY(bank.id);
  const getBest = () => Number(localStorage.getItem(bestKey) || 0);
  const setBest = v => localStorage.setItem(bestKey, String(v));

  /* ── 游戏 ── */
  const audio = { sfx, bgm, voice };
  let game = new Game({ bank, srs, world, audio, onEvent: handleEvent });

  /* ── UI ── */
  let lastOpts = { gear: 2, includeNew: true, mode: 'standard', rounds: CONFIG.roundsPerMatch };

  const ui = new UI({
    onStart: (opts) => startRun(opts),
    onResume: () => {
      game.resume();
      ui.show(game.state === STATE.COUNTDOWN ? 'countdown' : 'hud');
      if (game.state === STATE.RIDING) sfx.setWeatherAmbient(world.themeId, true);
    },
    onRestart: () => startRun(lastOpts),
    onQuit: () => quitToMenu(),
    onTogglePause: () => togglePause(),
    onReplay: () => replayVoice(),
    onPickLane: (i) => game.setLane(i),
    onUsePowerup: (i) => game.usePowerup(i),
    onClick: () => { sfx.init(); sfx.resume(); sfx.click(); },
    onToggleSound: (on) => {
      sfx.setEnabled(on);
      voice.enabled = on;
      bgm.enabled = on;
      profile.data.audio.muted = !on;
      profile.save();
      if (!on) { voice.stop(); bgm.stop(); sfx.setWind(0); sfx.setWeatherAmbient(world.themeId, false); }
    },
    onAudioChange: (kind, val) => {
      sfx.init();
      if (kind === 'bgm') sfx.setBgmVolume(val);
      if (kind === 'sfx') sfx.setSfxVolume(val);
      if (kind === 'voice') voice.setVolume(val);
      profile.data.audio[kind] = val;
      profile.save();
    },
    onSetQuality: (hd) => setQuality(hd ? 'high' : 'medium'),
    onBankChange: (bankId) => switchBank(bankId),
    onGarageToggle: (open) => world.setGarageView(open),
    onRouteChange: (routeId) => applyRoute(routeId),
    onGarageSelect: (cat, id, price, eqKey, eqVal) => handleGarageSelect(cat, id, price, eqKey, eqVal),
    onClaimMission: (id) => handleClaimMission(id),
    onSpeakWord: (text) => speakText(text),
    onRemoveMistake: (wordId) => {
      profile.removeMistake(bank.id, wordId);
      sfx.click();
      ui.syncProfile(profile, bank.id);
    },
    onStartMistakes: () => {
      const mistakes = profile.getMistakes(bank.id);
      if (!mistakes.length) return;
      startRun({
        ...ui.startOpts,
        mode: 'mistakes',
        rounds: 1,
        mistakeIds: mistakes.map(m => m.id),
      });
    },
  });

  ui.syncSettings(profile.data.audio, quality);

  // 词库选择（多个词库时才显示）
  const bankMeta = await Promise.all(bankList.map(async b => {
    try {
      const meta = await fetch(`data/banks/${b.id}/bank.json`).then(r => r.json());
      const vocab = await fetch(`data/banks/${b.id}/vocab.json`).then(r => r.json());
      return { id: b.id, name: meta.name || b.id, count: vocab.length };
    } catch { return { id: b.id, name: b.id }; }
  }));
  ui.setBankOptions(bankMeta, bank.id);

  async function switchBank(bankId) {
    if (bankId === bank.id) return;
    try {
      bank = await loadBank(bankId);
      srs = new SRS(bankId);
      game = new Game({ bank, srs, world, audio, onEvent: handleEvent });
      bestKey = BEST_KEY(bank.id);
      refreshStart();
    } catch (e) {
      console.error('切换词库失败', e);
    }
  }

  async function applyRoute(routeId) {
    sfx.init(); sfx.resume(); sfx.click();
    profile.equip('route', routeId);
    const wId = routeId === 'tour' ? TOUR_WEATHERS[0] : routeId;
    await world.setWeather(wId);
    sfx.setWeatherAmbient(wId, false);
    ui.syncProfile(profile, bank.id);
  }

  async function handleGarageSelect(cat, id, price, eqKey, eqVal) {
    sfx.init(); sfx.resume();
    const wasOwned = profile.isOwned(cat, id);
    const res = profile.buyAndEquip(cat, id, price, eqKey, eqVal);
    if (!res.ok) {
      sfx.wrong();
      ui.toast(`金币不足（需要 ${price} 金币），骑行答题即可赚取！`, 'coin');
      return;
    }

    if (!wasOwned) {
      sfx.unlock();
      ui.toast('解锁成功，已为你装备！', 'spark');
    } else {
      sfx.click();
    }

    // 切车型时若当前涂装不属于新车型，自动切到新车型默认涂装
    if (eqKey === 'vehicle') {
      const pals = PALETTES[eqVal] || [];
      const curPal = profile.data.equipped.palette;
      const valid = pals.some(p => p.id === curPal && profile.isOwned('palettes', `${eqVal}:${curPal}`));
      const nextPal = valid ? curPal : (pals[0]?.id || null);
      if (nextPal) profile.equip('palette', nextPal);
      await world.setVehicle(eqVal, nextPal);
    } else if (eqKey === 'palette') {
      await world.setVehicle(profile.data.equipped.vehicle, eqVal);
    } else if (eqKey === 'route') {
      const wId = eqVal === 'tour' ? TOUR_WEATHERS[0] : eqVal;
      await world.setWeather(wId);
    } else if (eqKey === 'trail') {
      world.setTrailStyle(eqVal);
    }

    if (res.unlockedAch?.length) {
      for (const a of res.unlockedAch) ui.toast(`解锁成就「${a.name}」+${a.reward} 金币`, a.icon);
    }
    ui.syncProfile(profile, bank.id);
  }

  function handleClaimMission(id) {
    sfx.init(); sfx.resume();
    const reward = profile.claimMission(id);
    if (reward > 0) {
      sfx.coin();
      ui.toast(`任务奖励已领取 +${reward} 金币`, 'coin');
      ui.syncProfile(profile, bank.id);
    }
  }

  let speakSeq = 0;
  async function speakText(text) {
    if (!text) return;
    sfx.init(); sfx.resume();
    const seq = ++speakSeq;
    const parts = String(text).split('。').map(s => s.trim()).filter(Boolean);
    if (!parts.length) return;
    for (const part of parts) {
      if (seq !== speakSeq) return;
      const url = ttsUrlFor(bank, part);
      await voice.speak(url, part);
    }
  }

  /* ── 事件 ── */
  function handleEvent(type, payload) {
    switch (type) {
      case 'state':
        if (payload === STATE.RIDING) {
          ui.show('hud');
          sfx.setWeatherAmbient(world.themeId, true);
        }
        if (payload === STATE.FEEDBACK) ui.setQuestion(game.hudGate);
        break;

      case 'countdown':
        ui.setCountdown(payload);
        break;

      case 'question':
        ui.setQuestion({ star: payload.star, retry: payload.retry });
        break;

      case 'answer':
        ui.showAnswer(payload);
        if (payload.correct) {
          ui.emote(payload.combo >= 5 ? 'superCheer' : 'cheer',
            payload.combo >= 8 ? 1.5 : payload.combo >= 5 ? 1.3 : payload.combo >= 3 ? 1.15 : 1.0);
        } else if (!payload.shielded) {
          ui.emote('oops', 1.0);
        } else {
          ui.emote('powerup', 0.9);
        }
        if (payload.correct) {
          world.burstAtBike(
            payload.star ? [1, 0.84, 0.34] : payload.combo >= 10 ? [0.45, 0.95, 1] : [0.55, 1, 0.7],
            payload.star ? 64 : payload.combo >= 10 ? 48 : 32,
          );
        }
        break;

      case 'milestone':
        ui.milestone(payload.text, payload.kind);
        if (payload.kind === 'combo') {
          world.pelicanMood?.('superCheer', 1.6);
          sfx.starChime?.();
        }
        break;

      case 'powerups':
        break;

      case 'roundEnd':
        onRoundEnd(payload);
        break;

      case 'finish':
        onFinish(payload);
        break;
    }
  }

  function onRoundEnd(payload) {
    sfx.setWeatherAmbient(world.themeId, false);
    if (payload.isLast && game.totalRounds === 1) {
      game.state = STATE.FINISHED;
      showFinal();
      return;
    }
    ui.showRoundEnd(payload, async (action) => {
      if (action === 'next') {
        if (activeRoute === 'tour') {
          const nextW = TOUR_WEATHERS[(game.roundIndex + 1) % TOUR_WEATHERS.length];
          await world.setWeather(nextW);
        }
        world.resetView();
        game.nextRound();
        ui.show('countdown');
        ui.setCountdown(3);
      } else {
        game.state = STATE.FINISHED;
        showFinal();
      }
    });
  }

  let matchFinalized = false;
  function showFinal() {
    if (matchFinalized) return;
    matchFinalized = true;
    const sum = game.matchSummary();
    const best = getBest();
    if (sum.score > best) setBest(sum.score);

    const rewards = profile.recordMatch(bank.id, sum);
    if (rewards.leveledUp) sfx.levelUp();
    else if (rewards.newAchievements?.length) sfx.unlock();

    ui.setStartStats(
      srs.stats(bank.vocab.map(v => v.id)),
      Math.max(best, sum.score),
    );
    ui.syncProfile(profile, bank.id);
    ui.showResult(sum, rewards);
    ui.show('result');
  }

  function onFinish() {
    showFinal();
  }

  /* ── 流程控制 ── */
  let activeRoute = profile.data.equipped.route || 'day';
  async function startRun(opts) {
    const runOpts = { ...opts };
    if (runOpts.mode === 'mistakes' && !runOpts.mistakeIds) {
      const m = profile.getMistakes(bank.id);
      if (m.length) {
        runOpts.mistakeIds = m.map(x => x.id);
        runOpts.rounds = 1;
      } else {
        runOpts.mode = 'quick';
        runOpts.rounds = 1;
      }
    }
    lastOpts = { ...runOpts };
    matchFinalized = false;
    activeRoute = profile.data.equipped.route || 'day';
    sfx.init();
    sfx.resume();

    if (activeRoute === 'tour') {
      await world.setWeather(TOUR_WEATHERS[0]);
    }
    world.setGarageView(false);
    world.resetView();
    clearGatesVisual();

    game = new Game({ bank, srs, world, audio, onEvent: handleEvent });
    game.reset(runOpts);
    game.state = STATE.MENU;

    ui.resetRoundBars();
    ui.show('countdown');
    ui.setCountdown(3);
    game.start();
  }

  function quitToMenu() {
    game.state = STATE.MENU;
    bgm.stop();
    voice.stop();
    sfx.setWind(0);
    sfx.silenceEngine?.();
    sfx.setWeatherAmbient(world.themeId, false);
    clearGatesVisual();
    refreshStart();
    ui.show('start');
  }

  function clearGatesVisual() {
    world.resetGatePool();
    game.clearGates?.();
  }

  function togglePause() {
    if (game.state === STATE.PAUSED) {
      game.resume();
      ui.show(game.state === STATE.COUNTDOWN ? 'countdown' : 'hud');
      if (game.state === STATE.RIDING) sfx.setWeatherAmbient(world.themeId, true);
    } else if ([STATE.RIDING, STATE.FEEDBACK, STATE.COUNTDOWN].includes(game.state)) {
      game.pause();
      sfx.setWeatherAmbient(world.themeId, false);
      ui.show('pause');
    }
  }

  function replayVoice() {
    const g = game.currentGate;
    if (!g || !g.question.speakBefore) return;
    const url = bank.tts.get(g.question.speakBefore.trim()) || null;
    voice.speak(url, g.question.speakBefore);
  }

  function setQuality(q) {
    if (q === quality) return;
    quality = q;
    profile.data.quality = q;
    profile.save();
    world.setQuality(q);
    ui.toast(q === 'high' ? '已切换至高清画质' : '已切换至流畅画质', 'HD');
  }

  function refreshStart() {
    const ids = bank.vocab.map(v => v.id);
    ui.setStartStats(srs.stats(ids), getBest());
    ui.syncProfile(profile, bank.id);
  }

  /* ── 输入 ── */
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();

    if (k === 'enter') {
      if (game.state === STATE.MENU && ui.current === 'start') {
        const modalOpen = document.querySelector('.drawer-wrap.open, .modal-wrap.open');
        if (!modalOpen) {
          startRun(ui.startOpts);
          e.preventDefault();
          return;
        }
      }
      if (ui.current === 'result') { startRun(lastOpts); e.preventDefault(); return; }
      if (ui.current === 'round') {
        const btn = document.querySelector('#btn-round-next, #btn-round-final');
        if (btn) { btn.click(); e.preventDefault(); return; }
      }
    }

    if (k === 'escape') {
      const modalOpen = document.querySelector('.drawer-wrap.open, .modal-wrap.open');
      if (modalOpen) { ui.closeAllModals(); e.preventDefault(); return; }
      togglePause();
      e.preventDefault();
      return;
    }

    if (ui.current !== 'hud') return;
    if (e.repeat) return;

    if (game.hudHold && [' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', 'enter'].includes(k)) {
      if (game.skipFeedback()) { e.preventDefault(); return; }
    }

    switch (k) {
      case 'arrowleft': case 'a': game.moveLane(-1); e.preventDefault(); break;
      case 'arrowright': case 'd': game.moveLane(1); e.preventDefault(); break;
      case 'arrowup': case 'w': game.changeGear(1); e.preventDefault(); break;
      case 'arrowdown': case 's': game.changeGear(-1); e.preventDefault(); break;
      case ' ': game.usePowerup(); e.preventDefault(); break;
      case 'r': replayVoice(); e.preventDefault(); break;
      case '1': case '2': case '3': case '4': game.setLane(Number(k) - 1); e.preventDefault(); break;
      case 'p': togglePause(); e.preventDefault(); break;
    }
  });

  // 触屏：左右滑动换道，上下滑动调档，轻点跳过解释
  let touchX = null, touchY = null, touchT = 0;
  addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    touchX = t.clientX; touchY = t.clientY; touchT = performance.now();
  }, { passive: true });

  addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchX;
    const dy = t.clientY - touchY;
    const dt = performance.now() - touchT;
    if (game.hudHold && Math.abs(dx) < 12 && Math.abs(dy) < 12 && dt < 500) {
      if (game.skipFeedback()) { touchX = null; return; }
    }
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.3 && dt < 600) {
      game.moveLane(dx > 0 ? 1 : -1);
    } else if (Math.abs(dy) > 52 && Math.abs(dy) > Math.abs(dx) * 1.3 && dt < 600) {
      game.changeGear(dy < 0 ? 1 : -1);
    }
    touchX = null;
  }, { passive: true });

  /* ── 缩放 ── */
  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => world.resize(innerWidth, innerHeight), 120);
  });

  /* ── 音频上下文解锁 ── */
  const unlock = () => { sfx.init(); sfx.resume(); };
  addEventListener('pointerdown', unlock, { once: true });
  addEventListener('keydown', unlock, { once: true });

  /* ── 主循环 ── */
  let hudAccum = 0;
  let wasHolding = false;
  const loop = createLoop((dt, now) => {
    const time = now / 1000;
    game.update(dt);
    world.update(dt, game, time);
    world.render();

    const holding = !!game.hudHold;
    if (wasHolding && !holding) ui.clearAnswer?.();
    wasHolding = holding;

    hudAccum += dt;
    if (hudAccum > 0.033) {
      hudAccum = 0;
      const hud = game.hud;
      ui.updateHud(hud, game.hudGate);
      const tEl = document.getElementById('hud-time');
      if (tEl) tEl.classList.toggle('rush', hud.remaining <= 10);
    }
  });

  /* ── 启动 ── */
  refreshStart();
  document.getElementById('loading').classList.add('hidden');
  ui.show('start');
  loop.start();

  if (profile.dailyBonusAwarded) {
    const b = profile.dailyBonusAwarded;
    ui.toast(`连续打卡第 ${b.streak} 天！获赠 +${b.coins} 金币`, 'flame');
  }

  window.__rider = {
    get game() { return game; },
    world, ui, srs, bank, sfx, profile,
    get state() { return game.state; },
  };
}

main().catch(e => {
  console.error(e);
  const hint = document.getElementById('boot-hint');
  if (hint) hint.textContent = '启动失败：' + e.message;
});
