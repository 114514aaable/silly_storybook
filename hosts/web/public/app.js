/* Storybook Web 宿主：只渲染投影、只发命令。原生 JS，无框架。 */

(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const GLYPHS = { move: '走', talk: '说', search: '搜', use: '用', wait: '等', custom: '·' };

  const state = {
    view: null,
    theme: null,
    outcome: null,
    finished: false,
    panel: 'flags',
    journal: null,
    saves: null,
    offline: Boolean(window.__STORY__),
  };

  // ------------------------------------------------------------ 工具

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
    if (!response.ok) throw new Error(payload?.error?.message ?? `HTTP ${response.status}`);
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

  // ------------------------------------------------------------ 固定画布

  const STAGE = { width: 1440, height: 900 };

  function fitStage() {
    const scale = Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height, 1);
    const app = document.getElementById('app');
    if (app) app.style.zoom = String(scale);
  }

  window.addEventListener('resize', fitStage);

  // ------------------------------------------------------------ 数据入口

  function applyPayload(payload) {
    if (!payload) return;
    if (payload.view) state.view = payload.view;
    if (payload.theme) state.theme = payload.theme;
    if (typeof payload.finished === 'boolean') state.finished = payload.finished;
    if (payload.outcome) state.outcome = payload.outcome;
    else if ('lastOutcome' in payload) state.outcome = payload.lastOutcome;
    if (payload.title) document.title = `${payload.title} · Storybook`;
    render();
  }

  function sendCommand(command) {
    if (state.offline) {
      toast('静态预览：按钮不可用');
      return;
    }
    const body = { command: { ...command, expectedVersion: state.view.version } };
    api('/api/command', body)
      .then(applyPayload)
      .then(() => {
        if (state.outcome?.error) toast(`${state.outcome.error.code}：${state.outcome.error.message}`);
      })
      .catch((error) => toast(`请求失败：${error.message}`));
  }

  // ------------------------------------------------------------ 渲染

  function applyTheme() {
    const location = state.view.scene.scope.id;
    const theme = state.theme.locations[location] ?? { from: '#12161f', to: '#1d2430', accent: '#8fa6c4' };
    const root = document.documentElement.style;
    root.setProperty('--bg-from', theme.from);
    root.setProperty('--bg-to', theme.to);
    root.setProperty('--accent', theme.accent);
  }

  function renderStatus() {
    const { view } = state;
    $('storyPhase').textContent = view.phase;
    $('storyDay').textContent = `第 ${view.day} 天`;
    $('logicalTick').textContent = String(view.tick);
    $('clueCount').textContent = String(view.clues.length);

    const clockList = $('clockList');
    clockList.innerHTML = view.clocks.map((clock) => {
      const color = state.theme.clocks[clock.id]?.color ?? 'var(--accent)';
      const ratio = Math.max(0, Math.min(1, clock.value / clock.max));
      const full = clock.value >= clock.max;
      return `
        <div class="clock${full ? ' is-full' : ''}" style="--clock-color:${esc(color)}">
          <span class="clock-name">${esc(clock.name)}</span>
          <span class="clock-value">${clock.value}/${clock.max}</span>
          <span class="clock-track"><span class="clock-fill" style="width:${ratio * 100}%;background:${esc(color)};color:${esc(color)}"></span></span>
        </div>`;
    }).join('');

    const relationList = $('relationList');
    relationList.innerHTML = view.relationships.length === 0
      ? '<div class="relation"><span>关系</span><b>还没有</b></div>'
      : view.relationships.map((relation) => `
          <div class="relation"><span>${esc(relation.name)}</span><b>${relation.value >= 0 ? '+' : ''}${relation.value}</b></div>
        `).join('');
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

    $('npcRow').innerHTML = scene.entities.map((entity) => {
      const look = state.theme.npcs[entity.id] ?? { color: '#8fa6c4', initial: entity.name.slice(0, 1) };
      return `
        <div class="npc">
          <span class="npc-avatar" style="background:${esc(look.color)}">${esc(look.initial)}</span>
          <span>
            <span class="npc-name">${esc(entity.name)}</span><br>
            <span class="npc-detail">${esc(entity.detail ?? '')}</span>
          </span>
        </div>`;
    }).join('');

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

  function renderDialogue() {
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

    node.innerHTML = paragraphs + feedbackLines(outcome.feedback, new Set(outcome.feedback.deltas.map((delta) => delta.reason))) + roll + error;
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
    const empty = Math.max(0, 5 - view.clues.length);
    for (let index = 0; index < empty; index += 1) {
      slots.push('<div class="slot is-empty">＋</div>');
    }
    $('slots').innerHTML = slots.join('');
    $('bagHint').textContent = `${view.clues.length} 件`;
  }

  function renderChoices() {
    const { view } = state;
    const choices = view.choices;
    const buttons = choices.map((choice, index) => {
      const glyph = state.theme.actions[choice.kind] ?? GLYPHS[choice.kind] ?? '·';
      const dc = choice.check ? `<span class="choice-dc">DC ${choice.check.dc}</span>` : '';
      return `
        <button type="button" class="choice" data-choice="${esc(choice.id)}" data-kind="${esc(choice.kind)}" ${state.finished ? 'disabled' : ''}>
          <span class="choice-glyph">${esc(glyph)}</span>
          <span class="choice-label">${esc(choice.label)}</span>
          ${dc}
          <span class="choice-key">${index + 1}</span>
        </button>`;
    });

    if (view.canWait) {
      // 等待是常驻按钮，放在「选项」标题栏，不占列表位置。
      $('btnWait').disabled = state.finished;
    } else {
      $('btnWait').disabled = true;
    }

    if (buttons.length === 0) {
      buttons.push('<div class="line" style="opacity:.5">故事到这里，没有可以做的事了。</div>');
    }

    const list = $('choiceList');
    list.innerHTML = buttons.join('');
    list.querySelectorAll('button[data-choice]').forEach((button) => {
      button.addEventListener('click', () => sendCommand({ kind: 'choose', choiceId: button.dataset.choice }));
    });
  }

  function renderPanels() {
    const { view } = state;
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.panel === state.panel);
    });

    const body = $('tabBody');

    if (state.panel === 'flags') {
      const flags = view.flags;
      body.innerHTML = flags.length === 0
        ? '<div class="flag-row"><span>还没有记录</span></div>'
        : flags.map((flag) => `<div class="flag-row"><b>${esc(flag.label)}</b><span class="flag-value">${esc(formatValue(flag.value))}</span></div>`).join('');
      return;
    }

    if (state.panel === 'clues') {
      body.innerHTML = view.clues.length === 0
        ? '<div class="flag-row"><span>还没有线索</span></div>'
        : view.clues.map((clue) => `
            <div class="clue-item"><b>${esc(clue.name)}</b><p>${esc(clue.description ?? '')}</p></div>
          `).join('');
      return;
    }

    if (state.panel === 'journal') {
      if (!state.journal) {
        body.innerHTML = '<div class="flag-row"><span>载入中……</span></div>';
        api('/api/journal?limit=20')
          .then((journal) => {
            state.journal = journal;
            if (state.panel === 'journal') renderPanels();
          })
          .catch(() => {
            body.innerHTML = '<div class="flag-row"><span>读不到日志</span></div>';
          });
        return;
      }
      body.innerHTML = state.journal.entries.length === 0
        ? '<div class="flag-row"><span>还没有日志</span></div>'
        : state.journal.entries.map((entry) => `
            <div class="journal-line"><span>#${entry.turn}</span>${esc(entry.text.split('\n')[0])}</div>
          `).join('');
      return;
    }

    body.innerHTML = '<div class="map-empty">地图未开放</div>';
  }

  function render() {
    if (!state.view || !state.theme) return;
    applyTheme();
    renderStatus();
    renderScene();
    renderDialogue();
    renderBag();
    renderChoices();
    renderPanels();
    if (state.panel === 'journal') state.journal = null;
  }

  // ------------------------------------------------------------ 设置

  function saveName() {
    return $('saveName').value.trim();
  }

  function refreshSaves() {
    api('/api/saves')
      .then((result) => {
        state.saves = result;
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
          <div>${esc(meta.id)} · 第 ${meta.turn} 回合 · 第 ${meta.day} 天 ${esc(meta.phase)}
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
        toast(`已读档：${name || saveName()}`);
      })
      .catch((error) => toast(`读档失败：${error.message}`));
  }

  function bind() {
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.panel = tab.dataset.panel;
        if (state.panel === 'journal') state.journal = null;
        renderPanels();
        if (state.panel === 'journal') renderPanels();
      });
    });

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

    $('btnWait').addEventListener('click', () => sendCommand({ kind: 'wait' }));

    $('btnReset').addEventListener('click', () => {
      api('/api/reset', {})
        .then((payload) => {
          state.journal = null;
          applyPayload(payload);
          toast('新开一局');
        })
        .catch((error) => toast(`重开失败：${error.message}`));
    });

    $('btnFont').addEventListener('click', () => {
      document.body.classList.toggle('font-lg');
    });

    document.addEventListener('keydown', (event) => {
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
      .catch((error) => toast(`连不上服务：${error.message}`));
  }

  boot();
})();
