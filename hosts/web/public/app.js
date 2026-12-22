/* Storybook Web 宿主：主菜单 + 游戏两屏。只渲染投影、只发命令。原生 JS，无框架。 */

(function () {
  'use strict';

  function showFatal(message) {
    try {
      let node = document.getElementById('fatalError');
      if (!node) {
        node = document.createElement('div');
        node.id = 'fatalError';
        node.style.cssText = 'position:fixed;left:12px;top:12px;z-index:99999;max-width:80vw;max-height:40vh;overflow:auto;padding:8px 28px 8px 12px;background:#2a0f14;border:1px solid #e07a5f;color:#ffd7cf;font:12px/1.5 monospace;white-space:pre-wrap;';
        node.title = '点击关闭';
        node.addEventListener('click', () => node.remove());
        document.body.appendChild(node);
      }
      node.textContent = 'ERROR: ' + message + '  （点击关闭）';
    } catch {
      // 忽略
    }
  }

  window.addEventListener('error', (event) => {
    const detail = event.error && event.error.stack ? event.error.stack : (event.message || 'unknown');
    showFatal(detail + ' @' + (event.lineno || '?') + ':' + (event.colno || '?'));
  });
  window.addEventListener('unhandledrejection', (event) => showFatal(String(event.reason && event.reason.message ? event.reason.message : event.reason)));


  const $ = (id) => document.getElementById(id);

  const GLYPHS = { move: '走', talk: '说', search: '搜', use: '用', wait: '等', custom: '·' };

  const state = {
    screen: 'menu',
    view: null,
    theme: null,
    outcome: null,
    finished: false,
    activity: null,
    page: 'main',
    packs: [],
    ui: { font: 'md', motion: true },
    history: [],
    codex: { entries: [] },
    codexOpen: false,
    codexType: 'all',
    codexSelected: null,
    thinking: false,
    options: null,
    optionsVersion: null,
    optionsLoading: false,
    paused: false,
    busy: false,
    panel: 'flags',
    journal: null,
    saves: [],
    menu: null,
    storyMeta: null,
    presets: [],
    window: null,
    offline: Boolean(window.__STORY__),
  };

  // 固定 1440×900 画布：窗口多大都等比缩放，布局不重排。
  const STAGE = { width: 1440, height: 900 };

  function fitStage() {
    // 背景与整屏跟随窗口；窗口坐标用真实像素，不再缩放画布
    const app = document.querySelector('.app');
    app.style.width = '100%';
    app.style.height = '100%';
    app.style.transform = 'none';
    app.style.left = '0';
    app.style.top = '0';
  }

  window.addEventListener('resize', fitStage);
  // ------------------------------------------------------------ 工具

  function fmtValue(value) {
    if (value === undefined) return '—';
    if (value === null) return '空';
    if (value === true) return '是';
    if (value === false) return '否';
    return String(value);
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => {
      if (char === '&') return '&amp;';
      if (char === '<') return '&lt;';
      if (char === '>') return '&gt;';
      if (char === '"') return '&quot;';
      return '&#39;';
    });
  }

  function formatValue(value) {
    if (value === true) return '是';
    if (value === false) return '否';
    return String(value);
  }

  async function api(path, body) {
    const response = await fetch(path, body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
      : undefined);
    const payload = await response.json();
    if (!response.ok) {
      const error = new Error(payload?.error?.message ?? `HTTP ${response.status}`);
      error.code = payload?.error?.code;
      throw error;
    }
    return payload;
  }

  let toastTimer = null;
  function toast(message) {
    const node = $('toast');
    node.textContent = message;
    node.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('is-on'), 2600);
  }

  // ------------------------------------------------------------ 数据入口

  // ------------------------------------------------------------ 地图

  function buildPointMapSvg(points, currentId, compact) {
    const valid = (points ?? []).filter((p) => p.map && Number.isFinite(p.map.x) && Number.isFinite(p.map.y));
    if (valid.length === 0) return '<div class="map-empty">还没有坐标数据。</div>';

    const width = 900;
    const height = compact ? 360 : 520;
    const px = (p) => 80 + p.map.x * (width - 160);
    const py = (p) => 56 + p.map.y * (height - 112);

    const dots = valid.map((p) => {
      const x = px(p);
      const y = py(p);
      const current = p.id === currentId;
      const label = p.title ?? p.name ?? p.id;
      return `<g>
        <circle cx="${x}" cy="${y}" r="${current ? 9 : 6}" fill="${current ? '#7fb3d5' : 'rgba(127,179,213,.5)'}" stroke="${current ? '#e8f1fa' : 'none'}" stroke-width="2" />
        <text x="${x}" y="${y - 14}" text-anchor="middle" font-size="${compact ? 14 : 16}" fill="${current ? '#e8f1fa' : '#9aa7b6'}">${esc(label)}</text>
      </g>`;
    }).join('');

    return `<svg viewBox="0 0 ${width} ${height}" class="map-svg" preserveAspectRatio="xMidYMid meet">
      <rect x="0" y="0" width="${width}" height="${height}" fill="transparent" />
      ${dots}
    </svg>`;
  }

  async function refreshMap() {
    if (state.offline || state.screen !== 'story' || !state.view) return;
    const version = state.view.version;
    if (state.mapVersion === version && state.map) {
      renderMapWindows();
      return;
    }
    try {
      const map = await api('/api/map');
      state.map = map;
      state.mapVersion = version;
      renderMapWindows();
    } catch {
      // 地图拉不到不影响游戏
    }
  }

  function renderMapWindows() {
    if (!state.map) return;
    const big = document.querySelector('[data-dock="map"] .map-body');
    if (big) big.innerHTML = buildPointMapSvg(state.map.nodes, state.map.current, false);
    const mini = document.querySelector('[data-dock="minimap"] .map-body');
    if (mini) mini.innerHTML = buildPointMapSvg(state.map.zones, state.map.zone, true);
  }

  function sendCommand(command) {
    if (state.offline) {
      toast('静态预览：按钮不可用');
      return;
    }
    if (state.paused) {
      toast('时间已暂停：先点钟表上的「继续」再行动。');
      return;
    }
    if (state.busy) return;
    state.busy = true;
    renderChoices();

    state.options = null;
    state.optionsLoading = true;
    if (state.screen === 'story') renderChoices();

    const body = { command: { ...command, expectedVersion: state.view.version } };
    api('/api/command', body)
      .then(applyPayload)
      .then(() => {
        if (state.outcome?.error) toast(`${state.outcome.error.code}：${state.outcome.error.message}`);
      })
      .catch((error) => {
        if (error.code === 'command.stale') return; // 并发点击/自动拍：静默忽略
        toast(`请求失败：${error.message}`);
      })
      .finally(() => {
        state.busy = false;
        renderChoices();
      });
  }

  // ------------------------------------------------------------ 主题

  // ------------------------------------------------------------ 任务书

  async function refreshQuestbook() {
    if (state.offline || state.screen !== 'story' || !state.view) return;
    const version = state.view.version;
    if (state.questVersion === version && state.questbook) {
      renderQuestbook();
      return;
    }
    try {
      const book = await api('/api/questbook');
      state.questbook = book;
      state.questVersion = version;
      renderQuestbook();
    } catch {
      // 任务书拉不到不影响游戏
    }
  }

  function renderQuestbook() {
    const box = document.querySelector('[data-dock="quest"] .quest-body');
    if (!box || !state.questbook) return;
    const objectives = state.questbook.objectives ?? [];
    const people = state.questbook.people ?? [];

    const objectivesHtml = objectives.length === 0
      ? '<div class="quest-empty">没有目标</div>'
      : objectives.map((item) => '<div class="quest-objective"><span>◇</span>' + esc(item.text) + '</div>').join('');

    const peopleHtml = people.length === 0
      ? '<div class="quest-empty">没有人物</div>'
      : people.map((person) => {
          const relation = typeof person.relation === 'number'
            ? '<span class="quest-relation">关系 ' + person.relation + '</span>'
            : '';
          return '<div class="quest-person"><div class="quest-name">' + esc(person.name) + relation + '</div>'
            + '<div class="quest-role">' + esc(person.role) + '</div>'
            + (person.notes ?? []).map((note) => '<div class="quest-note">· ' + esc(note) + '</div>').join('')
            + '</div>';
        }).join('');

    box.innerHTML =
      '<section><h3 class="quest-heading">目标</h3>' + objectivesHtml + '</section>' +
      '<section><h3 class="quest-heading">人物</h3>' + peopleHtml + '</section>';
  }

  // ------------------------------------------------------------ 时钟与闲置推进

  function togglePause() {
    const next = !state.paused;
    api('/api/pause', { paused: next })
      .then((result) => {
        state.paused = Boolean(result.paused);
        renderClock();
        renderChoices();
      })
      .catch((error) => toast('暂停切换失败：' + error.message));
  }

  function renderClock() {
    const face = document.getElementById('clockFace');
    const pause = document.getElementById('clockPause');
    const fill = document.getElementById('clockFill');
    if (face) {
      const time = state.view?.scene?.time;
      const phase = time ? time.phase : '—';
      const day = time ? time.day : '—';
      const tick = time ? time.tick : '—';
      face.textContent = '◷ 第' + day + '天 · ' + phase + ' · 第' + tick + '拍' + (state.paused ? '（暂停）' : '');
    }
    if (pause) pause.textContent = state.paused ? '继续' : '暂停';
    if (fill) {
      const config = state.timeConfig ?? { mode: 'action' };
      const pressure = config.mode !== 'action';
      fill.style.width = pressure ? Math.round(Math.min(1, state.tickProgress ?? 0) * 100) + '%' : '0%';
      fill.classList.toggle('is-idle', !pressure);
    }
  }

  let tickTimer = null;
  let tickProgressTimer = null;

  function startTickTimer() {
    if (tickTimer) clearInterval(tickTimer);
    if (tickProgressTimer) clearInterval(tickProgressTimer);
    tickTimer = null;
    tickProgressTimer = null;
    state.tickProgress = 0;

    const config = state.timeConfig ?? { mode: 'action' };
    if (config.mode === 'action') {
      // 没有时间压力：进度条静止
      renderClock();
      return;
    }

    const ms = Math.max(2000, Number(config.tickMs) || 60000);
    const step = 200;

    tickProgressTimer = setInterval(() => {
      if (state.screen !== 'story' || state.paused || state.thinking || state.offline || state.busy) return;

      state.tickProgress = Math.min(1, (state.tickProgress ?? 0) + step / ms);
      const fill = document.getElementById('clockFill');
      if (fill) fill.style.width = Math.round(state.tickProgress * 100) + '%';

      if (state.tickProgress >= 1) {
        state.tickProgress = 0;
        state.busy = true;
        api('/api/tick', {})
          .then(applyPayload)
          .catch(() => {})
          .finally(() => { state.busy = false; });
      }
    }, step);
  }

  function applyPayload(payload) {
    if (!payload) return;
    if (payload.screen) state.screen = payload.screen;
    if (payload.theme) state.theme = payload.theme;
    if (payload.window) state.window = payload.window;
    if (payload.windowPresets) state.presets = payload.windowPresets;
    if (payload.saves) state.saves = payload.saves;
    if (payload.menu) state.menu = payload.menu;
    if (payload.packs) state.packs = payload.packs;
    if (payload.page) state.page = payload.page;
    if (payload.settings?.ui) state.ui = { ...state.ui, ...payload.settings.ui };
    if ('paused' in payload) state.paused = Boolean(payload.paused);
    if (payload.time) {
      const changed = JSON.stringify(state.timeConfig) !== JSON.stringify(payload.time);
      state.timeConfig = payload.time;
      if (changed) startTickTimer();
    }
    if (payload.history?.entries) state.history = payload.history.entries;
    if (payload.codex) state.codex = payload.codex;
    applyUi();
    if (payload.storyMeta) state.storyMeta = payload.storyMeta;
    if (payload.view) state.view = payload.view;
    if (payload.outcome) state.outcome = payload.outcome;
    else if ('lastOutcome' in payload) state.outcome = payload.lastOutcome;
    if (typeof payload.finished === 'boolean') state.finished = payload.finished;
    if ('activity' in payload) state.activity = payload.activity ?? null;
    if (payload.title) document.title = `${payload.title} · Storybook`;
    render();
  }

