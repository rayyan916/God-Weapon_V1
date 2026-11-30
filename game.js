(() => {
  'use strict';

  const SAVE_KEY = 'shenbing_wushuang_v1_save';
  const WORLD_W = 2800;
  const WORLD_H = 1280;
  const PLAY_Y_MIN = 340;
  const PLAY_Y_MAX = 1140;

  // Asset keys mapped to relative paths (GitHub Pages) or window.__INLINE_ASSETS__ (single-file preview)
  const ASSET_FILES = {
    hero_portrait: 'assets/hero_portrait.png',
    hero_idle: 'assets/hero_idle.png',
    hero_run: 'assets/hero_run.png',
    hero_jump: 'assets/hero_jump.png',
    hero_guard: 'assets/hero_guard.png',
    hero_light: 'assets/hero_light.png',
    hero_heavy: 'assets/hero_heavy.png',
    hero_combo: 'assets/hero_combo.png',
    hero_ult: 'assets/hero_ult.png',
    weapon_tianjing: 'assets/weapon_tianjing.png',
    boss_portrait: 'assets/boss_portrait.png',
    boss_idle: 'assets/boss_idle.png',
    boss_sweep: 'assets/boss_sweep.png',
    boss_slam: 'assets/boss_slam.png',
    boss_ult: 'assets/boss_ult.png',
    enemy_xi: 'assets/enemy_xi.png',
    enemy_nu: 'assets/enemy_nu.png',
    enemy_shiyu: 'assets/enemy_shiyu.png',
    enemy_wugong: 'assets/enemy_wugong.png',
    enemy_tiger: 'assets/enemy_tiger.png',
    enemy_monkey: 'assets/enemy_monkey.png',
    enemy_eagle: 'assets/enemy_eagle.png',
    enemy_pangolin: 'assets/enemy_pangolin.png',
    stage_senluo: 'assets/stage_senluo.jpg',
  };

  const IMG = {};
  let assetsLoaded = false;

  function getAssetSrc(key) {
    if (window.__INLINE_ASSETS__ && window.__INLINE_ASSETS__[key]) {
      return window.__INLINE_ASSETS__[key];
    }
    return ASSET_FILES[key];
  }

  function loadAllAssets() {
    const keys = Object.keys(ASSET_FILES);
    let done = 0;
    return new Promise((resolve) => {
      keys.forEach((k) => {
        const im = new Image();
        im.onload = im.onerror = () => {
          done++;
          if (done >= keys.length) {
            assetsLoaded = true;
            resolve();
          }
        };
        im.src = getAssetSrc(k);
        IMG[k] = im;
      });
    });
  }

  // Synthesized Web Audio SFX (zero external audio files needed)
  const SFX = {
    ctx: null,
    muted: false,
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },
    tone(freq, dur, type = 'sine', vol = 0.14, slideTo = null) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    },
    noise(dur, vol = 0.15, highpass = 600) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = highpass;
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    },
    slash() { this.noise(0.11, 0.12, 1600); this.tone(420, 0.1, 'triangle', 0.1, 140); },
    heavy() { this.noise(0.18, 0.18, 700); this.tone(240, 0.2, 'sawtooth', 0.14, 70); },
    combo() { this.noise(0.24, 0.2, 1100); this.tone(620, 0.22, 'sawtooth', 0.14, 220); this.tone(920, 0.18, 'triangle', 0.1, 340); },
    hit() { this.tone(160, 0.08, 'square', 0.11, 55); },
    guard() { this.tone(980, 0.12, 'triangle', 0.16, 520); },
    jump() { this.tone(280, 0.12, 'sine', 0.1, 560); },
    thunder() { this.noise(0.32, 0.24, 180); this.tone(130, 0.34, 'sawtooth', 0.18, 38); },
    heal() { this.tone(520, 0.12, 'sine', 0.12, 780); setTimeout(() => this.tone(780, 0.18, 'sine', 0.12, 1040), 90); },
    victory() {
      [523, 659, 784, 1046].forEach((f, idx) => {
        setTimeout(() => this.tone(f, 0.26, 'triangle', 0.15), idx * 110);
      });
    },
  };

  // DOM References
  const screens = {
    cover: document.getElementById('screen-cover'),
    select: document.getElementById('screen-select'),
    game: document.getElementById('screen-game'),
  };
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const miniCanvas = document.getElementById('minimap');
  const miniCtx = miniCanvas.getContext('2d');

  const ui = {
    coverBg: document.getElementById('cover-bg'),
    btnStartNew: document.getElementById('btn-start-new'),
    btnContinueSave: document.getElementById('btn-continue-save'),
    btnBackCover: document.getElementById('btn-back-cover'),
    btnLaunchBattle: document.getElementById('btn-launch-battle'),
    hpFill: document.getElementById('hp-fill'),
    musouFill: document.getElementById('musou-fill'),
    bossBarWrap: document.getElementById('boss-bar-wrap'),
    bossNameText: document.getElementById('boss-name-text'),
    bossHpText: document.getElementById('boss-hp-text'),
    bossHpFill: document.getElementById('boss-hp-fill'),
    ultTimerBanner: document.getElementById('ult-timer-banner'),
    missionTitle: document.getElementById('mission-title'),
    missionDesc: document.getElementById('mission-desc'),
    chainNum: document.getElementById('chain-num'),
    koNum: document.getElementById('ko-num'),
    sprintPill: document.getElementById('sprint-pill'),
    healCount: document.getElementById('heal-count'),
    btnHeal: document.getElementById('btn-heal'),
    btnPause: document.getElementById('btn-pause'),
    btnMute: document.getElementById('btn-mute'),
    btnLight: document.getElementById('btn-light'),
    btnHeavy: document.getElementById('btn-heavy'),
    btnJump: document.getElementById('btn-jump'),
    btnGuard: document.getElementById('btn-guard'),
    btnUlt: document.getElementById('btn-ult'),
    joyZone: document.getElementById('joystick-zone'),
    joyKnob: document.getElementById('joystick-knob'),
    modalPause: document.getElementById('modal-pause'),
    btnResume: document.getElementById('btn-resume'),
    btnSaveGame: document.getElementById('btn-save-game'),
    btnRestartStage: document.getElementById('btn-restart-stage'),
    btnQuitCover: document.getElementById('btn-quit-cover'),
    modalResult: document.getElementById('modal-result'),
    resultTitle: document.getElementById('result-title'),
    resultSub: document.getElementById('result-sub'),
    resKo: document.getElementById('res-ko'),
    resChain: document.getElementById('res-chain'),
    resTime: document.getElementById('res-time'),
    btnReplay: document.getElementById('btn-replay'),
    btnResultCover: document.getElementById('btn-result-cover'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    ui.toast.textContent = msg;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2100);
  }

  function showScreen(name) {
    Object.keys(screens).forEach((k) => {
      screens[k].classList.toggle('active', k === name);
    });
    if (name === 'cover') refreshContinueButton();
    if (name === 'game') resizeCanvas();
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function writeSave(data) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      return true;
    } catch (_) {
      return false;
    }
  }

  function refreshContinueButton() {
    const s = readSave();
    ui.btnContinueSave.disabled = !s;
    ui.btnContinueSave.textContent = s ? `繼續上次進度（擊破 ${s.koCount || 0}）` : '繼續上次進度';
  }

  // Enemy definitions mapped to the 8 generated minion/elite assets + Boss Xiong Yanwang
  const ENEMY_TYPES = {
    shiyu: { name: '獅魚妖', role: '步兵', sprite: 'enemy_shiyu', hp: 110, speed: 120, atk: 12, range: 76, scale: 0.92, score: 1 },
    pangolin: { name: '穿山甲妖', role: '重步兵', sprite: 'enemy_pangolin', hp: 170, speed: 95, atk: 15, range: 78, scale: 0.96, score: 1 },
    tiger: { name: '虎妖', role: '重步兵', sprite: 'enemy_tiger', hp: 155, speed: 132, atk: 18, range: 82, scale: 1.0, score: 1 },
    monkey: { name: '猴妖', role: '突襲兵', sprite: 'enemy_monkey', hp: 95, speed: 205, atk: 13, range: 84, scale: 0.9, score: 1 },
    wugong: { name: '蜈蚣甲兵', role: '突襲兵', sprite: 'enemy_wugong', hp: 105, speed: 192, atk: 14, range: 78, scale: 0.9, score: 1 },
    eagle: { name: '鷹妖', role: '弓兵', sprite: 'enemy_eagle', hp: 85, speed: 135, atk: 13, range: 360, ranged: true, scale: 0.95, score: 1 },
    xi: { name: '喜無常', role: '精英護法', sprite: 'enemy_xi', hp: 460, speed: 150, atk: 22, range: 125, elite: true, scale: 1.12, score: 5 },
    nu: { name: '怒無常', role: '精英護法', sprite: 'enemy_nu', hp: 540, speed: 135, atk: 26, range: 110, elite: true, scale: 1.15, score: 5 },
    boss: { name: '天地盟大尊使・凶閻王', role: 'BOSS', sprite: 'boss_idle', hp: 1850, speed: 148, atk: 32, range: 135, boss: true, scale: 1.38, score: 20 },
  };

  // Game State
  let rafId = null;
  let lastTime = 0;
  let state = null;

  function createFreshState() {
    return {
      running: true,
      paused: false,
      ended: false,
      elapsed: 0,
      koCount: 0,
      chain: 0,
      maxChain: 0,
      chainTimer: 0,
      hitStop: 0,
      shake: 0,
      screenFlash: 0,
      flashColor: '#ffffff',
      bannerText: '',
      bannerSub: '',
      bannerTimer: 0,
      zoneUnlocked: 1, // 1: outpost, 2: bridge/elites, 3: boss hall
      elitesSpawned: false,
      bossSpawned: false,
      waveTimer: 1.2,
      camX: 0,
      camY: 220,
      hero: {
        x: 260,
        y: 740,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        facing: 1,
        hp: 1000,
        maxHp: 1000,
        musou: 60, // starts at 60% so player can quickly test 15s ultimate
        maxMusou: 100,
        heals: 5,
        moveHoldTime: 0,
        sprinting: false,
        jumpsUsed: 0,
        guarding: false,
        guardStartTime: 0,
        action: 'idle', // idle, run, jump, guard, light, heavy, combo, ult
        actionTimer: 0,
        actionDuration: 0,
        comboStep: 0,
        comboWindow: 0,
        hitDealt: false,
        invulnTimer: 0,
        hurtFlash: 0,
        // 15-second Ultimate: 天晶劍訣・電閃雷轟
        ultActive: false,
        ultTimer: 0,
        ultTick: 0,
        ultFinisherDone: false,
        afterimages: [],
      },
      enemies: [],
      projectiles: [],
      effects: [],
      lightnings: [],
      floatingTexts: [],
      mist: Array.from({ length: 24 }, () => ({
        x: Math.random() * WORLD_W,
        y: PLAY_Y_MIN + Math.random() * (PLAY_Y_MAX - PLAY_Y_MIN),
        r: 90 + Math.random() * 140,
        vx: 14 + Math.random() * 20,
        alpha: 0.05 + Math.random() * 0.08,
      })),
    };
  }

  // Input State (Keyboard + Touch)
  const keys = {};
  const joy = { active: false, id: null, dx: 0, dy: 0 };

  function getMoveInput() {
    let dx = 0;
    let dy = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) dx += 1;
    if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
    if (joy.active && (Math.abs(joy.dx) > 0.1 || Math.abs(joy.dy) > 0.1)) {
      dx = joy.dx;
      dy = joy.dy;
    }
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    return { dx, dy, mag: Math.min(1, len) };
  }

  function spawnEnemy(typeKey, x, y) {
    const def = ENEMY_TYPES[typeKey];
    const clampedY = Math.max(PLAY_Y_MIN + 20, Math.min(PLAY_Y_MAX - 20, y));
    const clampedX = Math.max(80, Math.min(WORLD_W - 80, x));
    const e = {
      id: Math.random().toString(36).slice(2),
      type: typeKey,
      name: def.name,
      role: def.role,
      sprite: def.sprite,
      x: clampedX,
      y: clampedY,
      z: 0,
      vx: 0,
      vy: 0,
      facing: clampedX > state.hero.x ? -1 : 1,
      hp: def.hp,
      maxHp: def.hp,
      speed: def.speed,
      atk: def.atk,
      range: def.range,
      ranged: !!def.ranged,
      elite: !!def.elite,
      boss: !!def.boss,
      scale: def.scale,
      score: def.score,
      atkCooldown: 0.7 + Math.random() * 0.9,
      windup: 0,
      windupType: null,
      windupMax: 0.7,
      hurtFlash: 0,
      stunTimer: 0,
      pose: def.sprite,
      poseTimer: 0,
    };
    state.enemies.push(e);
    return e;
  }

  function spawnSurroundingWave(centerX, centerY, count = 8) {
    const pool = ['shiyu', 'shiyu', 'tiger', 'pangolin', 'monkey', 'wugong', 'eagle', 'eagle'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 340 + Math.random() * 210;
      const ex = centerX + Math.cos(ang) * dist;
      const ey = centerY + Math.sin(ang) * (dist * 0.55);
      const t = pool[Math.floor(Math.random() * pool.length)];
      spawnEnemy(t, ex, ey);
    }
  }

  function triggerBanner(title, sub, dur = 2.6) {
    state.bannerText = title;
    state.bannerSub = sub;
    state.bannerTimer = dur;
  }

  function addFloatText(x, y, z, text, color = '#fff', size = 18) {
    state.floatingTexts.push({ x, y, z, text, color, size, life: 0.85, maxLife: 0.85 });
  }

  function addLightningBolt(x1, y1, x2, y2, color = '#e0f2fe', width = 3, life = 0.28) {
    const pts = [{ x: x1, y: y1 }];
    const segs = 7;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 44,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 28,
      });
    }
    pts.push({ x: x2, y: y2 });
    state.lightnings.push({ pts, color, width, life, maxLife: life });
  }

  // Hero Combat Actions
  function doJump() {
    if (!state || !state.running || state.paused || state.ended) return;
    const h = state.hero;
    if (h.ultActive) return;
    if (h.jumpsUsed < 2) {
      h.vz = h.jumpsUsed === 0 ? 570 : 530;
      h.jumpsUsed++;
      h.guarding = false;
      SFX.jump();
      if (h.jumpsUsed === 2) {
        state.effects.push({ type: 'ring', x: h.x, y: h.y, z: h.z, r: 16, maxR: 88, color: '#38bdf8', life: 0.3, maxLife: 0.3 });
        addFloatText(h.x, h.y, h.z + 95, '二段跳！', '#7dd3fc', 15);
      }
    }
  }

  function doLightAttack() {
    if (!state || !state.running || state.paused || state.ended) return;
    const h = state.hero;
    if (h.ultActive) return;
    if (h.actionTimer > 0.08 && h.action !== 'light') return;
    h.guarding = false;
    h.action = 'light';
    h.actionDuration = 0.30;
    h.actionTimer = 0.30;
    h.hitDealt = false;
    h.comboStep = Math.min(2, h.comboStep + 1);
    h.comboWindow = 0.9;
    SFX.slash();
    state.effects.push({
      type: 'arc',
      x: h.x + h.facing * 48,
      y: h.y,
      z: h.z + 55,
      facing: h.facing,
      r: 108,
      color: '#38bdf8',
      life: 0.2,
      maxLife: 0.2,
    });
  }

  function doHeavyAttack() {
    if (!state || !state.running || state.paused || state.ended) return;
    const h = state.hero;
    if (h.ultActive) return;
    if (h.actionTimer > 0.12 && h.action !== 'light') return;
    h.guarding = false;

    // Light -> Light -> Heavy triggers Combo Finisher!
    if (h.comboStep >= 2 && h.comboWindow > 0) {
      h.action = 'combo';
      h.actionDuration = 0.56;
      h.actionTimer = 0.56;
      h.hitDealt = false;
      h.comboStep = 0;
      h.comboWindow = 0;
      h.vx = h.facing * 260;
      state.shake = Math.max(state.shake, 10);
      SFX.combo();
      addFloatText(h.x, h.y, h.z + 130, '連續技・晶雷旋風斬！', '#fde047', 20);
      state.effects.push({
        type: 'ring',
        x: h.x,
        y: h.y,
        z: h.z + 30,
        r: 30,
        maxR: 225,
        color: '#34d399',
        life: 0.42,
        maxLife: 0.42,
      });
      for (let i = 0; i < 4; i++) {
        const ang = (Math.PI * 2 * i) / 4 + Math.random();
        addLightningBolt(h.x, h.y - h.z - 60, h.x + Math.cos(ang) * 180, h.y - h.z - 20 + Math.sin(ang) * 90, '#67e8f9', 3.5, 0.3);
      }
    } else {
      h.action = 'heavy';
      h.actionDuration = 0.46;
      h.actionTimer = 0.46;
      h.hitDealt = false;
      h.comboStep = 0;
      h.comboWindow = 0;
      SFX.heavy();
      state.shake = Math.max(state.shake, 6);
      // Fire piercing crystal sword-qi wave
      state.projectiles.push({
        fromHero: true,
        x: h.x + h.facing * 65,
        y: h.y,
        z: h.z + 50,
        vx: h.facing * 620,
        vy: 0,
        dmg: 54,
        radius: 56,
        color: '#38bdf8',
        life: 0.65,
        hitIds: new Set(),
      });
    }
  }

  function setGuard(on) {
    if (!state || !state.running || state.paused || state.ended) return;
    const h = state.hero;
    if (h.ultActive) return;
    if (on && !h.guarding) {
      h.guardStartTime = state.elapsed;
    }
    h.guarding = on;
  }

  function doHeal() {
    if (!state || !state.running || state.paused || state.ended) return;
    const h = state.hero;
    if (h.heals <= 0 || h.hp >= h.maxHp) {
      showToast(h.heals <= 0 ? '活力丹已用完' : '生命值已滿');
      return;
    }
    h.heals--;
    h.hp = Math.min(h.maxHp, h.hp + 340);
    SFX.heal();
    addFloatText(h.x, h.y, h.z + 115, '+340 活力丹', '#4ade80', 18);
    state.effects.push({ type: 'ring', x: h.x, y: h.y, z: h.z, r: 15, maxR: 110, color: '#34d399', life: 0.4, maxLife: 0.4 });
  }

  function doUltimate() {
    if (!state || !state.running || state.paused || state.ended) return;
    const h = state.hero;
    if (h.ultActive) return;
    if (h.musou < h.maxMusou) {
      showToast(`無雙氣槽尚未集滿（${Math.floor(h.musou)}%）`);
      return;
    }
    h.musou = 0;
    h.ultActive = true;
    h.ultTimer = 15.0; // Exact 15-second exclusive ultimate!
    h.ultTick = 0;
    h.ultFinisherDone = false;
    h.guarding = false;
    h.action = 'ult';
    state.shake = 18;
    state.screenFlash = 0.55;
    state.flashColor = '#bae6fd';
    SFX.thunder();
    triggerBanner('天晶劍訣・電閃雷轟', '引雷起勢・十五秒無雙連擊爆發！', 2.4);
    // Initial shockwave knocks nearby enemies back
    damageArea(h.x, h.y, 260, 65, true, 160);
    state.effects.push({ type: 'ring', x: h.x, y: h.y, z: 20, r: 25, maxR: 280, color: '#38bdf8', life: 0.55, maxLife: 0.55 });
  }

  function damageArea(cx, cy, radius, baseDmg, grantMusou = true, knockback = 95) {
    const h = state.hero;
    let hits = 0;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      const dx = e.x - cx;
      const dy = (e.y - cy) * 1.45;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius) {
        const dmg = Math.round(baseDmg * (0.92 + Math.random() * 0.16));
        e.hp -= dmg;
        e.hurtFlash = 0.16;
        e.stunTimer = Math.max(e.stunTimer, e.boss ? 0.18 : 0.35);
        const dir = dx >= 0 ? 1 : -1;
        e.vx = dir * (e.boss ? knockback * 0.28 : knockback);
        addFloatText(e.x, e.y, 85 + Math.random() * 25, `${dmg}`, baseDmg >= 70 ? '#fde047' : '#e0f2fe', baseDmg >= 70 ? 22 : 16);
        hits++;
        state.chain++;
        if (state.chain > state.maxChain) state.maxChain = state.chain;
        state.chainTimer = 3.2;
        if (grantMusou && !h.ultActive) {
          h.musou = Math.min(h.maxMusou, h.musou + (e.boss ? 2.8 : 2.2));
        }
        if (e.hp <= 0) {
          handleEnemyDeath(e);
        }
      }
    }
    if (hits > 0) {
      SFX.hit();
      if (baseDmg >= 70) state.hitStop = 0.045;
    }
    return hits;
  }

  function handleEnemyDeath(e) {
    state.koCount++;
    state.effects.push({ type: 'ring', x: e.x, y: e.y, z: 20, r: 10, maxR: e.boss ? 240 : 85, color: e.boss ? '#f59e0b' : '#38bdf8', life: 0.45, maxLife: 0.45 });
    if (e.elite) {
      triggerBanner(`${e.name} 擊破！`, '森羅主殿防線動搖！', 2.2);
      state.hero.musou = Math.min(100, state.hero.musou + 25);
    }
    if (e.boss) {
      state.ended = true;
      state.running = false;
      SFX.victory();
      showResultModal(true);
    }
  }

  function damageHero(amount, knockDir = 1) {
    const h = state.hero;
    if (h.ultActive || h.invulnTimer > 0 || state.ended) return;
    if (h.guarding) {
      const perfect = state.elapsed - h.guardStartTime < 0.28;
      const reduced = perfect ? 0 : Math.max(2, Math.round(amount * 0.2));
      h.hp = Math.max(1, h.hp - reduced);
      h.musou = Math.min(h.maxMusou, h.musou + (perfect ? 10 : 4));
      SFX.guard();
      addFloatText(h.x, h.y, h.z + 100, perfect ? '完美擋格！' : `擋格 -${reduced}`, '#7dd3fc', 17);
      state.effects.push({ type: 'ring', x: h.x + h.facing * 26, y: h.y, z: h.z + 55, r: 14, maxR: 72, color: '#7dd3fc', life: 0.25, maxLife: 0.25 });
      return;
    }
    h.hp = Math.max(0, h.hp - amount);
    h.hurtFlash = 0.22;
    h.invulnTimer = 0.35;
    h.vx = knockDir * 150;
    state.shake = Math.max(state.shake, 7);
    SFX.hit();
    addFloatText(h.x, h.y, h.z + 105, `-${amount}`, '#f87171', 19);
    if (h.hp <= 0) {
      state.ended = true;
      state.running = false;
      showResultModal(false);
    }
  }

  // 15-Second Exclusive Ultimate Update: 《天晶劍訣・電閃雷轟》
  function updateUltimate(dt) {
    const h = state.hero;
    h.ultTimer -= dt;
    h.ultTick += dt;
    const elapsedUlt = 15.0 - h.ultTimer; // 0.0 -> 15.0

    let phaseLabel = '引雷起勢';
    if (elapsedUlt < 1.5) {
      // Phase 1: 0.0s - 1.5s 引雷起勢
      phaseLabel = '引雷起勢';
      h.action = 'ult';
      if (h.ultTick >= 0.22) {
        h.ultTick = 0;
        const ang = Math.random() * Math.PI * 2;
        addLightningBolt(h.x, h.y - 160, h.x + Math.cos(ang) * 140, h.y + Math.sin(ang) * 65, '#67e8f9', 3.5, 0.25);
      }
    } else if (elapsedUlt < 6.0) {
      // Phase 2: 1.5s - 6.0s 電閃疾斬 (High-speed dash slashes across enemies)
      phaseLabel = '電閃疾斬';
      h.action = 'combo';
      if (h.ultTick >= 0.38) {
        h.ultTick = 0;
        const alive = state.enemies.filter((e) => e.hp > 0 && Math.abs(e.x - h.x) < 620);
        const prevX = h.x;
        const prevY = h.y;
        if (alive.length > 0) {
          const target = alive[Math.floor(Math.random() * alive.length)];
          h.facing = target.x >= h.x ? 1 : -1;
          h.x = Math.max(90, Math.min(WORLD_W - 90, target.x - h.facing * 46));
          h.y = Math.max(PLAY_Y_MIN + 20, Math.min(PLAY_Y_MAX - 20, target.y));
        } else {
          h.x = Math.max(120, Math.min(WORLD_W - 120, h.x + (Math.random() - 0.5) * 260));
        }
        h.afterimages.push({ x: prevX, y: prevY, z: h.z, facing: h.facing, sprite: 'hero_combo', life: 0.35, maxLife: 0.35 });
        addLightningBolt(prevX, prevY - 60, h.x, h.y - 60, '#38bdf8', 5, 0.35);
        SFX.slash();
        state.shake = Math.max(state.shake, 7);
        damageArea(h.x, h.y, 175, 48, false, 65);
        state.effects.push({ type: 'arc', x: h.x + h.facing * 45, y: h.y, z: 55, facing: h.facing, r: 125, color: '#67e8f9', life: 0.24, maxLife: 0.24 });
      }
    } else if (elapsedUlt < 11.5) {
      // Phase 3: 6.0s - 11.5s 萬雷轟頂 (Continuous thunder pillars across battlefield)
      phaseLabel = '萬雷轟頂';
      h.action = 'ult';
      h.z = Math.min(55, h.z + 180 * dt);
      if (h.ultTick >= 0.36) {
        h.ultTick = 0;
        SFX.thunder();
        state.shake = Math.max(state.shake, 9);
        const strikes = 3;
        for (let i = 0; i < strikes; i++) {
          const alive = state.enemies.filter((e) => e.hp > 0 && Math.abs(e.x - h.x) < 580);
          let tx, ty;
          if (alive.length > 0 && i < 2) {
            const t = alive[Math.floor(Math.random() * alive.length)];
            tx = t.x + (Math.random() - 0.5) * 40;
            ty = t.y + (Math.random() - 0.5) * 25;
          } else {
            tx = h.x + (Math.random() - 0.5) * 620;
            ty = Math.max(PLAY_Y_MIN + 20, Math.min(PLAY_Y_MAX - 20, h.y + (Math.random() - 0.5) * 320));
          }
          addLightningBolt(tx + (Math.random() - 0.5) * 40, ty - 420, tx, ty, '#e0f2fe', 6, 0.34);
          state.effects.push({ type: 'ring', x: tx, y: ty, z: 0, r: 18, maxR: 130, color: '#34d399', life: 0.36, maxLife: 0.36 });
          damageArea(tx, ty, 135, 42, false, 40);
        }
      }
    } else {
      // Phase 4: 11.5s - 15.0s 雷霆終結 (Giant Tianjing Sky Cleave Finisher!)
      phaseLabel = '雷霆終結';
      if (elapsedUlt < 13.7) {
        h.action = 'ult';
        h.z = Math.min(130, h.z + 240 * dt);
        if (h.ultTick >= 0.2) {
          h.ultTick = 0;
          addLightningBolt(h.x, h.y - h.z - 280, h.x, h.y - h.z - 40, '#34d399', 7, 0.22);
        }
      } else {
        h.action = 'heavy';
        h.z = Math.max(0, h.z - 900 * dt);
        if (!h.ultFinisherDone && h.z <= 5) {
          h.ultFinisherDone = true;
          SFX.thunder();
          SFX.combo();
          state.shake = 26;
          state.screenFlash = 0.85;
          state.flashColor = '#e0f2fe';
          triggerBanner('雷霆萬鈞！', '天晶劍訣・電閃雷轟終結！', 1.6);
          damageArea(h.x, h.y, 480, 220, false, 260);
          state.effects.push({ type: 'ring', x: h.x, y: h.y, z: 10, r: 30, maxR: 500, color: '#38bdf8', life: 0.75, maxLife: 0.75 });
          state.effects.push({ type: 'ring', x: h.x, y: h.y, z: 10, r: 20, maxR: 380, color: '#34d399', life: 0.65, maxLife: 0.65 });
          for (let i = 0; i < 8; i++) {
            const ang = (Math.PI * 2 * i) / 8;
            addLightningBolt(h.x, h.y - 30, h.x + Math.cos(ang) * 420, h.y + Math.sin(ang) * 200, '#e0f2fe', 5, 0.5);
          }
        }
      }
    }

    ui.ultTimerBanner.textContent = `⚡ 電閃雷轟｜${phaseLabel} ${Math.max(0, h.ultTimer).toFixed(1)}s`;
    if (h.ultTimer <= 0) {
      h.ultActive = false;
      h.ultTimer = 0;
      h.z = 0;
      h.action = 'idle';
      ui.ultTimerBanner.classList.remove('active');
    } else {
      ui.ultTimerBanner.classList.add('active');
    }
  }

  // Main Simulation Step
  function update(dt) {
    if (!state || !state.running || state.paused || state.ended) return;

    if (state.hitStop > 0) {
      state.hitStop -= dt;
      return;
    }

    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 36 * dt);
    if (state.screenFlash > 0) state.screenFlash = Math.max(0, state.screenFlash - 1.8 * dt);
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.chainTimer > 0) {
      state.chainTimer -= dt;
      if (state.chainTimer <= 0) state.chain = 0;
    }

    const h = state.hero;
    if (h.invulnTimer > 0) h.invulnTimer -= dt;
    if (h.hurtFlash > 0) h.hurtFlash -= dt;
    if (h.comboWindow > 0) {
      h.comboWindow -= dt;
      if (h.comboWindow <= 0) h.comboStep = 0;
    }

    // Update Hero
    if (h.ultActive) {
      updateUltimate(dt);
    } else {
      const inp = getMoveInput();
      if (h.actionTimer > 0) {
        h.actionTimer -= dt;
        // Deal melee hit mid-swing
        if (!h.hitDealt && h.actionTimer <= h.actionDuration * 0.58) {
          h.hitDealt = true;
          if (h.action === 'light') {
            damageArea(h.x + h.facing * 72, h.y, 125, 34, true, 70);
          } else if (h.action === 'heavy') {
            damageArea(h.x + h.facing * 85, h.y, 145, 62, true, 145);
          } else if (h.action === 'combo') {
            damageArea(h.x, h.y, 230, 96, true, 210);
          }
        }
        if (h.actionTimer <= 0) h.action = 'idle';
      }

      const canMove = !h.guarding && (h.actionTimer <= 0 || h.z > 0);
      if (canMove && inp.mag > 0.12) {
        h.moveHoldTime += dt;
        h.sprinting = h.moveHoldTime >= 0.62;
        const speed = h.sprinting ? 415 : 250;
        h.vx = inp.dx * speed;
        h.vy = inp.dy * (speed * 0.72);
        if (Math.abs(inp.dx) > 0.08) h.facing = inp.dx > 0 ? 1 : -1;
        if (h.actionTimer <= 0) h.action = 'run';
        if (h.sprinting && Math.random() < 0.35) {
          h.afterimages.push({ x: h.x, y: h.y, z: h.z, facing: h.facing, sprite: h.z > 0 ? 'hero_jump' : 'hero_run', life: 0.22, maxLife: 0.22 });
        }
      } else {
        h.moveHoldTime = 0;
        h.sprinting = false;
        h.vx *= Math.pow(0.002, dt);
        h.vy *= Math.pow(0.002, dt);
        if (h.actionTimer <= 0) h.action = h.guarding ? 'guard' : 'idle';
      }

      // Vertical Jump Physics
      if (h.z > 0 || h.vz !== 0) {
        h.z += h.vz * dt;
        h.vz -= 1550 * dt;
        if (h.z <= 0) {
          h.z = 0;
          h.vz = 0;
          h.jumpsUsed = 0;
        }
      }

      h.x = Math.max(70, Math.min(WORLD_W - 70, h.x + h.vx * dt));
      h.y = Math.max(PLAY_Y_MIN, Math.min(PLAY_Y_MAX, h.y + h.vy * dt));
    }

    // Afterimages decay
    h.afterimages = h.afterimages.filter((a) => {
      a.life -= dt;
      return a.life > 0;
    });

    // Zone Progression & Spawning
    const aliveNormal = state.enemies.filter((e) => e.hp > 0 && !e.boss && !e.elite).length;
    state.waveTimer -= dt;
    if (state.waveTimer <= 0 && aliveNormal < 12 && !state.ended) {
      state.waveTimer = 5.5;
      spawnSurroundingWave(h.x, h.y, 5);
    }

    if (!state.elitesSpawned && h.x >= 960) {
      state.elitesSpawned = true;
      state.zoneUnlocked = 2;
      spawnEnemy('xi', 1460, 620);
      spawnEnemy('nu', 1520, 840);
      spawnSurroundingWave(1450, 740, 6);
      triggerBanner('左右護法現身！', '擊破「喜無常」與「怒無常」，殺向森羅主殿！', 3.0);
    }

    if (!state.bossSpawned && h.x >= 1860) {
      state.bossSpawned = true;
      state.zoneUnlocked = 3;
      spawnEnemy('boss', 2420, 730);
      spawnSurroundingWave(2320, 730, 5);
      SFX.thunder();
      state.shake = 14;
      triggerBanner('BOSS 戰｜凶閻王降臨', '天地盟大尊使現身森羅主殿！擊倒他以獲得勝利！', 3.4);
    }

    // Update Enemies & Boss AI
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (e.hurtFlash > 0) e.hurtFlash -= dt;
      if (e.poseTimer > 0) {
        e.poseTimer -= dt;
        if (e.poseTimer <= 0 && e.boss) e.pose = 'boss_idle';
      }
      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.x = Math.max(70, Math.min(WORLD_W - 70, e.x + e.vx * dt));
        e.vx *= Math.pow(0.01, dt);
        continue;
      }

      const dx = h.x - e.x;
      const dy = h.y - e.y;
      const dist = Math.hypot(dx, dy * 1.3);
      e.facing = dx >= 0 ? 1 : -1;

      if (e.windup > 0) {
        e.windup -= dt;
        if (e.windup <= 0) {
          // Execute telegraphed attack!
          if (e.boss) {
            if (e.windupType === 'slam') {
              e.pose = 'boss_slam';
              e.poseTimer = 0.55;
              SFX.thunder();
              state.shake = Math.max(state.shake, 12);
              state.effects.push({ type: 'ring', x: e.x, y: e.y, z: 0, r: 20, maxR: 220, color: '#ef4444', life: 0.45, maxLife: 0.45 });
              if (dist < 215 && h.z < 45) damageHero(e.atk + 14, e.facing);
            } else if (e.windupType === 'ult') {
              e.pose = 'boss_ult';
              e.poseTimer = 0.75;
              SFX.thunder();
              state.shake = Math.max(state.shake, 16);
              state.effects.push({ type: 'ring', x: e.x, y: e.y, z: 0, r: 25, maxR: 310, color: '#f97316', life: 0.55, maxLife: 0.55 });
              if (dist < 300 && h.z < 75) damageHero(e.atk + 22, e.facing);
            } else {
              e.pose = 'boss_sweep';
              e.poseTimer = 0.45;
              SFX.heavy();
              if (dist < 155 && h.z < 50) damageHero(e.atk, e.facing);
            }
            e.atkCooldown = 1.65;
          } else if (e.ranged) {
            // Eagle Demon fires feather blade projectile
            const ang = Math.atan2(dy, dx);
            state.projectiles.push({
              fromHero: false,
              x: e.x + e.facing * 26,
              y: e.y,
              z: 65,
              vx: Math.cos(ang) * 390,
              vy: Math.sin(ang) * 260,
              dmg: e.atk,
              radius: 26,
              color: '#fbbf24',
              life: 2.2,
              hitIds: new Set(),
            });
            e.atkCooldown = 2.1;
          } else {
            if (dist < e.range + 28 && h.z < 45) damageHero(e.atk, e.facing);
            e.atkCooldown = e.elite ? 1.35 : 1.5 + Math.random() * 0.5;
          }
          e.windupType = null;
        }
        continue;
      }

      e.atkCooldown -= dt;
      // Move towards hero (ranged keeps distance)
      const desiredDist = e.ranged ? 280 : e.range * 0.82;
      if (dist > desiredDist) {
        const ang = Math.atan2(dy, dx);
        e.x += Math.cos(ang) * e.speed * dt;
        e.y += Math.sin(ang) * (e.speed * 0.72) * dt;
      } else if (e.ranged && dist < 170) {
        const ang = Math.atan2(dy, dx);
        e.x -= Math.cos(ang) * e.speed * 0.8 * dt;
      }

      // Soft separation between enemies so hordes fan out cleanly
      for (const other of state.enemies) {
        if (other === e || other.hp <= 0) continue;
        const sx = e.x - other.x;
        const sy = e.y - other.y;
        const sd = Math.hypot(sx, sy);
        if (sd > 0.1 && sd < 44) {
          e.x += (sx / sd) * 45 * dt;
          e.y += (sy / sd) * 32 * dt;
        }
      }

      e.x = Math.max(70, Math.min(WORLD_W - 70, e.x));
      e.y = Math.max(PLAY_Y_MIN, Math.min(PLAY_Y_MAX, e.y));

      if (e.atkCooldown <= 0 && dist <= e.range + 30) {
        if (e.boss) {
          const roll = Math.random();
          e.windupType = roll < 0.35 ? 'slam' : roll < 0.58 ? 'ult' : 'sweep';
          e.windupMax = e.windupType === 'ult' ? 1.05 : e.windupType === 'slam' ? 0.85 : 0.55;
          e.windup = e.windupMax;
        } else {
          e.windupType = 'normal';
          e.windupMax = e.ranged ? 0.55 : 0.45;
          e.windup = e.windupMax;
        }
      }
    }

    // Cleanup dead enemies
    state.enemies = state.enemies.filter((e) => e.hp > 0);

    // Update Projectiles
    for (const p of state.projectiles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.fromHero) {
        for (const e of state.enemies) {
          if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
          if (Math.hypot(e.x - p.x, (e.y - p.y) * 1.4) < p.radius + 36) {
            p.hitIds.add(e.id);
            e.hp -= p.dmg;
            e.hurtFlash = 0.16;
            e.stunTimer = 0.25;
            state.chain++;
            if (state.chain > state.maxChain) state.maxChain = state.chain;
            state.chainTimer = 3.2;
            h.musou = Math.min(h.maxMusou, h.musou + 2.5);
            addFloatText(e.x, e.y, 90, `${p.dmg}`, '#38bdf8', 18);
            SFX.hit();
            if (e.hp <= 0) handleEnemyDeath(e);
          }
        }
      } else {
        if (Math.hypot(h.x - p.x, (h.y - p.y) * 1.4) < p.radius + 32 && h.z < 55) {
          if (h.guarding && !h.ultActive) {
            // Reflect projectile back!
            p.fromHero = true;
            p.vx = -p.vx * 1.4;
            p.vy = -p.vy * 1.4;
            p.dmg = 55;
            p.color = '#38bdf8';
            p.life = 1.2;
            h.musou = Math.min(h.maxMusou, h.musou + 10);
            SFX.guard();
            addFloatText(h.x, h.y, h.z + 105, '羽刃反彈！', '#7dd3fc', 17);
          } else {
            damageHero(p.dmg, p.vx >= 0 ? 1 : -1);
            p.life = 0;
          }
        }
      }
    }
    state.projectiles = state.projectiles.filter((p) => p.life > 0);

    // Effects, Lightnings, Floating Texts, Mist
    state.effects = state.effects.filter((ef) => { ef.life -= dt; return ef.life > 0; });
    state.lightnings = state.lightnings.filter((l) => { l.life -= dt; return l.life > 0; });
    state.floatingTexts = state.floatingTexts.filter((ft) => { ft.life -= dt; ft.z += 38 * dt; return ft.life > 0; });
    for (const m of state.mist) {
      m.x += m.vx * dt;
      if (m.x > WORLD_W + m.r) m.x = -m.r;
    }

    // Smooth Camera Follow
    const viewW = canvas.width / (window.devicePixelRatio || 1);
    const viewH = canvas.height / (window.devicePixelRatio || 1);
    const targetCamX = Math.max(0, Math.min(WORLD_W - viewW, h.x - viewW * 0.45));
    const targetCamY = Math.max(0, Math.min(WORLD_H - viewH, h.y - viewH * 0.56));
    state.camX += (targetCamX - state.camX) * Math.min(1, 7 * dt);
    state.camY += (targetCamY - state.camY) * Math.min(1, 7 * dt);

    updateHUD();
  }

  function updateHUD() {
    const h = state.hero;
    const hpPct = Math.max(0, (h.hp / h.maxHp) * 100);
    ui.hpFill.style.width = `${hpPct}%`;
    ui.hpFill.classList.toggle('low', hpPct < 28);

    const mPct = Math.max(0, (h.musou / h.maxMusou) * 100);
    ui.musouFill.style.width = `${mPct}%`;
    const ready = h.musou >= h.maxMusou && !h.ultActive;
    ui.musouFill.classList.toggle('ready', ready);
    ui.btnUlt.classList.toggle('ready', ready);

    ui.chainNum.textContent = state.chain;
    ui.koNum.textContent = state.koCount;
    ui.healCount.textContent = `×${h.heals}`;
    ui.sprintPill.classList.toggle('active', h.sprinting && !h.ultActive);

    // Boss or nearest Elite HP bar
    const boss = state.enemies.find((e) => e.boss) || state.enemies.find((e) => e.elite && Math.abs(e.x - h.x) < 620);
    if (boss) {
      ui.bossBarWrap.classList.add('active');
      ui.bossNameText.textContent = boss.name;
      const bp = Math.max(0, Math.ceil((boss.hp / boss.maxHp) * 100));
      ui.bossHpText.textContent = `${bp}%`;
      ui.bossHpFill.style.width = `${bp}%`;
    } else {
      ui.bossBarWrap.classList.remove('active');
    }

    // Dynamic Mission Guidance
    if (!state.elitesSpawned) {
      ui.missionTitle.textContent = '任務一：突破森羅前哨';
      ui.missionDesc.textContent = '往右方推進至吊橋，擊退四方妖兵';
    } else if (!state.bossSpawned) {
      const elitesLeft = state.enemies.filter((e) => e.elite).length;
      ui.missionTitle.textContent = elitesLeft > 0 ? '任務二：擊破左右護法' : '任務二：殺入森羅主殿';
      ui.missionDesc.textContent = elitesLeft > 0 ? `擊敗喜無常／怒無常（餘 ${elitesLeft} 人）` : '繼續向右深入森羅主殿迎戰 Boss';
    } else {
      ui.missionTitle.textContent = '最終任務：決戰凶閻王';
      ui.missionDesc.textContent = '善用連續技與 15 秒《電閃雷轟》擊倒 Boss！';
    }
  }

  // Render Battlefield, Sprites, Weapon, VFX, Minimap
  function render() {
    if (!state) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Screen Shake
    const sx = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const sy = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    ctx.translate(sx, sy);

    // 1. Subterranean Cavern Backdrop (Parallax stage_senluo.jpg at horizon)
    ctx.fillStyle = '#09111b';
    ctx.fillRect(0, 0, W, H);

    const bgImg = IMG.stage_senluo;
    if (bgImg && bgImg.complete && bgImg.naturalWidth) {
      const parallaxX = -state.camX * 0.22;
      const bgH = Math.max(H * 0.56, 320);
      const bgW = bgH * (bgImg.naturalWidth / bgImg.naturalHeight);
      for (let bx = parallaxX % bgW - bgW; bx < W + bgW; bx += bgW) {
        ctx.drawImage(bgImg, bx, -state.camY * 0.12, bgW, bgH);
      }
      // Atmospheric blend into battle floor
      const fadeGrad = ctx.createLinearGradient(0, bgH * 0.45, 0, bgH);
      fadeGrad.addColorStop(0, 'rgba(8, 17, 26, 0.05)');
      fadeGrad.addColorStop(1, 'rgba(11, 24, 34, 0.96)');
      ctx.fillStyle = fadeGrad;
      ctx.fillRect(0, bgH * 0.45, W, bgH * 0.6);
    }

    // World Space Camera Transform
    ctx.save();
    ctx.translate(-state.camX, -state.camY);

    // 2. 45-Degree Oblique Playable Battlefield Floor ("森羅絕域")
    drawBattlefieldFloor();

    // 3. Boss Red Ground Warning Telegraphs
    for (const e of state.enemies) {
      if (e.windup > 0 && e.boss) {
        const pct = 1 - e.windup / e.windupMax;
        const rad = e.windupType === 'ult' ? 300 : e.windupType === 'slam' ? 215 : 155;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.scale(1, 0.52);
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + pct * 0.24})`;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(252, 165, 165, 0.85)';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, rad * pct, 0, Math.PI * 2);
        ctx.strokeStyle = '#fde047';
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Ultimate Darkened Dramatic Overlay
    if (state.hero.ultActive) {
      ctx.fillStyle = 'rgba(3, 12, 26, 0.46)';
      ctx.fillRect(state.camX - 40, state.camY - 40, W + 80, H + 80);
    }

    // 5. Depth-Sorted Entities (Y-sorting for crisp 2.5D perspective!)
    const drawList = [];
    for (const a of state.hero.afterimages) {
      drawList.push({ y: a.y - 1, draw: () => drawAfterimage(a) });
    }
    for (const e of state.enemies) {
      drawList.push({ y: e.y, draw: () => drawEnemy(e) });
    }
    drawList.push({ y: state.hero.y, draw: () => drawHero(state.hero) });
    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // 6. Projectiles, VFX Rings, Slash Arcs, Lightning Bolts
    drawProjectiles();
    drawEffects();
    drawLightnings();
    drawFloatingTexts();

    ctx.restore(); // exit world space

    // 7. Giant Screen-Wide Calligraphy Banner (Ultimate / Boss / Mission)
    if (state.bannerTimer > 0) {
      const alpha = Math.min(1, state.bannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(6, 12, 24, 0.72)';
      ctx.fillRect(0, H * 0.36, W, 94);
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.36); ctx.lineTo(W, H * 0.36);
      ctx.moveTo(0, H * 0.36 + 94); ctx.lineTo(W, H * 0.36 + 94);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '900 34px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16;
      ctx.fillText(state.bannerText, W / 2, H * 0.36 + 46);
      ctx.shadowBlur = 0;
      ctx.font = '700 15px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#bae6fd';
      ctx.fillText(state.bannerSub, W / 2, H * 0.36 + 76);
      ctx.restore();
    }

    // 8. Screen Flash
    if (state.screenFlash > 0) {
      ctx.fillStyle = state.flashColor;
      ctx.globalAlpha = state.screenFlash * 0.55;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
    drawMinimap();
  }

  function drawBattlefieldFloor() {
    // Subterranean glowing turquoise river under bridge area (x: 920..1460)
    const floorGrad = ctx.createLinearGradient(0, PLAY_Y_MIN - 40, 0, WORLD_H);
    floorGrad.addColorStop(0, '#13242c');
    floorGrad.addColorStop(0.5, '#1a272f');
    floorGrad.addColorStop(1, '#0e171f');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, PLAY_Y_MIN - 30, WORLD_W, WORLD_H - PLAY_Y_MIN + 60);

    // River chasm at Zone 2 bridge
    const riverGrad = ctx.createLinearGradient(960, PLAY_Y_MIN, 1340, PLAY_Y_MAX);
    riverGrad.addColorStop(0, '#0c4a4e');
    riverGrad.addColorStop(0.5, '#14b8a6');
    riverGrad.addColorStop(1, '#083344');
    ctx.fillStyle = riverGrad;
    ctx.fillRect(960, PLAY_Y_MIN - 30, 380, PLAY_Y_MAX - PLAY_Y_MIN + 140);

    // Sturdy wide ancient wooden & iron suspension bridge spanning river
    ctx.fillStyle = '#47301e';
    ctx.fillRect(940, 480, 420, 520);
    ctx.strokeStyle = '#78502e';
    ctx.lineWidth = 3;
    for (let bx = 955; bx < 1355; bx += 26) {
      ctx.beginPath();
      ctx.moveTo(bx, 480);
      ctx.lineTo(bx, 1000);
      ctx.stroke();
    }
    ctx.fillStyle = '#92623a';
    ctx.fillRect(940, 474, 420, 12);
    ctx.fillRect(940, 996, 420, 12);

    // Carved ancient stone tile perspective grid on courtyards
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1.5;
    for (let y = PLAY_Y_MIN; y <= PLAY_Y_MAX; y += 80) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(950, y);
      ctx.moveTo(1350, y);
      ctx.lineTo(WORLD_W - 40, y);
      ctx.stroke();
    }
    for (let x = 80; x < WORLD_W; x += 140) {
      if (x > 940 && x < 1360) continue;
      ctx.beginPath();
      ctx.moveTo(x, PLAY_Y_MIN);
      ctx.lineTo(x - 50, PLAY_Y_MAX);
      ctx.stroke();
    }

    // Boss Arena Runic Circle in Zone 3 (森羅主殿)
    ctx.save();
    ctx.translate(2320, 740);
    ctx.scale(1, 0.55);
    ctx.beginPath();
    ctx.arc(0, 0, 320, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.32)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 230, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // Subtle glowing turquoise cavern mist
    for (const m of state.mist) {
      const mg = ctx.createRadialGradient(m.x, m.y, 10, m.x, m.y, m.r);
      mg.addColorStop(0, `rgba(45, 212, 191, ${m.alpha})`);
      mg.addColorStop(1, 'rgba(45, 212, 191, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHero(h) {
    // Ground Shadow
    const shadowScale = Math.max(0.45, 1 - h.z / 260);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(h.x, h.y + 4, 42 * shadowScale, 15 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Select sprite matching current state
    let key = 'hero_idle';
    if (h.ultActive) key = h.action === 'combo' ? 'hero_combo' : h.action === 'heavy' ? 'hero_heavy' : 'hero_ult';
    else if (h.action === 'light') key = 'hero_light';
    else if (h.action === 'heavy') key = 'hero_heavy';
    else if (h.action === 'combo') key = 'hero_combo';
    else if (h.guarding) key = 'hero_guard';
    else if (h.z > 6) key = 'hero_jump';
    else if (h.action === 'run') key = 'hero_run';

    const im = IMG[key] || IMG.hero_idle;
    const drawH = 156;
    const drawW = im && im.naturalHeight ? drawH * (im.naturalWidth / im.naturalHeight) : 90;

    ctx.save();
    ctx.translate(h.x, h.y - h.z);
    if (h.action === 'run' && h.z <= 0) {
      const bob = Math.abs(Math.sin(state.elapsed * (h.sprinting ? 18 : 11))) * 7;
      ctx.translate(0, -bob);
    }
    ctx.scale(h.facing, 1);

    if (h.hurtFlash > 0) {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 16;
    } else if (h.ultActive) {
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 22;
    }

    if (im && im.complete && im.naturalWidth) {
      ctx.drawImage(im, -drawW / 2, -drawH, drawW, drawH);
    }
    ctx.shadowBlur = 0;

    // Attach 神兵「天晶」 firmly to Nangong Wentian's exact fist coordinates with dynamic swing & blade trails!
    const sw = IMG.weapon_tianjing;
    if (sw && sw.complete && sw.naturalWidth) {
      ctx.save();
      const deg = (d) => (d * Math.PI) / 180;
      const easeOut = (t) => 1 - Math.pow(1 - t, 2.4);
      let sx = 28, sy = -82, rot = deg(32), swH = 168;
      let swingTrail = null; // { startAngle, endAngle, color, radius }

      if (key === 'hero_run') {
        const sway = Math.sin(state.elapsed * (h.sprinting ? 18 : 11)) * 8;
        sx = 38; sy = -110; rot = deg(78 + sway); swH = 168;
      } else if (key === 'hero_jump') {
        sx = 42; sy = -104; rot = deg(48); swH = 170;
      } else if (key === 'hero_guard') {
        sx = 18; sy = -132; rot = deg(-26); swH = 172;
      } else if (key === 'hero_light') {
        const p = easeOut(1 - Math.max(0, h.actionTimer / Math.max(0.01, h.actionDuration)));
        sx = 44; sy = -120; swH = 180;
        if (h.comboStep === 2) {
          // 2nd hit: upward reverse slash
          rot = deg(128 - p * 165);
          swingTrail = { start: deg(128 - 90), end: rot - deg(90), ccw: true, color: '#34d399', r: 138 };
        } else {
          // 1st hit: downward diagonal cleave
          rot = deg(-58 + p * 176);
          swingTrail = { start: deg(-58 - 90), end: rot - deg(90), ccw: false, color: '#38bdf8', r: 138 };
        }
      } else if (key === 'hero_heavy') {
        const p = easeOut(1 - Math.max(0, h.actionTimer / Math.max(0.01, h.actionDuration)));
        sx = 36; sy = -80; swH = h.ultActive ? 245 : 188;
        rot = deg(-88 + p * 214);
        swingTrail = { start: deg(-88 - 90), end: rot - deg(90), ccw: false, color: '#7dd3fc', r: swH * 0.8 };
      } else if (key === 'hero_combo') {
        const p = 1 - Math.max(0, h.actionTimer / Math.max(0.01, h.actionDuration));
        sx = 54; sy = -84; swH = 192;
        rot = deg(p * 720);
        swingTrail = { start: rot - deg(210), end: rot - deg(90), ccw: false, color: '#34d399', r: 155 };
      } else if (key === 'hero_ult') {
        const pulse = Math.sin(state.elapsed * 18) * 5;
        sx = 38; sy = -124; rot = deg(10 + pulse);
        swH = (15.0 - h.ultTimer) > 11.5 ? 245 : 196;
      }

      ctx.translate(sx, sy);

      // Draw luminous sword-blade slash smear directly attached to the swinging Tianjing blade!
      if (swingTrail) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, swingTrail.r, swingTrail.start, swingTrail.end, swingTrail.ccw);
        ctx.strokeStyle = swingTrail.color;
        ctx.lineWidth = 22;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.55;
        ctx.shadowColor = swingTrail.color;
        ctx.shadowBlur = 20;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, swingTrail.r - 4, swingTrail.start, swingTrail.end, swingTrail.ccw);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 7;
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(rot);
      const swW = swH * (sw.naturalWidth / sw.naturalHeight);
      ctx.shadowColor = h.ultActive ? '#34d399' : '#38bdf8';
      ctx.shadowBlur = h.ultActive ? 22 : 12;
      // Pivot right at the sword's hilt/grip (84% down from tip)
      ctx.drawImage(sw, -swW / 2, -swH * 0.84, swW, swH);
      ctx.restore();
    }

    // Guard Crystal Barrier
    if (h.guarding) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.9)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(16, -78, 62, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawAfterimage(a) {
    const im = IMG[a.sprite] || IMG.hero_run;
    if (!im || !im.complete || !im.naturalWidth) return;
    const drawH = 156;
    const drawW = drawH * (im.naturalWidth / im.naturalHeight);
    ctx.save();
    ctx.globalAlpha = (a.life / a.maxLife) * 0.45;
    ctx.translate(a.x, a.y - a.z);
    ctx.scale(a.facing, 1);
    ctx.filter = 'hue-rotate(170deg) brightness(1.4)';
    ctx.drawImage(im, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  }

  function drawEnemy(e) {
    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 4, 38 * e.scale, 13 * e.scale, 0, 0, Math.PI * 2);
    ctx.fill();

    const im = IMG[e.pose] || IMG[e.sprite];
    const drawH = 148 * e.scale;
    const drawW = im && im.naturalHeight ? drawH * (im.naturalWidth / im.naturalHeight) : 86 * e.scale;

    ctx.save();
    ctx.translate(e.x, e.y - e.z);
    if (e.stunTimer <= 0 && e.windup <= 0) {
      const bob = Math.abs(Math.sin(state.elapsed * 8 + e.x * 0.02)) * 4;
      ctx.translate(0, -bob);
    }
    ctx.scale(e.facing, 1);
    if (e.hurtFlash > 0) ctx.filter = 'brightness(2.1) saturate(0.2)';
    else if (e.windup > 0) ctx.filter = 'drop-shadow(0 0 10px rgba(239,68,68,0.9))';
    if (im && im.complete && im.naturalWidth) {
      ctx.drawImage(im, -drawW / 2, -drawH, drawW, drawH);
    }
    ctx.restore();

    // Overhead HP Bar (Dynasty Warriors style!)
    const barW = e.boss ? 110 : e.elite ? 74 : 46;
    const barH = e.boss ? 7 : 5;
    const by = e.y - drawH - 14;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(e.x - barW / 2 - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = e.boss ? '#f97316' : e.elite ? '#fbbf24' : '#ef4444';
    ctx.fillRect(e.x - barW / 2, by, barW * Math.max(0, e.hp / e.maxHp), barH);

    if (e.elite || e.boss) {
      ctx.font = '700 11px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = e.boss ? '#fca5a5' : '#fde68a';
      ctx.fillText(e.name, e.x, by - 4);
    }
  }

  function drawProjectiles() {
    for (const p of state.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y - p.z);
      if (p.fromHero) {
        // Glowing crescent crystal sword wave
        ctx.scale(p.vx >= 0 ? 1 : -1, 1);
        ctx.strokeStyle = '#e0f2fe';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 16;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(-18, 0, 48, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      } else {
        // Eagle feather projectile
        const ang = Math.atan2(p.vy, p.vx);
        ctx.rotate(ang);
        ctx.fillStyle = p.color;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(-14, -6);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawEffects() {
    for (const ef of state.effects) {
      const t = 1 - ef.life / ef.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      if (ef.type === 'ring') {
        const r = ef.r + (ef.maxR - ef.r) * t;
        ctx.translate(ef.x, ef.y - ef.z);
        ctx.scale(1, 0.52);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 6 * (1 - t * 0.6);
        ctx.shadowColor = ef.color;
        ctx.shadowBlur = 14;
        ctx.stroke();
      } else if (ef.type === 'arc') {
        ctx.translate(ef.x, ef.y - ef.z);
        ctx.scale(ef.facing, 0.68);
        ctx.beginPath();
        ctx.arc(0, 0, ef.r, -Math.PI * 0.55, Math.PI * 0.48);
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 12 * (1 - t * 0.5);
        ctx.shadowColor = '#bae6fd';
        ctx.shadowBlur = 16;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawLightnings() {
    for (const l of state.lightnings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, l.life / l.maxLife);
      ctx.strokeStyle = l.color;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
      ctx.lineWidth = l.width;
      ctx.beginPath();
      l.pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawFloatingTexts() {
    ctx.save();
    ctx.textAlign = 'center';
    for (const ft of state.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `900 ${ft.size}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = ft.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y - ft.z);
      ctx.fillText(ft.text, ft.x, ft.y - ft.z);
    }
    ctx.restore();
  }

  function drawMinimap() {
    const mw = miniCanvas.width;
    const mh = miniCanvas.height;
    miniCtx.clearRect(0, 0, mw, mh);

    // Circular clip
    miniCtx.save();
    miniCtx.beginPath();
    miniCtx.arc(mw / 2, mh / 2, mw / 2 - 2, 0, Math.PI * 2);
    miniCtx.clip();

    miniCtx.fillStyle = '#071522';
    miniCtx.fillRect(0, 0, mw, mh);

    // Draw river band & Boss hall marker
    const mapX = (wx) => 12 + (wx / WORLD_W) * (mw - 24);
    const mapY = (wy) => 22 + ((wy - PLAY_Y_MIN) / (PLAY_Y_MAX - PLAY_Y_MIN)) * (mh - 44);

    miniCtx.fillStyle = 'rgba(20, 184, 166, 0.35)';
    miniCtx.fillRect(mapX(960), 0, mapX(1340) - mapX(960), mh);

    // Boss destination zone pulse
    miniCtx.fillStyle = 'rgba(239, 68, 68, 0.28)';
    miniCtx.beginPath();
    miniCtx.arc(mapX(2400), mapY(740), 14, 0, Math.PI * 2);
    miniCtx.fill();

    // Enemies
    for (const e of state.enemies) {
      miniCtx.fillStyle = e.boss ? '#f43f5e' : e.elite ? '#fbbf24' : '#ef4444';
      const r = e.boss ? 5.5 : e.elite ? 4 : 2.3;
      miniCtx.beginPath();
      miniCtx.arc(mapX(e.x), mapY(e.y), r, 0, Math.PI * 2);
      miniCtx.fill();
    }

    // Player arrow
    const px = mapX(state.hero.x);
    const py = mapY(state.hero.y);
    miniCtx.fillStyle = '#38bdf8';
    miniCtx.beginPath();
    miniCtx.arc(px, py, 4.5, 0, Math.PI * 2);
    miniCtx.fill();
    miniCtx.strokeStyle = '#fff';
    miniCtx.lineWidth = 1.5;
    miniCtx.stroke();

    miniCtx.restore();
  }

  // Loop
  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    lastTime = 0;
    rafId = requestAnimationFrame(loop);
  }

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width * dpr));
    canvas.height = Math.max(200, Math.floor(rect.height * dpr));
  }

  function startNewGame() {
    SFX.init();
    state = createFreshState();
    ui.modalPause.classList.remove('active');
    ui.modalResult.classList.remove('active');
    ui.ultTimerBanner.classList.remove('active');
    showScreen('game');
    spawnSurroundingWave(560, 740, 8);
    triggerBanner('森羅絕域｜第一關', '突破妖兵防線，迎戰天地盟大尊使・凶閻王！', 2.8);
    startLoop();
  }

  function continueSavedGame() {
    const s = readSave();
    if (!s) return startNewGame();
    SFX.init();
    state = createFreshState();
    state.elapsed = s.elapsed || 0;
    state.koCount = s.koCount || 0;
    state.maxChain = s.maxChain || 0;
    state.zoneUnlocked = s.zoneUnlocked || 1;
    state.elitesSpawned = !!s.elitesSpawned;
    state.bossSpawned = !!s.bossSpawned;
    Object.assign(state.hero, {
      x: s.heroX || 260,
      y: s.heroY || 740,
      hp: s.hp || 1000,
      musou: s.musou || 60,
      heals: s.heals != null ? s.heals : 5,
    });
    if (state.bossSpawned) {
      const b = spawnEnemy('boss', 2420, 730);
      if (s.bossHp) b.hp = Math.max(100, s.bossHp);
    } else if (state.elitesSpawned) {
      if (s.xiAlive) spawnEnemy('xi', 1460, 620);
      if (s.nuAlive) spawnEnemy('nu', 1520, 840);
    }
    spawnSurroundingWave(state.hero.x + 260, state.hero.y, 6);
    ui.modalPause.classList.remove('active');
    ui.modalResult.classList.remove('active');
    showScreen('game');
    triggerBanner('進度已讀取', '繼續征戰森羅絕域！', 2.0);
    startLoop();
  }

  function saveCurrentGame() {
    if (!state) return;
    const boss = state.enemies.find((e) => e.boss);
    const payload = {
      savedAt: Date.now(),
      elapsed: state.elapsed,
      koCount: state.koCount,
      maxChain: state.maxChain,
      zoneUnlocked: state.zoneUnlocked,
      elitesSpawned: state.elitesSpawned,
      bossSpawned: state.bossSpawned,
      heroX: state.hero.x,
      heroY: state.hero.y,
      hp: state.hero.hp,
      musou: state.hero.musou,
      heals: state.hero.heals,
      xiAlive: state.enemies.some((e) => e.type === 'xi'),
      nuAlive: state.enemies.some((e) => e.type === 'nu'),
      bossHp: boss ? boss.hp : null,
    };
    if (writeSave(payload)) {
      showToast('💾 進度已儲存至本機！');
      refreshContinueButton();
    } else {
      showToast('此瀏覽器環境暫不支援本機存檔');
    }
  }

  function togglePause(force) {
    if (!state || state.ended) return;
    state.paused = force != null ? force : !state.paused;
    ui.modalPause.classList.toggle('active', state.paused);
  }

  function showResultModal(victory) {
    ui.resultTitle.textContent = victory ? '🏆 凱旋大勝！' : '戰敗重傷';
    ui.resultTitle.style.color = victory ? '#fde047' : '#f87171';
    ui.resultSub.textContent = victory
      ? '你以神兵「天晶」擊倒天地盟大尊使「凶閻王」，平定森羅絕域！'
      : '南宮問天暫時退卻，整理狀態後再次挑戰森羅絕域吧！';
    ui.resKo.textContent = state.koCount;
    ui.resChain.textContent = state.maxChain;
    const mins = String(Math.floor(state.elapsed / 60)).padStart(2, '0');
    const secs = String(Math.floor(state.elapsed % 60)).padStart(2, '0');
    ui.resTime.textContent = `${mins}:${secs}`;
    ui.modalResult.classList.add('active');
  }

  // Event Bindings
  function bindEvents() {
    window.addEventListener('resize', resizeCanvas);

    // Navigation buttons
    ui.btnStartNew.addEventListener('click', () => { SFX.init(); showScreen('select'); });
    ui.btnContinueSave.addEventListener('click', continueSavedGame);
    ui.btnBackCover.addEventListener('click', () => showScreen('cover'));
    ui.btnLaunchBattle.addEventListener('click', startNewGame);

    // Pause / Save / Result buttons
    ui.btnPause.addEventListener('click', () => togglePause(true));
    ui.btnResume.addEventListener('click', () => togglePause(false));
    ui.btnSaveGame.addEventListener('click', saveCurrentGame);
    ui.btnRestartStage.addEventListener('click', startNewGame);
    ui.btnQuitCover.addEventListener('click', () => {
      if (state) state.running = false;
      ui.modalPause.classList.remove('active');
      showScreen('cover');
    });
    ui.btnReplay.addEventListener('click', startNewGame);
    ui.btnResultCover.addEventListener('click', () => {
      ui.modalResult.classList.remove('active');
      showScreen('cover');
    });

    ui.btnMute.addEventListener('click', () => {
      SFX.muted = !SFX.muted;
      ui.btnMute.textContent = SFX.muted ? '🔇' : '🔊';
    });
    ui.btnHeal.addEventListener('click', doHeal);

    // Prevent iOS/iPadOS Safari pinch-zoom, double-tap zoom, and rubber-band scroll during multi-touch play
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    });
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 320) e.preventDefault();
      lastTouchEnd = now;
    }, { passive: false });
    document.addEventListener('touchmove', (e) => {
      if (screens.game.classList.contains('active') || e.touches.length > 1) {
        e.preventDefault();
      }
    }, { passive: false });

    // Action Buttons with independent per-pointer capture for true multi-touch on iPhone & iPad
    const bindPress = (el, onDown, onUp) => {
      const activeIds = new Set();
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        SFX.init();
        activeIds.add(e.pointerId);
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        el.classList.add('pressed');
        onDown();
      });
      const release = (e) => {
        if (e && !activeIds.has(e.pointerId)) return;
        if (e) activeIds.delete(e.pointerId);
        if (activeIds.size === 0) {
          el.classList.remove('pressed');
          if (onUp) onUp();
        }
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    };

    bindPress(ui.btnLight, doLightAttack);
    bindPress(ui.btnHeavy, doHeavyAttack);
    bindPress(ui.btnJump, doJump);
    bindPress(ui.btnGuard, () => setGuard(true), () => setGuard(false));
    bindPress(ui.btnUlt, doUltimate);

    // Virtual Analog Joystick
    const updateJoy = (clientX, clientY) => {
      const rect = ui.joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.36;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joy.dx = dx / maxR;
      joy.dy = dy / maxR;
      ui.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    ui.joyZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      SFX.init();
      if (joy.active && joy.id !== null) return;
      joy.active = true;
      joy.id = e.pointerId;
      try { ui.joyZone.setPointerCapture(e.pointerId); } catch (_) {}
      updateJoy(e.clientX, e.clientY);
    });
    ui.joyZone.addEventListener('pointermove', (e) => {
      if (!joy.active || e.pointerId !== joy.id) return;
      updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (!joy.active || e.pointerId !== joy.id) return;
      joy.active = false;
      joy.id = null;
      joy.dx = 0;
      joy.dy = 0;
      ui.joyKnob.style.transform = 'translate(0px, 0px)';
    };
    ui.joyZone.addEventListener('pointerup', endJoy);
    ui.joyZone.addEventListener('pointercancel', endJoy);
    ui.joyZone.addEventListener('lostpointercapture', endJoy);

    // Keyboard Controls
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (screens.game.classList.contains('active')) e.preventDefault();
      }
      if (!keys[e.code]) {
        keys[e.code] = true;
        if (screens.game.classList.contains('active')) {
          if (e.code === 'Space') doJump();
          else if (e.code === 'KeyJ') doLightAttack();
          else if (e.code === 'KeyK') doHeavyAttack();
          else if (e.code === 'KeyL') setGuard(true);
          else if (e.code === 'KeyU' || e.code === 'Enter') doUltimate();
          else if (e.code === 'KeyH') doHeal();
          else if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
      if (e.code === 'KeyL') setGuard(false);
    });
  }

  // Boot
  window.addEventListener('load', async () => {
    ui.coverBg.style.backgroundImage = `url('${getAssetSrc('stage_senluo')}')`;
    // If single-file inline assets exist, also patch static <img> tags
    if (window.__INLINE_ASSETS__) {
      document.querySelectorAll('img[src^="assets/"]').forEach((imgEl) => {
        const fname = imgEl.getAttribute('src');
        const matchKey = Object.keys(ASSET_FILES).find((k) => ASSET_FILES[k] === fname);
        if (matchKey && window.__INLINE_ASSETS__[matchKey]) {
          imgEl.src = window.__INLINE_ASSETS__[matchKey];
        }
      });
    }
    bindEvents();
    refreshContinueButton();
    await loadAllAssets();
    resizeCanvas();
  });
})();