function applyTheme() {
    const location = state.view?.scene?.scope?.id;
    const theme = (location && state.theme.locations[location]) || { from: '#16202b', to: '#2b3f52', accent: '#7fb3d5' };
    const root = document.documentElement.style;
    root.setProperty('--bg-from', theme.from);
    root.setProperty('--bg-to', theme.to);
    root.setProperty('--accent', theme.accent);
  }

  // ------------------------------------------------------------ 渲染入口

  function render() {
    if (!state.theme) return;
    if (state.screen === 'menu' && !state.view) {
      // 从游戏退回菜单：保留主题色但清掉上一局视图
    }
    applyTheme();
    $('menuScreen').hidden = state.screen !== 'menu';
    $('gameScreen').hidden = state.screen !== 'story';

    if (state.screen === 'menu') renderMenu();
    else if (state.view) {
      renderGame();
      renderActivity();
      requestOptions();
      refreshMap();
      refreshQuestbook();
      renderClock();
      broadcastEmbedState();
    }
  }

  // ------------------------------------------------------------ 活动层

  function renderActivity() {
    const layer = $('activityLayer');
    const frame = $('activityFrame');
    const activity = state.activity;

    if (!activity) {
      layer.hidden = true;
      return;
    }

    layer.hidden = false;
    const width = activity.size?.width ?? 640;
    const height = activity.size?.height ?? 400;
    frame.style.width = `${width}px`;
    frame.style.height = `${height}px`;

    const pct = (value, total) => `${(value / total) * 100}%`;
    const box = (rect) =>
      `left:${pct(rect[0], width)};top:${pct(rect[1], height)};width:${pct(rect[2], width)};height:${pct(rect[3], height)}`;

    const parts = [];

    for (const slot of activity.slots ?? []) {
      const count = slot.count > 1 ? `<span class="act-slot-count">×${slot.count}</span>` : '';
      const label = slot.itemId ? esc(String(slot.itemId).replace(/^item\./, '')) : '';
      parts.push(
        `<button type="button" class="act-slot${slot.selected ? ' is-selected' : ''}" data-slot="${esc(slot.id)}" style="${box(slot.rect)}">${label}${count}</button>`,
      );
    }

    for (const button of activity.buttons ?? []) {
      const disabled = button.enabled ? '' : 'disabled';
      parts.push(
        `<button type="button" class="act-button" data-act="${esc(button.action)}" ${disabled} style="${box(button.rect)}">${esc(button.label)}</button>`,
      );
    }

    for (const image of activity.images ?? []) {
      const lit = Object.values(image.state ?? {}).some(Boolean) ? ' · 亮' : '';
      parts.push(
        `<div class="act-image" style="${box(image.rect)}">${esc(String(image.src ?? '').replace(/^art\./, ''))}${lit}</div>`,
      );
    }

    frame.innerHTML = parts.join('');

    const lastRoll = state.outcome?.activityRolls?.[0];
    if (lastRoll !== undefined) {
      frame.insertAdjacentHTML('beforeend', `<div class="act-die" title="d10">${lastRoll}</div>`);
    }

    frame.querySelectorAll('[data-act]').forEach((element) => {
      element.addEventListener('click', () => {
        sendCommand({ kind: 'activity.step', actionId: element.dataset.act, params: {} });
      });
    });

    frame.querySelectorAll('[data-slot]').forEach((element) => {
      element.addEventListener('click', () => {
        element.classList.toggle('is-selected');
      });
    });
  }

  // ------------------------------------------------------------ 故事书（书架）

  const PAGES = ['main', 'shelf', 'book', 'packs', 'settings'];

  function go(page) {
    state.page = PAGES.includes(page) ? page : 'main';
    renderMenu();
  }

  function renderMenu() {
    const model = state.menu;
    const page = state.page ?? 'main';
    const pack = page === 'book' ? (model?.packs ?? []).find((item) => item.contentId === state.shelfBook) : null;

    if (page === 'book' && !pack) {
      state.page = 'shelf';
      return renderMenu();
    }

    $('menuTitle').textContent = model?.title ?? '故事书';
    $('menuSub').textContent = page === 'book'
      ? (pack?.description ?? '')
      : {
          main: '选择一本书，或者调整玩法',
          shelf: '选一本书',
          packs: '主菜单决定允许启用哪些玩法包',
          settings: '窗口与显示',
        }[page] ?? '';

    $('mainMenu').hidden = page !== 'main';
    $('shelf').hidden = page !== 'shelf';
    $('book').hidden = page !== 'book';
    $('packsPage').hidden = page !== 'packs';
    $('settingsPage').hidden = page !== 'settings';


    if (page === 'main') renderMain();
    if (page === 'shelf') renderShelf(model);
    if (page === 'book') renderBook(pack);
    if (page === 'packs') renderPacks();
    if (page === 'settings') renderSettings();

    $('menuSecondary').innerHTML = '';
  }

  function renderMain() {
    const packs = state.packs ?? [];
    const enabled = packs.filter((item) => item.enabled).length;

    const items = [
      { id: 'shelf', label: '开始游戏', detail: '选一本书' },
      { id: 'packs', label: '玩法包', detail: `${enabled}/${packs.length} 启用` },
      { id: 'settings', label: '设置', detail: '分辨率与显示' },
      { id: 'about', label: '关于' },
      { id: 'quit', label: '退出' },
    ];

    $('mainMenu').innerHTML = items
      .map((item) => menuButton({ ...item, enabled: true }, item.id === 'shelf'))
      .join('');

    $('mainMenu').querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const id = button.dataset.action;
        if (id === 'about' || id === 'quit') {
          handleMenuAction(id);
          return;
        }
        go(id);
      });
    });
  }

  function renderPacks() {
    const packs = state.packs ?? [];

    $('packsPage').innerHTML = packs.map((pack) => `
      <button type="button" class="pack-card${pack.enabled ? ' is-on' : ''}" data-pack="${esc(pack.id)}">
        <span class="pack-main">
          <span class="pack-title">${esc(pack.title)}<span class="pack-kind">${esc(pack.kind)}</span></span>
          <span class="pack-desc">${esc(pack.description ?? '')}</span>
        </span>
        <span class="pack-state">${pack.enabled ? '已启用' : '已禁用'}</span>
      </button>`).join('') + '<button type="button" class="menu-btn" data-back>← 返回</button>';

    $('packsPage').querySelectorAll('[data-pack]').forEach((button) => {
      button.addEventListener('click', () => togglePack(button.dataset.pack));
    });
    $('packsPage').querySelector('[data-back]').addEventListener('click', () => go('main'));
  }

  function togglePack(id) {
    if (state.offline) {
      toast('静态预览：不可切换');
      return;
    }
    const pack = (state.packs ?? []).find((item) => item.id === id);
    if (!pack) return;

    api('/api/packs', { id, enabled: !pack.enabled })
      .then(applyPayload)
      .catch((error) => toast(`切换失败：${error.message}`));
  }

  function renderSettings() {
    const ui = state.ui ?? { motion: true };
    const page = $('settingsPage');
    // 先把分辨率块拿出来：下面会重写 settingsPage，不能把它一起清掉
    const presets = $('presetBlock');

    page.innerHTML = `
      <p class="settings-hint">窗口分辨率（下次启动生效）</p>
      <div id="settingsPresets"></div>
      <p class="settings-hint">动效</p>
      <div class="seg" id="motionRow"></div>
      <p class="settings-hint">界面皮肤</p>
      <div class="seg" id="skinRow"></div>
      <div class="settings-shells" id="shellRows"></div>
      <button type="button" class="menu-btn" data-back>← 返回主菜单</button>`;

    if (presets) $('settingsPresets').appendChild(presets);
    renderPresets();

    $('motionRow').innerHTML = [[true, '开'], [false, '关']]
      .map(([value, label]) => `<button type="button" class="seg-btn${ui.motion === value ? ' is-on' : ''}" data-motion="${value}">${label}</button>`)
      .join('');
    $('motionRow').querySelectorAll('[data-motion]').forEach((button) => {
      button.addEventListener('click', () => saveUi({ motion: button.dataset.motion === 'true' }));
    });

    import('./skins/registry.mjs')
      .then(({ SKINS, resolveSkin }) => {
        const row = $('skinRow');
        if (!row) return;
        const current = resolveSkin(state.ui?.skin).id;
        row.innerHTML = SKINS
          .map((skin) => `<button type="button" class="seg-btn${skin.id === current ? ' is-on' : ''}" data-skin-id="${esc(skin.id)}">${esc(skin.label)}</button>`)
          .join('');
        row.querySelectorAll('[data-skin-id]').forEach((button) => {
          button.addEventListener('click', () => saveUi({ skin: button.dataset.skinId }));
        });
      })
      .catch(() => {});

    const shells = [
      { id: 'volume.master', label: '主音量', kind: 'range' },
      { id: 'volume.music', label: '音乐', kind: 'range' },
      { id: 'volume.sfx', label: '音效', kind: 'range' },
      { id: 'keys', label: '按键配置', kind: 'button' },
      { id: 'fullscreen', label: '全屏', kind: 'toggle' },
    ];

    $('shellRows').innerHTML = '<p class="settings-hint">其他（未启用）</p>' + shells.map((shell) => {
      const control = shell.kind === 'range'
        ? '<input type="range" min="0" max="100" value="70" disabled>'
        : '<button type="button" class="seg-btn" disabled>' + (shell.kind === 'toggle' ? '关' : '配置') + '</button>';
      return `<div class="setting-row"><span class="setting-label">${esc(shell.label)}</span>${control}<span class="setting-badge">未启用</span></div>`;
    }).join('');

    page.querySelector('[data-back]').addEventListener('click', () => go('main'));
  }

  function saveUi(patch) {
    if (state.offline) return;
    api('/api/settings', { ui: patch })
      .then(applyPayload)
      .catch((error) => toast(`保存失败：${error.message}`));
  }

  let skinRequested = null;

  function applySkin(skinId) {
    const query = new URLSearchParams(location.search).get('skin');
    const wanted = query || skinId || 'default';
    if (skinRequested === wanted) return;
    skinRequested = wanted;

    import('./skins/registry.mjs')
      .then(({ resolveSkin }) => {
        const skin = resolveSkin(wanted);
        document.documentElement.dataset.skin = skin.id;
        let link = document.getElementById('skinStyles');
        if (!link) {
          link = document.createElement('link');
          link.id = 'skinStyles';
          link.rel = 'stylesheet';
          document.head.appendChild(link);
        }
        if (skin.css && link.getAttribute('href') !== skin.css) link.setAttribute('href', skin.css);
      })
      .catch(() => {
        skinRequested = null;
      });
  }

  function applyUi() {
    const ui = state.ui ?? {};
    document.body.classList.toggle('reduce-motion', ui.motion === false);
    applySkin(ui.skin);
  }

  function renderShelf(model) {
    const packs = model?.packs ?? [];

    $('shelf').innerHTML = packs.map((pack) => {
      const meta = [
        pack.estimatedMinutes ? `${pack.estimatedMinutes} 分钟` : null,
        pack.saveCount > 0 ? `${pack.saveCount} 个存档` : '还没读过',
      ].filter(Boolean).join(' · ');

      return `
        <button type="button" class="book-card" data-book="${esc(pack.contentId)}">
          <span class="book-spine" aria-hidden="true"></span>
          <span class="book-main">
            <span class="book-title">${esc(pack.title)}</span>
            <span class="book-desc">${esc(pack.description)}</span>
            <span class="book-meta">${esc(meta)} · v${esc(pack.version)}</span>
          </span>
          <span class="book-open">打开</span>
        </button>`;
    }).join('') + '<button type="button" class="menu-btn" data-back>← 返回</button>';

    $('shelf').querySelectorAll('[data-book]').forEach((button) => {
      button.addEventListener('click', () => {
        state.shelfBook = button.dataset.book;
        go('book');
      });
    });
    $('shelf').querySelector('[data-back]').addEventListener('click', () => go('main'));

    $('menuSaves').innerHTML = '';
  }

  function renderBook(pack) {
    $('bookTitle').textContent = pack.title;
    $('bookDesc').textContent = pack.description;

    const saves = (state.saves ?? []).filter((save) => save.contentId === pack.contentId);
    const last = pack.lastSave;

    const continueDetail = last
      ? `第 ${last.turn} 回合 · ${last.lastLine || last.chapter}`
      : '还没有存档';

    $('bookActions').innerHTML = [
      menuButton({ id: 'continue', label: '继续', detail: continueDetail, enabled: Boolean(last) }, true),
      menuButton({ id: 'new', label: '从头再读一遍', enabled: true }),
      menuButton({ id: 'load', label: '读取存档', detail: `${saves.length} 个`, enabled: saves.length > 0 }),
    ].join('');

    $('bookActions').querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => handleBookAction(button.dataset.action, pack));
    });

    $('bookSaves').innerHTML = saves.length === 0
      ? '<p class="book-empty">这本书还没有存档。</p>'
      : saves.map((save) => `
          <div class="save-card">
            <div>
              <div class="save-card-title">${esc(save.name ?? save.id)}</div>
              <div class="save-card-meta">第 ${save.turn} 回合 · 第 ${save.day} 天 ${esc(save.phase)}</div>
            </div>
            <button type="button" data-open="${esc(save.id)}">读取</button>
          </div>`).join('');

    $('bookSaves').querySelectorAll('button[data-open]').forEach((button) => {
      button.addEventListener('click', () => startBook(pack.contentId, button.dataset.open));
    });

    $('menuSaves').innerHTML = '';
  }

  function handleBookAction(actionId, pack) {
    if (state.offline) {
      toast('静态预览：按钮不可用');
      return;
    }

    if (actionId === 'continue') {
      const saveId = pack.lastSave?.saveId;
      if (!saveId) {
        toast('还没有存档');
        return;
      }
      startBook(pack.contentId, saveId);
      return;
    }

    if (actionId === 'new') {
      startBook(pack.contentId, null);
      return;
    }

    if (actionId === 'load') toast('在下面选一个存档');
  }

  function startBook(contentId, saveId) {
    const body = saveId ? { contentId, saveId } : { contentId };
    api('/api/start', body)
      .then((payload) => {
        state.journal = null;
        state.shelfBook = null;
        applyPayload(payload);
      })
      .catch((error) => toast(`打开失败：${error.message}`));
  }

  function backToShelf() {
    state.shelfBook = null;
    if (state.offline || state.screen === 'menu') {
      renderMenu();
      return;
    }
    api('/api/menu', {})
      .then((payload) => {
        state.shelfBook = null;
        applyPayload(payload);
      })
      .catch((error) => toast(`返回书架失败：${error.message}`));
  }

  function menuButton(action, primary = false) {
    const disabled = action.enabled === false;
    const detail = action.detail ? `<span class="menu-btn-detail">${esc(action.detail)}</span>` : '';
    const reason = disabled && action.disabledReason ? ` title="${esc(action.disabledReason)}"` : '';
    return `<button type="button" class="menu-btn${primary ? ' is-primary' : ''}" data-action="${esc(action.id)}" ${disabled ? 'disabled' : ''}${reason}>
      <span class="menu-btn-label">${esc(action.label)}</span>${detail}
    </button>`;
  }

  function handleMenuAction(actionId) {
    if (state.offline) {
      toast('静态预览：按钮不可用');
      return;
    }

    if (actionId === 'settings') { toast('设置：字号在游戏内右下角；分辨率在下方'); return; }
    if (actionId === 'about') {
      toast('故事书 · 酒馆的一夜 / 灯塔的最后一夜（占位）');
      return;
    }
    if (actionId === 'quit') {
      api('/api/quit', {})
        .catch(() => {})
        .finally(() => {
          toast('已退出，可以关闭窗口');
          try { window.close(); } catch { /* 浏览器不允许就留着 */ }
        });
    }
  }
  function renderPresets() {
    const presets = state.presets?.length > 0 ? state.presets : [
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
      { width: 1600, height: 1000 },
      { width: 1920, height: 1200 },
    ];
    const current = state.window ?? presets[1];

    $('presetRow').innerHTML = presets.map((preset) => {
      const active = preset.width === current.width && preset.height === current.height;
      return `<button type="button" class="preset${active ? ' is-active' : ''}" data-width="${preset.width}" data-height="${preset.height}">${preset.width}×${preset.height}</button>`;
    }).join('');

    $('presetRow').querySelectorAll('button[data-width]').forEach((button) => {
      button.addEventListener('click', () => choosePreset(Number(button.dataset.width), Number(button.dataset.height)));
    });
  }

  function choosePreset(width, height) {
    if (state.offline) {
      toast('静态预览：按钮不可用');
      return;
    }
    api('/api/window', { width, height })
      .then((payload) => {
        state.window = payload.window;
        renderPresets();
        toast(`下次启动用 ${payload.window.width}×${payload.window.height}`);
      })
      .catch((error) => toast(`切换分辨率失败：${error.message}`));
  }

  // ------------------------------------------------------------ 游戏

  function renderGame() {
    renderStatus();
    renderScene();
    renderLog();
    renderBag();
    renderChoices();
    renderPanels();
  }

  function renderStatus() {
    const { view } = state;
    $('storyPhase').textContent = view.phase;
    $('storyDay').textContent = `第 ${view.day} 天`;
    $('logicalTick').textContent = String(view.tick);
    $('clueCount').textContent = String(view.clues.length);

    $('clockList').innerHTML = view.clocks.map((clock) => {
      const color = state.theme.clocks[clock.id]?.color ?? 'var(--accent)';
      const ratio = Math.max(0, Math.min(1, clock.value / clock.max));
      const full = clock.value >= clock.max;
      return `
        <div class="clock${full ? ' is-full' : ''}" style="--clock-color:${esc(color)}">
          <span class="clock-name">${esc(clock.name)}</span>
          <span class="clock-value">${clock.value}/${clock.max}</span>
          <span class="clock-track"><span class="clock-fill" style="width:${ratio * 100}%;background:${esc(color)}"></span></span>
        </div>`;
    }).join('');

    const relationBox = $('relationList');
    if (relationBox) {
      relationBox.innerHTML = '';
      if (relationBox.parentElement) relationBox.parentElement.hidden = true;
    }
  }

  function currentZone() {
    const { scene } = state.view;
    return scene.zones.find((zone) => zone.id === scene.scope.id) ?? scene.zones[0];
  }

  function renderScene() {
    const { scene } = state.view;
    const zone = currentZone();
    $('sceneTitle').textContent = zone?.name ?? scene.scope.id;
    $('sceneDesc').textContent = zone?.description ?? '';
    $('sceneId').textContent = state.view.sceneId;
    $('sceneWatermark').textContent = (zone?.name ?? '').slice(0, 1);

    const leftItems = [];
    const rightCards = [];

    for (const entity of scene.entities) {
      const look = state.theme.npcs[entity.id] ?? { color: '#8fa6c4', initial: entity.name.slice(0, 1) };
      const slots = (state.view.entities ?? []).find((item) => item.id === entity.id)?.slots ?? [];

      if (entity.kind === 'npc' || slots.length > 0) {
        const slotHtml = slots.map((slot) => {
          const text = slot.type === 'bool' ? (slot.value ? '是' : '否') : String(slot.value);

          if (slot.widget === 'bar') {
            const min = slot.min ?? 0;
            const max = slot.max ?? 10;
            const ratio = Math.max(0, Math.min(1, (Number(slot.value) - min) / Math.max(1, max - min)));
            return `<span class="npc-slot npc-slot-bar"><span class="npc-slot-label">${esc(slot.label)}</span><span class="npc-slot-track"><span class="npc-slot-fill" style="width:${(ratio * 100).toFixed(0)}%"></span></span><span class="npc-slot-value">${esc(text)}</span></span>`;
          }

          if (slot.widget === 'square') {
            return `<span class="npc-slot npc-slot-square"><b>${esc(text)}</b>${esc(slot.label)}</span>`;
          }

          return `<span class="npc-slot">${esc(slot.label)} ${esc(text)}</span>`;
        }).join('');

        rightCards.push(`
          <div class="npc">
            <span class="npc-avatar" style="background:${esc(look.color)}">${esc(look.initial)}</span>
            <span>
              <span class="npc-name">${esc(entity.name)}</span>
              <span class="npc-at">${entity.at ? '在' + esc(entity.at) : ''}</span><br>
              <span class="npc-detail">${esc(entity.detail ?? '')}</span>
              <span class="npc-slots">${slotHtml}</span>
            </span>
          </div>`);
      } else {
        const where = entity.at ? '；' + entity.at : '';
        leftItems.push(`<span class="npc-prop">${esc(entity.name)}${esc(where)}</span>`);
      }
    }

    $('npcRow').innerHTML = `
      <div class="scene-left">${leftItems.join('')}</div>
      <div class="scene-right">${rightCards.join('')}</div>`;

    const targetSelect = $('intentTarget');
    if (targetSelect) {
      const current = targetSelect.value || 'world';
      const npcs = scene.entities.filter((entity) => entity.kind === 'npc');
      targetSelect.innerHTML = '<option value="world">世界</option>' + npcs.map((npc) => '<option value="' + esc(npc.id) + '">对' + esc(npc.name) + '说</option>').join('');
      targetSelect.value = npcs.some((npc) => npc.id === current) ? current : 'world';
    }

    $('ambient').innerHTML = scene.activities.map((activity) => `<div>${esc(activity.label)}</div>`).join('');
    $('exits').innerHTML = scene.exits.map((exit) => `<span class="exit">${esc(exit.label)}</span>`).join('');
  }

  function feedbackLines(feedback, reasons = new Set()) {
    const lines = [];
    for (const observation of feedback.observations) {
      if (reasons.has(observation)) continue;
      lines.push(`<div class="line observation"><i>·</i><span>${esc(observation)}</span></div>`);
    }
    for (const delta of feedback.deltas) {
      const before = delta.before === undefined ? '—' : formatValue(delta.before);
      const after = formatValue(delta.after);
      lines.push(`<div class="line delta"><i>↑</i><span>${esc(delta.label)}：${esc(before)} → ${esc(after)}　<span style="opacity:.6">${esc(delta.reason)}</span></span></div>`);
    }
    for (const risk of feedback.risks) {
      lines.push(`<div class="line risk"><i>!</i><span>${esc(risk)}</span></div>`);
    }
    for (const hook of feedback.hooks) {
      lines.push(`<div class="line hook"><i>→</i><span>${esc(hook)}</span></div>`);
    }
    for (const feed of feedback.companionFeed ?? []) {
      lines.push(`<div class="line companion"><i>◇</i><span>${esc(feed)}</span></div>`);
    }
    return lines.join('');
  }

  function renderLog() {
    const box = $('dialogueInner');
    const entries = state.history ?? [];

    if (entries.length === 0) {
      box.innerHTML = '<p class="log-empty">还没有记录。</p>';
      return;
    }

    box.innerHTML = entries.map((entry, index) => {
      const tag = entry.kind === 'enter' ? '›' : entry.kind === 'action' ? '>' : '·';
      const label = '';
      const meta = entry.meta ?? {};
      const hasMeta = (meta.deltas?.length ?? 0) + (meta.observations?.length ?? 0) + (meta.hooks?.length ?? 0) > 0;
      const dot = hasMeta ? '<span class="log-dot">·</span>' : '';

      const rows = [];
      for (const delta of meta.deltas ?? []) {
        rows.push(`<div class="log-detail-row"><span class="log-detail-op">${esc(delta.op ?? 'change')}</span><span>${esc(delta.label)} ${esc(fmtValue(delta.before))} → ${esc(fmtValue(delta.after))}</span><span class="log-detail-reason">${esc(delta.reason ?? '')}</span></div>`);
      }
      for (const item of [...(meta.observations ?? []), ...(meta.hooks ?? [])]) {
        rows.push(`<div class="log-detail-row"><span class="log-detail-op">·</span><span>${esc(item)}</span></div>`);
      }

      const detail = hasMeta ? `<div class="log-detail" hidden>${rows.join('')}</div>` : '';
      const speakerColor = meta.target ? (state.theme.npcs?.[meta.target]?.color ?? '') : '';
      const speaker = meta.speaker
        ? `<span class="log-speaker"${speakerColor ? ` style="color:${esc(speakerColor)};border-color:${esc(speakerColor)}"` : ''}>${esc(meta.speaker)}</span>`
        : '';
      const repeats = (meta.repeats ?? 1) > 1 ? `<span class="log-repeats">×${meta.repeats}</span>` : '';
      return `<div class="log-entry" data-log="${index}"><span class="log-turn">${String(entry.turn).padStart(2, '0')}</span><span class="log-tag">${tag}</span>${speaker}<span class="log-text">${esc(entry.text)}</span>${repeats}${label}${dot}</div>${detail}`;
    }).join('');

    box.querySelectorAll('[data-log]').forEach((row) => {
      row.addEventListener('click', () => {
        const detail = row.nextElementSibling;
        if (detail && detail.classList.contains('log-detail')) detail.hidden = !detail.hidden;
      });
    });

    const parent = box.parentElement;
    parent.scrollTop = parent.scrollHeight;
  }

  function renderDialogueLegacy() {
    const node = $('dialogueInner');
    const outcome = state.outcome;

    if (!outcome) {
      node.innerHTML = '<p class="para" style="opacity:.4">……</p>';
      return;
    }

    const paragraphs = String(outcome.feedback.narration)
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => `<p class="para">${esc(line)}</p>`)
      .join('');

    const roll = outcome.roll
      ? `<div class="roll ${outcome.roll.success ? 'is-success' : 'is-failure'}">
           d10 ${outcome.roll.rolled} ${outcome.roll.bonus >= 0 ? '+' : ''}${outcome.roll.bonus} = ${outcome.roll.total}
           ／ DC ${outcome.roll.dc} ／ ${outcome.roll.success ? '成功' : '失败'}
         </div>`
      : '';

    const error = outcome.error
      ? `<div class="error-line">〔${esc(outcome.error.code)}${outcome.error.retryable ? ' · 可重试' : ''}〕${esc(outcome.error.message)}</div>`
      : '';

    node.innerHTML = paragraphs
      + feedbackLines(outcome.feedback, new Set(outcome.feedback.deltas.map((delta) => delta.reason)))
      + roll + error;
    node.parentElement.scrollTop = node.parentElement.scrollHeight;
  }

  function renderBag() {
    const { view } = state;
    const slots = [];
    for (const clue of view.clues) {
      const look = state.theme.clues[clue.id] ?? { color: '#8fa6c4' };
      slots.push(`
        <div class="slot is-clue" style="--slot-color:${esc(look.color)}">
          <span class="slot-swatch"></span>
          <span class="slot-name">${esc(clue.name)}</span>
          <span class="slot-desc">${esc(clue.description ?? '')}</span>
        </div>`);
    }
    for (const item of view.inventory ?? []) {
      slots.push(`
        <div class="slot is-item" style="--slot-color:#c9a86a">
          <span class="slot-swatch"></span>
          <span class="slot-name">${esc(item.name)}</span>
          <span class="slot-desc">×${item.count}</span>
        </div>`);
    }

    const filled = view.clues.length + (view.inventory?.length ?? 0);
    const empty = Math.max(0, 5 - filled);
    for (let index = 0; index < empty; index += 1) {
      slots.push('<div class="slot is-empty">＋</div>');
    }
    $('slots').innerHTML = slots.join('');
    $('bagHint').textContent = `${view.clues.length} 件`;
  }

  let thinkTimer = null;

  function setThinking(on) {
    state.thinking = on;
    const box = $('thinking');
    if (box) {
      box.hidden = !on;
      const fill = $('thinkingFill');
      if (on) {
        const startedAt = Date.now();
        box.querySelector('b').textContent = '0s';
        if (fill) fill.style.width = '4%';
        clearInterval(thinkTimer);
        thinkTimer = setInterval(() => {
          const elapsed = Date.now() - startedAt;
          box.querySelector('b').textContent = Math.floor(elapsed / 1000) + 's';
          if (fill) {
            const pct = 4 + 88 * (1 - Math.exp(-elapsed / 7000));
            fill.style.width = Math.min(92, pct).toFixed(1) + '%';
          }
        }, 300);
      } else {
        clearInterval(thinkTimer);
        thinkTimer = null;
        if (fill) fill.style.width = '100%';
      }
    }
    $('intentSend').disabled = on;
    $('intentInput').disabled = on;
  }

  function sendText(text, targetOverride = null) {
    if (state.offline || state.thinking) return;
    if (state.paused) {
      toast('时间已暂停：先点钟表上的「继续」再行动。');
      return;
    }

    const target = targetOverride ?? (document.getElementById('intentTarget')?.value || 'world');
    state.options = null;
    state.optionsLoading = true;
    renderChoices();
    setThinking(true);
    api('/api/say', { text, target })
      .then(applyPayload)
      .catch((error) => toast(`观察者：${error.message}`))
      .finally(() => setThinking(false));
  }

  function requestOptions(force = false) {
    if (state.offline || state.screen !== 'story' || !state.view) return;
    const version = state.view.version;
    if (!force && state.optionsVersion === version && state.options) return;

    state.optionsVersion = version;
    state.optionsLoading = true;
    renderChoices();

    api('/api/options', {})
      .then((payload) => {
        state.optionsLoading = false;
        state.options = payload && Array.isArray(payload.options) && payload.options.length > 0 ? payload.options : null;
        renderChoices();
      })
      .catch(() => {
        state.optionsLoading = false;
        renderChoices();
      });
  }

  function renderChoices() {
    const { view } = state;
    const buttons = [];

    if (view.finished) {
      buttons.push(`
        <button type="button" class="choice" data-menu="1">
          <span class="choice-glyph">回</span>
          <span class="choice-label">返回主菜单</span>
        </button>`);
    }

    const suggested = Array.isArray(state.options) && state.options.length > 0 ? state.options : null;

    if (suggested) {
      suggested.forEach((option, index) => {
        buttons.push(`
          <button type="button" class="choice is-suggested" data-suggest="${index}" ${state.finished || state.paused || state.busy ? 'disabled' : ''}>
            <span class="choice-glyph">✦</span>
            <span class="choice-label">${esc(option.label)}</span>
            <span class="choice-key">${index + 1}</span>
          </button>`);
      });
    } else if (!view.finished) {
      if (state.optionsLoading) {
        buttons.push('<div class="choice-empty"><span>……</span></div>');
      } else {
        buttons.push(`
        <div class="choice-empty">
          <span>没有建议的选项，直接写你想做的事。</span>
          <button type="button" class="choice-retry" data-refresh="1">再想想</button>
        </div>`);
      }
    }

    $('btnWait').disabled = !view.canWait || state.finished;

    if (buttons.length === 0) {
      buttons.push('<div class="line" style="opacity:.5">故事到这里，没有可以做的事了。</div>');
    }

    const list = $('choiceList');
    list.innerHTML = buttons.join('');

    list.querySelectorAll('button[data-choice]').forEach((button) => {
      button.addEventListener('click', () => sendCommand({ kind: 'choose', choiceId: button.dataset.choice }));
    });

    list.querySelectorAll('button[data-suggest]').forEach((button) => {
      button.addEventListener('click', () => {
        const option = (state.options ?? [])[Number(button.dataset.suggest)];
        if (!option) return;
        if (option.target) sendText(option.intent, option.target);
        else if (option.actionId) sendCommand({ kind: 'choose', choiceId: option.actionId });
        else sendText(option.intent, 'world');
      });
    });

    list.querySelectorAll('button[data-refresh]').forEach((button) => {
      button.addEventListener('click', () => {
        state.optionsVersion = null;
        state.options = null;
        renderChoices();
        requestOptions();
      });
    });

    list.querySelectorAll('button[data-menu]').forEach((button) => {
      button.addEventListener('click', backToShelf);
    });
  }

  // ------------------------------------------------------------ 图鉴窗口

  const CODEX_TYPE_LABELS = {
    institution: '制度',
    custom: '风俗',
    place: '地点',
    secret: '秘闻',
    mechanic: '机制',
    creature: '生物',
    item: '物品',
  };

  function codexType(entry) {
    return String(entry.type ?? '').split('.').pop() || 'misc';
  }

  function openCodex() {
    state.codexOpen = true;
    state.codexType = state.codexType ?? 'all';
    renderCodexOverlay();

    if (wins && winCore) {
      wins.windows.codex.vis = true;
      wins = winCore.raiseWindow(wins, 'codex');
      applyWindows();
      saveWins();
    }
  }

  function closeCodex() {
    state.codexOpen = false;
    if (wins && winCore) {
      wins.windows.codex.vis = false;
      applyWindows();
      saveWins();
    }
  }

  function renderCodexOverlay() {
    const entries = state.codex?.entries ?? [];
    const types = [...new Set(entries.map(codexType))].sort();
    const activeType = state.codexType ?? 'all';
    const query = ($('codexSearch').value ?? '').trim();
    const selected = state.codexSelected;

    $('codexTypes').innerHTML = ['all', ...types]
      .map((type) => `<button type="button" class="codex-type${type === activeType ? ' is-on' : ''}" data-type="${type}">${type === 'all' ? '全部' : (CODEX_TYPE_LABELS[type] ?? type)}</button>`)
      .join('');

    $('codexTypes').querySelectorAll('[data-type]').forEach((button) => {
      button.addEventListener('click', () => {
        state.codexType = button.dataset.type;
        state.codexSelected = null;
        renderCodexOverlay();
      });
    });

    const list = entries.filter((entry) => {
      if (activeType !== 'all' && codexType(entry) !== activeType) return false;
      if (query === '') return true;
      return entry.summary.includes(query) || String(entry.body ?? '').includes(query);
    });

    $('codexList').innerHTML = list.length === 0
      ? '<li class="codex-item">没有匹配的条目</li>'
      : list.map((entry) => `<li class="codex-item${entry.id === selected ? ' is-on' : ''}" data-id="${esc(entry.id)}">${esc(entry.summary)}</li>`).join('');

    $('codexList').querySelectorAll('[data-id]').forEach((item) => {
      item.addEventListener('click', () => {
        state.codexSelected = item.dataset.id;
        renderCodexOverlay();
      });
    });

    const current = list.find((entry) => entry.id === selected) ?? list[0] ?? null;

    if (!current) {
      $('codexContent').innerHTML = '<p>从左侧选一个分类，或者换个关键词。</p>';
      return;
    }

    const tables = Object.entries(current.tables ?? {}).map(([name, table]) => {
      const rows = Array.isArray(table)
        ? table
        : Array.isArray(table.rows)
          ? table.rows
          : Object.entries(table);
      const header = Array.isArray(table?.columns) ? `<tr>${table.columns.map((cell) => `<th>${esc(cell)}</th>`).join('')}</tr>` : '';
      const body = rows.map((row) => `<tr>${(Array.isArray(row) ? row : [row]).map((cell) => `<td>${esc(String(cell))}</td>`).join('')}</tr>`).join('');
      return `<h4>${esc(name)}</h4><table class="codex-table">${header}${body}</table>`;
    }).join('');

    const sections = (current.sections ?? [])
      .map((section) => `<h4>${esc(section.heading ?? '')}</h4><p>${esc(section.body ?? '')}</p>`)
      .join('');

    const refs = (current.refs ?? []).map((id) => {
      const exists = entries.some((entry) => entry.id === id);
      return exists
        ? `<button type="button" class="codex-link" data-ref="${esc(id)}">${esc(id)}</button>`
        : `<span class="codex-link is-missing">${esc(id)}</span>`;
    }).join(' ');

    $('codexContent').innerHTML = `
      <h3>${esc(current.summary)}</h3>
      <p class="codex-meta">${esc(CODEX_TYPE_LABELS[codexType(current)] ?? codexType(current))}</p>
      ${current.brief ? `<p>${esc(current.brief)}</p>` : ''}
      ${current.detail ? `<p>${esc(current.detail)}</p>` : ''}
      ${tables}
      ${sections}
      ${refs ? `<p class="codex-refs">相关：${refs}</p>` : ''}`;

    $('codexContent').querySelectorAll('[data-ref]').forEach((button) => {
      button.addEventListener('click', () => {
        state.codexSelected = button.dataset.ref;
        state.codexType = 'all';
        renderCodexOverlay();
      });
    });
  }

  function renderPanels() {
    const { view } = state;

    const flagsBody = $('tabBody');
    if (flagsBody) {
      flagsBody.innerHTML = view.flags.length === 0
        ? '<div class="flag-row"><span>还没有记录</span></div>'
        : view.flags.map((flag) => `<div class="flag-row"><b>${esc(flag.label)}</b><span class="flag-value">${esc(formatValue(flag.value))}</span></div>`).join('');
    }

    const cluesBody = $('clueBody');
    if (cluesBody) {
      cluesBody.innerHTML = view.clues.length === 0
        ? '<div class="flag-row"><span>还没有线索</span></div>'
        : view.clues.map((clue) => `<div class="clue-item"><b>${esc(clue.name)}</b><p>${esc(clue.description ?? '')}</p></div>`).join('');
    }

    const journalBody = $('journalBody');
    if (journalBody) {
      if (!state.journal) {
        journalBody.innerHTML = '<div class="flag-row"><span>载入中……</span></div>';
        api('/api/journal?limit=20')
          .then((journal) => {
            state.journal = journal;
            renderPanels();
          })
          .catch(() => {
            journalBody.innerHTML = '<div class="flag-row"><span>读不到日志</span></div>';
          });
      } else {
        journalBody.innerHTML = state.journal.entries.length === 0
          ? '<div class="flag-row"><span>还没有日志</span></div>'
          : state.journal.entries.map((entry) => `<div class="journal-line"><span>#${entry.turn}</span>${esc(entry.text.split('\n')[0])}</div>`).join('');
      }
    }
  }

  // ------------------------------------------------------------ 设置

  function saveName() {
    return $('saveName').value.trim();
  }

  function refreshSaves() {
    api('/api/saves')
      .then((result) => {
        const list = $('saveList');
        if (!result.ok) {
          list.innerHTML = `<div>读列表失败：${esc(result.error.message)}</div>`;
          return;
        }
        if (result.value.length === 0) {
          list.innerHTML = '<div>还没有存档</div>';
          return;
        }
        list.innerHTML = result.value.map((meta) => `
          <div>${esc(meta.name ?? meta.id)} · 第 ${meta.turn} 回合
            <button type="button" data-load="${esc(meta.id)}">读</button>
          </div>`).join('');
        list.querySelectorAll('button[data-load]').forEach((button) => {
          button.addEventListener('click', () => loadGame(button.dataset.load));
        });
      })
      .catch((error) => toast(`读列表失败：${error.message}`));
  }

  function loadGame(name) {
    api('/api/load', { name: name || saveName() })
      .then((payload) => {
        if (!payload.result.ok) {
          toast(`读档失败：${payload.result.error.message}`);
          return;
        }
        state.journal = null;
        applyPayload(payload);
        toast('已读档');
      })
      .catch((error) => toast(`读档失败：${error.message}`));
  }

  // ------------------------------------------------------------ 绑定


  // ------------------------------------------------------------ 浮动窗口（MDI）

  const WIN_KEY = 'storybook.windows.v7';
  let winCore = null;
  let wins = null;
  let winReady = false;
  let winDrag = null;
  let lastViewport = null;

  function screenSize() {
    return { w: window.innerWidth, h: window.innerHeight };
  }

  function loadWins() {
    try {
      const raw = localStorage.getItem(WIN_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveWins() {
    try {
      localStorage.setItem(WIN_KEY, JSON.stringify(wins));
    } catch {
      // 忽略
    }
  }

  const WINDOW_CONTENTS = {
    clock: {
      mount(el) {
        const body = document.createElement('div');
        body.className = 'clock-body';
        body.innerHTML = '<div class="clock-main"><span class="clock-face" id="clockFace">◷ --</span><button type="button" class="clock-pause" id="clockPause" title="暂停/继续时间">暂停</button></div><div class="clock-bar"><i id="clockFill"></i></div>';
        el.appendChild(body);
        body.querySelector('#clockPause').addEventListener('click', (event) => {
          event.stopPropagation();
          togglePause();
        });
      },
    },
    quest: {
      mount(el) {
        const body = document.createElement('div');
        body.className = 'quest-body';
        el.appendChild(body);
      },
    },
    map: {
      mount(el) {
        const body = document.createElement('div');
        body.className = 'map-body';
        el.appendChild(body);
      },
    },
    minimap: {
      mount(el) {
        const body = document.createElement('div');
        body.className = 'map-body';
        el.appendChild(body);
      },
    },
    stress: {
      mount(el) {
        const root = document.createElement('div');
        root.className = 'stress-root';
        root.innerHTML = `
          <div class="stress-bar">
            <button type="button" id="stressStart">启动子程序</button>
            <button type="button" id="stressStop" disabled>停止</button>
            <button type="button" id="stressPing" disabled>母程序点击子程序</button>
            <button type="button" id="stressBurst" disabled>母程序连发 5 次</button>
            <span class="stress-status" id="stressStatus">子程序未启动</span>
          </div>
          <div class="stress-host-log" id="stressHostLog" aria-live="polite"></div>
          <iframe class="stress-frame" id="stressFrame" sandbox="allow-scripts allow-same-origin" title="压力测试子程序"></iframe>`;
        el.appendChild(root);

        const frame = root.querySelector('#stressFrame');
        const startButton = root.querySelector('#stressStart');
        const stopButton = root.querySelector('#stressStop');
        const pingButton = root.querySelector('#stressPing');
        const burstButton = root.querySelector('#stressBurst');
        const statusNode = root.querySelector('#stressStatus');
        const logNode = root.querySelector('#stressHostLog');
        let childOrigin = null;
        let parentSeq = 0;
        let childReady = false;

        function append(text) {
          const line = document.createElement('div');
          line.className = 'stress-log-line';
          line.textContent = '[母程序 ' + new Date().toLocaleTimeString() + '] ' + text;
          logNode.appendChild(line);
          logNode.scrollTop = logNode.scrollHeight;
          while (logNode.children.length > 200) logNode.firstElementChild.remove();
        }

        function setStatus(text) {
          statusNode.textContent = text;
        }

        function setOnline(online) {
          childReady = online;
          pingButton.disabled = !online;
          burstButton.disabled = !online;
        }

        function envelope(type, payload, id) {
          const message = { protocol: 'storybook-window/1', channel: 'stress', type, payload: payload ?? {} };
          if (id) message.id = id;
          return message;
        }

        function sendToChild(type, payload, id) {
          if (!childOrigin || !frame.contentWindow) return false;
          frame.contentWindow.postMessage(envelope(type, payload, id), childOrigin);
          return true;
        }

        window.addEventListener('message', (event) => {
          if (event.source !== frame.contentWindow) return;
          if (childOrigin && event.origin !== childOrigin) return;
          const data = event.data ?? {};
          if (data.protocol !== 'storybook-window/1' || data.channel !== 'stress') return;

          if (data.type === 'ready') {
            setOnline(true);
            setStatus('子程序已就绪');
            append('收到子程序 ready（' + event.origin + '）');
          } else if (data.type === 'child-click') {
            append('收到子程序点击 ' + data.id + '：' + JSON.stringify(data.payload));
            sendToChild('parent-ack', { ack: data.id, at: Date.now() }, data.id);
            append('已向子程序回执 parent-ack ' + data.id);
          } else if (data.type === 'child-ack') {
            append('收到子程序确认 child-ack ' + data.id + '：' + JSON.stringify(data.payload));
          }
        });

        startButton.addEventListener('click', async () => {
          startButton.disabled = true;
          append('请求启动子程序…');
          try {
            const info = await api('/api/lab/stress/start', {});
            childOrigin = new URL(info.url).origin;
            setOnline(false);
            frame.src = info.url;
            setStatus('子程序启动中…');
            append('子程序已启动：' + info.url + '（pid ' + info.pid + (info.reused ? '，复用' : '') + '）');
            stopButton.disabled = false;
          } catch (error) {
            append('启动失败：' + error.message);
            setStatus('启动失败');
            toast('启动压力测试失败：' + error.message);
          } finally {
            startButton.disabled = false;
          }
        });

        stopButton.addEventListener('click', async () => {
          stopButton.disabled = true;
          try {
            await api('/api/lab/stress/stop', {});
            append('已停止子程序');
            setStatus('子程序已停止');
          } catch (error) {
            append('停止失败：' + error.message);
          }
          childOrigin = null;
          setOnline(false);
          frame.src = 'about:blank';
          stopButton.disabled = true;
        });

        pingButton.addEventListener('click', () => {
          if (!childReady) return;
          const id = 'p' + (++parentSeq);
          append('母程序：我点击了子程序（' + id + '）');
          sendToChild('parent-click', { at: Date.now(), by: 'host' }, id);
        });

        burstButton.addEventListener('click', () => {
          if (!childReady) return;
          for (let i = 0; i < 5; i += 1) {
            const id = 'p' + (++parentSeq);
            append('母程序：连发点击（' + id + '）');
            sendToChild('parent-click', { at: Date.now(), by: 'host', burst: i + 1 }, id);
          }
        });

        append('窗口已就绪。点击「启动子程序」会开始一个独立 Node 进程。');
      },
    },
    codex: {
      mount(el) {
        el.classList.add('codex-panel');
        const overlay = document.getElementById('codexOverlay');
        if (overlay) {
          overlay.hidden = false;
          el.appendChild(overlay);
        }
      },
    },
  };

  const EMBED_FRAMES = new Map();

  function mountWindowContent(el, id) {
    const meta = winCore.REGISTRY?.get?.(id);
    const key = meta?.content ?? id;
    if (!hookEnabled(meta, key)) return;
    const hook = WINDOW_CONTENTS[key];
    if (!hook || el.dataset.mounted === '1') return;
    hook.mount?.(el, {});
    el.dataset.mounted = '1';
  }

  function hookEnabled(meta, key) {
    if (!meta) return false;
    if (meta.kind === 'embed') return false;
    return Boolean(WINDOW_CONTENTS[key]);
  }

  function mountEmbed(el, id) {
    const meta = winCore.REGISTRY?.get?.(id);
    if (!meta || meta.kind !== 'embed' || el.dataset.mounted === '1') return;
    const frame = document.createElement('iframe');
    frame.className = 'embed-frame';
    frame.src = meta.src ?? 'about:blank';
    frame.sandbox = 'allow-scripts';
    frame.title = meta.title;
    el.appendChild(frame);
    EMBED_FRAMES.set(id, frame);
    el.dataset.mounted = '1';

    window.addEventListener('message', (event) => {
      if (event.source !== frame.contentWindow) return;
      const data = event.data ?? {};
      if (data.type === 'ready') sendEmbedState(frame);
      if (data.type === 'command' && data.command) sendCommand(data.command);
    });

    frame.addEventListener('load', () => sendEmbedState(frame));
  }

  function embedPacket() {
    if (!state.view) return null;
    const view = state.view;
    return {
      type: 'state',
      contentId: state.contentId,
      sceneId: view.sceneId,
      sceneTitle: view.sceneTitle,
      version: view.version,
      tick: view.tick,
      day: view.day,
      phase: view.phase,
      time: view.scene?.time ?? null,
      paused: state.paused,
      finished: Boolean(state.finished),
      canWait: Boolean(view.canWait),
      scope: view.scene?.scope ?? null,
      zones: view.scene?.zones ?? [],
      exits: view.scene?.exits ?? [],
      clocks: view.clocks ?? [],
      clues: view.clues ?? [],
      flags: view.flags ?? [],
      inventory: view.inventory ?? [],
      relationships: view.relationships ?? [],
      entities: (view.scene?.entities ?? []).map((entity) => ({
        id: entity.id, name: entity.name, kind: entity.kind, at: entity.at,
      })),
      choices: (view.choices ?? []).map((choice) => ({ id: choice.id, label: choice.label, kind: choice.kind })),
    };
  }

  function sendEmbedState(frame) {
    const packet = embedPacket();
    if (!packet) return;
    frame.contentWindow?.postMessage(packet, '*');
  }

  function broadcastEmbedState() {
    for (const frame of EMBED_FRAMES.values()) sendEmbedState(frame);
  }

  function winEl(id) {
    return document.querySelector('[data-dock="' + id + '"]');
  }

  function boundsOf() {
    return winCore.worldBounds(wins);
  }

  function applyWorldTransform() {
    const world = $('world');
    if (!world) return;

    const cam = wins.camera;
    world.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.zoom + ')';
  }

  function applyWindows() {
    for (const id of winCore.WINDOW_IDS) {
      const el = winEl(id);
      if (!el) continue;
      const win = wins.windows[id];
      el.classList.add('win');
      el.style.left = win.x + 'px';
      el.style.top = win.y + 'px';
      el.style.width = win.w + 'px';
      el.style.height = win.h + 'px';
      el.style.zIndex = String(win.z);
      el.style.display = win.vis ? 'flex' : 'none';
      el.classList.toggle('is-min', win.min);
      el.classList.toggle('is-frameless', Boolean(winCore.REGISTRY?.get?.(id)?.frameless));
    }
    applyWorldTransform();
  }

  function ensureChrome(el, id) {
    const icon = winCore.WINDOW_ICONS?.[id] ?? '▫';
    let bar = el.querySelector(':scope > .win-bar');

    if (!bar) {
      const head = el.querySelector(':scope > .panel-head');
      bar = document.createElement('div');
      bar.className = 'win-bar';

      const mark = document.createElement('span');
      mark.className = 'win-icon';
      mark.dataset.icon = 'window.' + id;
      mark.textContent = icon;
      bar.appendChild(mark);

      const title = document.createElement('span');
      title.className = 'win-title';
      title.textContent = winCore.WINDOW_TITLES[id];
      bar.appendChild(title);

      if (head) {
        const extra = document.createElement('span');
        extra.className = 'win-extra';
        for (const child of [...head.children]) {
          if (child.tagName === 'H2') continue;
          extra.appendChild(child);
        }
        bar.appendChild(extra);
        head.style.display = 'none';
      }

      el.prepend(bar);
    }

    if (!bar.querySelector('.win-actions')) {
      const actions = document.createElement('span');
      actions.className = 'win-actions';

      const min = document.createElement('button');
      min.type = 'button';
      min.className = 'win-btn';
      min.textContent = '—';
      min.title = '最小化';
      min.addEventListener('click', (event) => {
        event.stopPropagation();
        wins = winCore.toggleMin(wins, id);
        saveWins();
        applyWindows();
      });
      actions.appendChild(min);

      bar.appendChild(actions);
    }

    if (!el.querySelector(':scope > .win-resize')) {
      const grip = document.createElement('div');
      grip.className = 'win-resize';
      grip.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();

        const startX = event.clientX;
        const startY = event.clientY;
        const origin = { w: wins.windows[id].w, h: wins.windows[id].h };
        wins = winCore.raiseWindow(wins, id);
        applyWindows();

        const onMove = (moveEvent) => {
          wins = winCore.resizeWindow(wins, id, origin.w + moveEvent.clientX - startX, origin.h + moveEvent.clientY - startY);
          applyWindows();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          saveWins();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp, { once: true });
      });
      el.appendChild(grip);
    }

    if (!el.querySelector(':scope > .win-body')) {
      const body = document.createElement('div');
      body.className = 'win-body';
      for (const child of [...el.children]) {
        if (child.classList.contains('win-bar')) continue;
        if (child.classList.contains('win-resize')) continue;
        if (child.classList.contains('panel-head')) continue;
        body.appendChild(child);
      }
      el.appendChild(body);
    }

    return bar;
  }

  function installWindowDrag() {
    for (const id of winCore.WINDOW_IDS) {
      const el = winEl(id);
      if (!el) continue;
      const bar = el.querySelector(':scope > .win-bar');
      const frameless = Boolean(winCore.REGISTRY?.get?.(id)?.frameless);
      const handle = bar ?? (frameless ? el : null);
      if (!handle) continue;

      handle.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        if (event.target.closest('button, input, select, a')) return;

        event.preventDefault();
        window.getSelection()?.removeAllRanges();

        const rect = el.getBoundingClientRect();
        // 抓取偏移是"屏幕像素"；相机移动时用实时相机换算，避免脱手/偏移
        const grabX = event.clientX - rect.left;
        const grabY = event.clientY - rect.top;

        wins = winCore.raiseWindow(wins, id);
        applyWindows();
        handle.setPointerCapture?.(event.pointerId);
        document.body.classList.add('is-dragging');

        const move = (moveEvent) => {
          const zoom = wins.camera.zoom || 1;
          const left = moveEvent.clientX - grabX;
          const top = moveEvent.clientY - grabY;
          wins = winCore.moveWindow(wins, id, (left - wins.camera.x) / zoom, (top - wins.camera.y) / zoom);
          applyWindows();
        };

        const up = () => {
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', up);
          handle.removeEventListener('pointercancel', up);
          document.body.classList.remove('is-dragging');
          saveWins();
        };

        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
        handle.addEventListener('pointercancel', up);
      });
    }
  }

  function closeWinManager() {
    document.querySelectorAll('.panel-manager').forEach((node) => node.remove());
  }

  function openWinManager() {
    closeWinManager();

    const drawer = document.createElement('div');
    drawer.className = 'panel-manager';
    drawer.addEventListener('click', (event) => event.stopPropagation());

    const title = document.createElement('div');
    title.className = 'pm-title';
    title.textContent = '窗口';
    drawer.appendChild(title);

    for (const id of winCore.WINDOW_IDS) {
      const win = wins.windows[id];
      const row = document.createElement('div');
      row.className = 'pm-row';

      const name = document.createElement('span');
      name.className = 'pm-name';
      name.textContent = winCore.WINDOW_TITLES[id];
      row.appendChild(name);

      const min = document.createElement('button');
      min.type = 'button';
      min.className = 'pm-hide';
      min.textContent = win.min ? '展开' : '最小化';
      min.addEventListener('click', () => {
        wins = winCore.toggleMin(wins, id);
        saveWins();
        applyWindows();
        openWinManager();
      });
      row.appendChild(min);

      drawer.appendChild(row);
    }

    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'pm-hide';
    reset.style.margin = '8px 6px 2px';
    reset.textContent = '重置所有窗口';
    reset.addEventListener('click', () => {
      wins = winCore.defaultWindows(screenSize());
      saveWins();
      applyWindows();
      closeWinManager();
    });
    drawer.appendChild(reset);

    document.body.appendChild(drawer);

    const rect = document.getElementById('btnPanelManager')?.getBoundingClientRect();
    if (rect) {
      drawer.style.left = Math.max(8, Math.min(window.innerWidth - 280, rect.left - 200)) + 'px';
      drawer.style.top = rect.bottom + 8 + 'px';
    }
  }

  function viewportSize() {
    return { w: window.innerWidth, h: window.innerHeight };
  }

  const CAMERA_KEY = 'storybook.camera.v1';

  function loadCameraConfig() {
    try {
      const raw = localStorage.getItem(CAMERA_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        speed: Number.isFinite(parsed.speed) ? Math.max(0.3, Math.min(3, parsed.speed)) : 1,
        inertia: Number.isFinite(parsed.inertia) ? Math.max(0, Math.min(0.95, parsed.inertia)) : 0.55,
      };
    } catch {
      return { speed: 1, inertia: 0.55 };
    }
  }

  function saveCameraConfig(config) {
    try { localStorage.setItem(CAMERA_KEY, JSON.stringify(config)); } catch { /* ignore */ }
  }

  function applyCameraInputs(config) {
    const speed = document.getElementById('camSpeed');
    const inertia = document.getElementById('camInertia');
    if (speed) speed.value = String(config.speed);
    if (inertia) inertia.value = String(config.inertia);
    const speedText = document.getElementById('camSpeedValue');
    const inertiaText = document.getElementById('camInertiaValue');
    if (speedText) speedText.textContent = config.speed.toFixed(1) + '×';
    if (inertiaText) inertiaText.textContent = Math.round(config.inertia * 100) + '%';
  }

  function bindCameraSettings(getConfig, setConfig) {
    const speed = document.getElementById('camSpeed');
    const inertia = document.getElementById('camInertia');
    if (!speed || !inertia) return;
    speed.addEventListener('input', () => {
      const next = { ...getConfig(), speed: Number(speed.value) };
      setConfig(next);
      saveCameraConfig(next);
      applyCameraInputs(next);
    });
    inertia.addEventListener('input', () => {
      const next = { ...getConfig(), inertia: Number(inertia.value) };
      setConfig(next);
      saveCameraConfig(next);
      applyCameraInputs(next);
    });
  }

  function closeLocator() {
    document.querySelectorAll('.locator-menu').forEach((node) => node.remove());
  }

  function focusWindow(id) {
    const win = wins.windows[id];
    if (!win) return;
    const view = viewportSize();

    if (!win.vis) {
      wins = winCore.toggleVis(wins, id);
    }
    wins = winCore.raiseWindow(wins, id);

    const zoom = wins.camera.zoom || 1;
    const x = view.w / 2 - (win.x + win.w / 2) * zoom;
    const y = view.h / 2 - (win.y + win.h / 2) * zoom;
    wins.camera = winCore.clampCamera({ zoom, x, y });

    applyWindows();
    saveWins();
    closeLocator();
  }

  function openLocator() {
    closeLocator();

    const menu = document.createElement('div');
    menu.className = 'locator-menu';
    menu.addEventListener('click', (event) => event.stopPropagation());

    for (const id of winCore.WINDOW_IDS) {
      const def = winCore.REGISTRY.get(id);
      const win = wins.windows[id];
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'locator-item' + (win?.vis ? '' : ' is-hidden');
      item.innerHTML = '<span class="locator-icon">' + esc(def?.icon ?? '▫') + '</span><span>' + esc(winCore.WINDOW_TITLES[id]) + '</span>' + (win?.vis ? '' : '<em>隐藏</em>');
      item.addEventListener('click', () => focusWindow(id));
      menu.appendChild(item);
    }

    document.body.appendChild(menu);

    const btn = document.getElementById('btnLocator');
    if (btn) {
      const rect = btn.getBoundingClientRect();
      menu.style.left = rect.left + 'px';
      menu.style.top = (rect.bottom + 6) + 'px';
    }
  }

  async function initDock() {
    if (winReady) return;
    winReady = true;

    try {
      winCore = await import('./windows-core.mjs');
    } catch (error) {
      winReady = false;
      toast('窗口模块没加载：' + error.message);
      return;
    }

    const screen = $('gameScreen');
    for (const zone of [...document.querySelectorAll('.zone[data-zone]')]) {
      for (const panel of [...zone.querySelectorAll(':scope > [data-dock]')]) {
        screen.appendChild(panel);
      }
      zone.remove();
    }

    let world = $('world');
    if (!world) {
      world = document.createElement('div');
      world.id = 'world';
      world.className = 'world';
      screen.appendChild(world);
    }
    world.style.width = winCore.WORLD.w + 'px';
    world.style.height = winCore.WORLD.h + 'px';

    for (const panel of [...screen.querySelectorAll(':scope > [data-dock]')]) {
      world.appendChild(panel);
    }

    // 注册表里声明了但 HTML 里没有的窗口：按需创建空面板（内容由 WINDOW_CONTENTS 钩子挂载）
    for (const id of winCore.WINDOW_IDS) {
      if (winEl(id)) continue;
      const panel = document.createElement('section');
      panel.className = 'panel';
      panel.dataset.dock = id;
      world.appendChild(panel);
    }

    wins = winCore.normalizeWindows(loadWins(), viewportSize());
    wins.camera = winCore.clampCamera(wins.camera);

    for (const id of winCore.WINDOW_IDS) {
      const el = winEl(id);
      if (!el) continue;
      const def = winCore.REGISTRY?.get?.(id);
      if (def?.kind === 'embed') mountEmbed(el, id);
      else mountWindowContent(el, id);
      if (def?.frameless) {
        el.classList.add('is-frameless');
        continue;
      }
      ensureChrome(el, id);
      if (id !== 'scene') {
        el.addEventListener('pointerdown', () => {
          wins = winCore.raiseWindow(wins, id);
          applyWindows();
        });
      }
    }

    // 镜头设置（可在设置里调）
    const cameraConfig = loadCameraConfig();
    applyCameraInputs(cameraConfig);

    // 方向键 / WASD：带加速度与惯性
    const held = new Set();
    let velocity = { x: 0, y: 0 };
    let raf = 0;
    let lastTime = 0;

    const dirOf = () => {
      let x = 0;
      let y = 0;
      if (held.has('a') || held.has('arrowleft')) x += 1;
      if (held.has('d') || held.has('arrowright')) x -= 1;
      if (held.has('w') || held.has('arrowup')) y += 1;
      if (held.has('s') || held.has('arrowdown')) y -= 1;
      return { x, y };
    };

    const stepCamera = (time) => {
      if (!lastTime) lastTime = time;
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;

      const dir = dirOf();
      const maxSpeed = 1500 * cameraConfig.speed;
      const friction = 8 - 7 * cameraConfig.inertia;

      for (const axis of ['x', 'y']) {
        const target = dir[axis] * maxSpeed;
        if (dir[axis] !== 0) {
          velocity[axis] += (target - velocity[axis]) * Math.min(1, 12 * dt);
        } else {
          velocity[axis] *= Math.exp(-friction * dt);
        }
      }

      if (Math.abs(velocity.x) > 1 || Math.abs(velocity.y) > 1) {
        wins.camera.x += velocity.x * dt;
        wins.camera.y += velocity.y * dt;
        wins.camera = winCore.clampCamera(wins.camera);
        applyWindows();
      } else {
        velocity = { x: 0, y: 0 };
      }

      if (held.size > 0 || Math.abs(velocity.x) > 1 || Math.abs(velocity.y) > 1) {
        raf = requestAnimationFrame(stepCamera);
      } else {
        raf = 0;
        lastTime = 0;
        saveWins();
      }
    };

    const kick = () => {
      if (!raf) {
        lastTime = 0;
        raf = requestAnimationFrame(stepCamera);
      }
    };

    window.addEventListener('keydown', (event) => {
      if (event.target && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
      const key = event.key.toLowerCase();
      if (key === 'home' || key === 'f') {
        event.preventDefault();
        wins.camera = winCore.overviewCamera(wins, viewportSize());
        applyWindows();
        saveWins();
        return;
      }
      if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) return;
      event.preventDefault();
      held.add(key);
      kick();
    });

    window.addEventListener('keyup', (event) => {
      held.delete(event.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      held.clear();
      document.body.classList.remove('alt-select');
    });

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Alt') {
        event.preventDefault();
        document.body.classList.add('alt-select');
      }
    });
    window.addEventListener('keyup', (event) => {
      if (event.key === 'Alt') document.body.classList.remove('alt-select');
    });

    // 滚轮缩放（以鼠标为中心）
    screen.addEventListener('wheel', (event) => {
      if (event.target.closest && event.target.closest('.win') && !event.ctrlKey) return;
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0012);
      wins.camera = winCore.zoomAt(wins.camera, viewportSize(), event.clientX, event.clientY, factor, boundsOf());
      applyWindows();
      saveWins();
    }, { passive: false });

    // 拖空白平移
    let panDrag = null;
    world.addEventListener('pointerdown', (event) => {
      if (event.target !== world) return;
      event.preventDefault();
      panDrag = { startX: event.clientX, startY: event.clientY, origin: { ...wins.camera } };
      document.body.classList.add('is-panning');
    });

    window.addEventListener('pointermove', (event) => {
      if (!panDrag) return;
      const zoom = wins.camera.zoom || 1;
      wins.camera = winCore.clampCamera({
        ...wins.camera,
        x: panDrag.origin.x + (event.clientX - panDrag.startX) / zoom,
        y: panDrag.origin.y + (event.clientY - panDrag.startY) / zoom,
      }, viewportSize());
      applyWindows();
    });

    window.addEventListener('pointerup', () => {
      if (!panDrag) return;
      panDrag = null;
      document.body.classList.remove('is-panning');
      saveWins();
    });

    lastViewport = viewportSize();

    window.addEventListener('resize', () => {
      // 窗口尺寸变化时保持视野中心不变（而不是锚在左上角）
      const next = viewportSize();
      const prev = lastViewport ?? next;
      const zoom = wins.camera.zoom || 1;
      const centerX = (prev.w / 2 - wins.camera.x) / zoom;
      const centerY = (prev.h / 2 - wins.camera.y) / zoom;

      wins.camera = winCore.clampCamera({
        zoom,
        x: next.w / 2 - centerX * zoom,
        y: next.h / 2 - centerY * zoom,
      });
      lastViewport = next;
      applyWindows();
    });

    let locatorButton = document.getElementById('btnLocator');
    if (!locatorButton) {
      locatorButton = document.createElement('button');
      locatorButton.type = 'button';
      locatorButton.id = 'btnLocator';
      locatorButton.className = 'locator-btn';
      locatorButton.title = '定位窗口';
      locatorButton.textContent = '◎';
      document.body.appendChild(locatorButton);
    }
    locatorButton.addEventListener('click', (event) => {
      event.stopPropagation();
      openLocator();
    });

    let button = document.getElementById('btnPanelManager');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.id = 'btnPanelManager';
      button.className = 'panel-manager-btn';
      document.body.appendChild(button);
    }
    button.textContent = '窗口';
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      openWinManager();
    });

    installWindowDrag();
    if (state.map) renderMapWindows();
    if (state.questbook) renderQuestbook();
    renderClock();
    broadcastEmbedState();

    document.addEventListener('click', closeWinManager);
    document.addEventListener('click', closeLocator);

    bindCameraSettings(() => cameraConfig, (next) => Object.assign(cameraConfig, next));

    applyWindows();
  }

  function bind() {

    $('btnWait').addEventListener('click', () => sendCommand({ kind: 'wait' }));

    $('activityExit').addEventListener('click', () => sendCommand({ kind: 'activity.exit' }));

    const sendIntent = () => {
      if (state.thinking) return;
      const input = $('intentInput');
      const text = input?.value.trim();
      if (!text) return;
      input.value = '';
      sendText(text);
    };

    $('btnObserve').addEventListener('click', () => {
      if (state.thinking) return;
      if (state.paused) {
        toast('时间已暂停：先点钟表上的「继续」。');
        return;
      }
      setThinking(true);
      api('/api/observe', {})
        .then(applyPayload)
        .catch((error) => toast('观察失败：' + error.message))
        .finally(() => setThinking(false));
    });

    $('intentSend').addEventListener('click', sendIntent);
    $('intentInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') sendIntent();
    });

    initDock().catch(() => {});

    $('codexCorner').addEventListener('click', openCodex);
    $('codexClose').addEventListener('click', closeCodex);
    $('codexSearch').addEventListener('input', () => renderCodexOverlay());
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.codexOpen) closeCodex();
    });

    $('bookBack').addEventListener('click', () => {
      state.shelfBook = null;
      go('shelf');
    });
    $('btnMenuBack').addEventListener('click', backToShelf);

    $('btnSave').addEventListener('click', () => {
      api('/api/save', { name: saveName() || undefined })
        .then((payload) => {
          if (!payload.result.ok) {
            toast(`存档失败：${payload.result.error.message}`);
            return;
          }
          toast(`已存档：${payload.result.value.id}`);
          refreshSaves();
        })
        .catch((error) => toast(`存档失败：${error.message}`));
    });

    $('btnLoad').addEventListener('click', () => {
      const name = saveName();
      if (!name) {
        refreshSaves();
        return;
      }
      loadGame(name);
    });

    $('btnSaves').addEventListener('click', refreshSaves);



    document.addEventListener('keydown', (event) => {
      if (state.screen !== 'story') return;
      if (event.target instanceof HTMLInputElement) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key >= '1' && event.key <= '9') {
        const index = Number(event.key) - 1;
        const choice = state.view?.choices?.[index];
        if (choice) sendCommand({ kind: 'choose', choiceId: choice.id });
        return;
      }
      if (event.key === '0' && state.view?.canWait) sendCommand({ kind: 'wait' });
    });
  }

  // ------------------------------------------------------------ 启动

  function boot() {
    fitStage();
    if (state.offline) {
      applyPayload(window.__STORY__);
      bind();
      toast('静态预览：只读');
      return;
    }
    api('/api/bootstrap')
      .then((payload) => {
        applyPayload(payload);
        bind();
      })
      .catch((error) => { showFatal('boot: ' + error.message); toast(`连不上服务：${error.message}`); });
  }

  boot();
})();
