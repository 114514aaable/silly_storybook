/**
 * StoryRuntime：应用服务层（docs/07 模式 5）。
 *
 * 唯一写 StoryState 的地方：
 *   命令 → CommandRouter → rules 掷骰 → effects 结算 → 场景栈切换 → Outcome/View
 *
 * 时间分两套（模仿 RPG 的 Store.step / Timeline）：
 *   - logical：每个被接受的命令 +1，只在这里推；
 *   - story  ：只由内容里的 story.advance / story.set 推。
 *
 * 不 import fs / http / 宿主代码；持久化走注入的 repository。
 */

import { cloneState, revealedClues } from '../contracts/state.mjs';
import { assertValid } from '../contracts/schema.mjs';
import { ERROR_CODES, gameError } from '../contracts/errors.mjs';
import { feedbackSignalCount, hasVisibleFeedback, outcomeShape } from '../contracts/outcome.mjs';
import { err, ok } from '../contracts/result.mjs';
import { SAVE_PROTOCOL, validateSave } from '../contracts/save.mjs';
import { applyNarrativeEffects } from './effects.mjs';
import { availableActions, buildScenePacket, pickEntry, SceneStack, transitionOf } from './scenes.mjs';
import { parseCommand, resolveCommand } from './commands.mjs';
import { buildDialogueView, inspectEntity, journalOf } from './queries.mjs';
import { EventLog } from './events.mjs';
import { createRng } from './rng.mjs';
import { ActivityHost } from './activity-host.mjs';

function toChoice(action) {
  const choice = { id: action.id, label: action.label, kind: action.kind };
  if (action.check) choice.check = { dc: action.check.dc };
  return choice;
}

function replaySafe(command) {
  if (!command) return undefined;
  const copy = { ...command };
  delete copy.expectedVersion;
  // 只记录能重放的命令；格式错的那条命令本身不该污染事件流。
  return parseCommand(copy).ok ? copy : undefined;
}

export class StoryRuntime {
  #opened;

  constructor({ canon, content, state, stack, registry, rules, storyteller, repository = null, events = null, sceneId = null, activityPacks = [] }) {
    this.canon = canon;
    this.content = content;
    /** 只由本类写；宿主请用 view / query。 */
    this.state = state;
    this.stack = stack;
    this.sceneId = sceneId ?? content.start;
    this.registry = registry;
    this.rules = rules;
    this.storyteller = storyteller;
    this.repository = repository;
    this.events = events ?? EventLog.from([]);
    this.rng = this.#rngFor(state);
    this.activities = new ActivityHost({
      packs: activityPacks,
      state: this.state,
      roll: () => this.rng.d10(),
      applyEffects: (effects) => applyNarrativeEffects(this.state, effects),
    });
    this.lastOutcome = null;
    this.#opened = state.turn > 0;
  }

  // ------------------------------------------------------------ 只读视图

  get node() {
    return this.registry.get(this.sceneId);
  }

  get scene() {
    return buildScenePacket({ node: this.node, state: this.state, canon: this.canon });
  }

  get choices() {
    return availableActions(this.node, this.state).map(toChoice);
  }

  get finished() {
    return this.node.end === true;
  }

  get clues() {
    return revealedClues(this.state);
  }

  get view() {
    return this.query({ kind: 'view' });
  }

  availableAction(id) {
    return this.choices.find((choice) => choice.id === id) ?? null;
  }

  snapshot() {
    return {
      contentId: this.content.id,
      seed: this.state.seed,
      scene: this.sceneId,
      state: cloneState(this.state),
      stack: this.stack.frames,
      events: this.events.records,
    };
  }

  // --------------------------------------------------------------- 生命周期

  open(sceneId = this.content.start) {
    if (this.#opened) throw new Error('故事已经打开；读档请用 load()');

    this.sceneId = sceneId;
    this.stack = new SceneStack([]);
    const node = this.registry.get(sceneId);

    const entered = this.#enter(node);
    this.state.turn += 1;
    this.state.version += 1;

    const outcome = this.#entryOutcome(node, entered);
    this.lastOutcome = outcome;
    this.#opened = true;
    return { outcome, view: this.view };
  }

  execute(command) {
    const parsed = parseCommand(command);
    if (!parsed.ok) {
      return this.#reject(
        gameError(ERROR_CODES.COMMAND_INVALID, `命令格式不合法：${parsed.errors.join('；')}`, {
          hint: 'StoryCommand 只有 choose / move / talk / use / wait 五种。',
        }),
        { command },
      );
    }

    const versionReject = this.#checkVersion(command.expectedVersion, command);
    if (versionReject) return versionReject;

    // --- 活动：进行中时，叙事命令一律拒绝，只能走 activity.step / activity.exit
    if (command.kind === 'activity.step') return this.#activityStep(command);
    if (command.kind === 'activity.exit') return this.#activityExit(command);
    if (this.activities.active) {
      return this.#reject(
        gameError(ERROR_CODES.COMMAND_UNAVAILABLE, '正在活动中，先完成或退出活动。', {
          hint: '发送 activity.step 或 activity.exit。',
        }),
        { command },
      );
    }

    if (command.kind === 'say') return this.#say(command);

    if (command.kind === 'wait') return this.#advanceTurn(command);

    const node = this.node;
    const resolved = resolveCommand(command, { node, state: this.state });
    if (resolved.error) return this.#reject(resolved.error, { command });
    const definition = resolved.action;

    if (definition.activity) {
      return this.startActivity(definition.activity.packId, definition.activity.params ?? {}, {
        narration: definition.narration,
        actionId: definition.id,
        command,
      }).outcome;
    }

    // --- 检定：DC 由内容写，骰子只在 rules 里掷（AGENTS.md §3）
    let branch = definition;
    let roll = null;
    if (definition.check) {
      roll = this.rules.roll(this.rng, definition.check, this.state);
      this.state.rollIndex = this.rng.cursor;
      branch = roll.success ? definition.onSuccess : definition.onFailure;
    }
    // 没有检定时 branch 就是 definition：不能重复叠一遍（否则 effect 结算两次）
    const extra = branch === definition ? null : branch;

    const transition = transitionOf(extra?.next ?? definition.next);
    if (transition) {
      const transitionError = this.#transitionError(transition);
      if (transitionError) return this.#reject(transitionError, { command });
    }

    const applied = applyNarrativeEffects(this.state, [
      ...(definition.effects ?? []),
      ...(extra?.effects ?? []),
    ]);
    const observations = [
      ...(definition.observations ?? []),
      ...(extra?.observations ?? []),
      ...applied.observations,
    ];
    const hooks = [...(definition.hooks ?? []), ...(extra?.hooks ?? [])];
    const risks = [...(definition.risks ?? []), ...(extra?.risks ?? []), ...applied.risks];
    const narrationParts = [extra?.narration ?? definition.narration];

    const targetLocation = extra?.location ?? definition.location;
    if (targetLocation !== undefined) {
      if (!node.locations.includes(targetLocation)) {
        throw new Error(`行动 ${definition.id} 的目标地点 ${targetLocation} 不在场景 ${node.id} 里`);
      }
      this.state.location = targetLocation;
    }

    let next = null;
    let currentNode = node;
    if (transition) {
      const entered = this.registry.get(this.#applyTransition(transition));
      const enteredTurn = this.#enter(entered);
      narrationParts.push(enteredTurn.entry.narration);
      observations.push(...(enteredTurn.entry.observations ?? []), ...enteredTurn.applied.observations);
      hooks.push(...(enteredTurn.entry.hooks ?? []));
      risks.push(...(enteredTurn.entry.risks ?? []), ...enteredTurn.applied.risks);
      applied.deltas.push(...enteredTurn.applied.deltas);
      next = entered.id;
      currentNode = entered;
    }

    this.#passTime(1);
    this.state.turn += 1;
    this.state.version += 1;

    const outcome = this.#composeOutcome({
      narration: narrationParts.join('\n\n'),
      observations,
      deltas: applied.deltas,
      hooks,
      risks,
      patches: applied.patches,
      node: currentNode,
      next,
      roll,
    });

    this.#record(outcome, { kind: next ? 'enter' : 'action', actionId: definition.id, command });
    this.lastOutcome = outcome;
    return outcome;
  }

  /** 观察者提案：只接受已校验的 outcome + effects，由引擎提交。 */
  submitImprov({ outcome: label, narration, effects = [], intent = '', refs = [], actionId = 'say', speaker = null, target = null }) {
    if (!['auto-success', 'success', 'costly-success', 'failure', 'disaster', 'miracle'].includes(label)) {
      throw new Error(`未知结局：${label}`);
    }
    if (typeof narration !== 'string' || narration.trim() === '') {
      throw new Error('观察者提案缺少 narration');
    }

    // 观察者可能漏写时钟 label：用 canon 里的名字补上
    const normalized = effects.map((effect) => {
      if ((effect.op === 'clock.advance' || effect.op === 'clock.set') && !effect.label) {
        return { ...effect, label: this.canon.clocks[effect.key]?.name ?? String(effect.key) };
      }
      return effect;
    });

    const applied = applyNarrativeEffects(this.state, normalized);
    const observations = applied.observations.length > 0 ? applied.observations : ['（这句话没有改变什么。）'];

    this.#passTime(1);
    this.state.turn += 1;
    this.state.version += 1;

    const outcome = this.#composeOutcome({
      narration,
      observations,
      deltas: applied.deltas,
      hooks: [],
      risks: applied.risks,
      patches: applied.patches,
      node: this.node,
      next: null,
      roll: null,
    });

    this.#record(outcome, { kind: 'action', actionId, command: { kind: 'say', text: narration } });

    const entry = this.state.transcript.at(-1);
    if (entry) {
      entry.meta = {
        ...(entry.meta ?? {}),
        intent,
        refs,
        ...(speaker ? { speaker } : {}),
        ...(target ? { target } : {}),
      };
    }

    this.lastOutcome = outcome;
    return outcome;
  }

  /** 自由输入：先退化为"按措辞匹配选项"，观察者接入前不猜测世界。 */
  #say(command) {
    const text = String(command.text ?? '').trim();
    if (text === '') {
      return this.#reject(gameError(ERROR_CODES.COMMAND_INVALID, '说点什么吧。'), { command });
    }

    const choice = this.choices.find(
      (item) => item.label.includes(text) || text.includes(item.label),
    );

    if (choice) return this.execute({ kind: 'choose', choiceId: choice.id });

    return this.#reject(
      gameError(ERROR_CODES.COMMAND_UNKNOWN, '这句话还接不住（观察者尚未接入）。试着说得更接近选项里的说法。', {
        hint: '自由输入正在接入观察者。',
      }),
      { command },
    );
  }

  // ------------------------------------------------------------ 活动

  get activityView() {
    return this.activities.view;
  }

  startActivity(packId, params = {}, options = {}) {
    const view = this.activities.start(packId, params);
    this.#passTime(1);
    this.state.turn += 1;
    this.state.version += 1;

    const outcome = this.#composeOutcome({
      narration: options.narration ?? `进入活动：${packId}`,
      observations: ['你开始着手处理眼前的事。'],
      deltas: [],
      hooks: [],
      risks: [],
      patches: [],
      node: this.node,
      next: null,
      roll: null,
    });

    this.#record(outcome, { kind: 'action', actionId: options.actionId ?? packId, command: options.command });
    this.lastOutcome = outcome;
    return { outcome, activity: view };
  }

  #activityStep(command) {
    let result;
    try {
      result = this.activities.step(command.actionId, command.params ?? {});
    } catch (error) {
      return this.#reject(gameError(ERROR_CODES.COMMAND_INVALID, `活动动作失败：${error.message}`), { command });
    }

    // 活动里的骰子也走同一个 rng；存档要记住走到哪，回放才对得上。
    this.state.rollIndex = this.rng.cursor;

    this.#passTime(1);
    this.state.turn += 1;
    this.state.version += 1;

    const narration = result.result?.message ?? result.observations[0] ?? '你继续着手上的事。';
    const risks = [...result.applied.risks];
    if (result.result && result.result.success === false) risks.push(result.result.message);

    const outcome = this.#composeOutcome({
      narration,
      observations: [...result.observations, ...result.applied.observations, '你继续着手上的事。'],
      deltas: result.applied.deltas,
      hooks: result.hooks,
      risks,
      patches: result.applied.patches,
      node: this.node,
      next: null,
      roll: null,
    });

    if (result.rolls && result.rolls.length > 0) outcome.activityRolls = result.rolls;

    this.#record(outcome, { kind: 'action', actionId: command.actionId, command });
    this.lastOutcome = outcome;
    return outcome;
  }

  #activityExit(command) {
    if (!this.activities.exit()) {
      return this.#reject(gameError(ERROR_CODES.COMMAND_UNAVAILABLE, '当前没有进行中的活动。'), { command });
    }

    this.state.turn += 1;
    this.state.version += 1;

    const outcome = this.#composeOutcome({
      narration: '你退出了手上的事。',
      observations: ['你停下手里的活。'],
      deltas: [],
      hooks: [],
      risks: [],
      patches: [],
      node: this.node,
      next: null,
      roll: null,
    });

    this.#record(outcome, { kind: 'action', actionId: 'activity.exit', command });
    this.lastOutcome = outcome;
    return outcome;
  }

  /** 玩家主动推进时间（PROJECT.md §2.6）：没有行动，就让一拍过去。 */
  advanceTime(options = {}) {    const versionReject = this.#checkVersion(options.expectedVersion, { kind: 'wait' });
    if (versionReject) return versionReject;
    return this.#advanceTurn({ kind: 'wait' });
  }

  query(query) {
    switch (query?.kind) {
      case 'view':
        return buildDialogueView({
          content: this.content,
          canon: this.canon,
          node: this.node,
          state: this.state,
          stack: this.stack,
          packet: this.scene,
          choices: this.choices,
          finished: this.finished,
        });
      case 'inspect':
        return inspectEntity({ packet: this.scene, entityId: query.entityId, state: this.state });
      case 'journal':
        return journalOf(this.state.transcript, query.limit ?? 10);
      case 'events':
        return { events: this.events.records };
      default:
        throw new Error(`未知查询：${JSON.stringify(query)}`);
    }
  }

  // ------------------------------------------------------------- 持久化

  async save(name = `turn-${this.state.version}`) {
    if (!this.repository) {
      return err(
        gameError(ERROR_CODES.PERSISTENCE_UNAVAILABLE, '没有配置存档仓库（repository）', {
          hint: '给 createStoryRuntime 传 repository。',
        }),
      );
    }

    const snapshot = {
      protocol: SAVE_PROTOCOL,
      id: name,
      name,
      contentId: this.content.id,
      savedAt: new Date().toISOString(),
      seed: this.state.seed,
      options: {},
      scene: this.sceneId,
      state: cloneState(this.state),
      stack: this.stack.frames,
      events: this.events.records,
    };

    try {
      validateSave(snapshot);
    } catch (error) {
      return err(gameError(ERROR_CODES.PERSISTENCE_BAD_SAVE, `存档格式不合法：${error.message}`));
    }
    if (this.repository.appendEvents) {
      await this.repository.appendEvents(name, snapshot.events);
    }
    await this.repository.save(snapshot);
    return ok(snapshot);
  }

  async load(name) {
    if (!this.repository) {
      return err(
        gameError(ERROR_CODES.PERSISTENCE_UNAVAILABLE, '没有配置存档仓库（repository）', {
          hint: '给 createStoryRuntime 传 repository。',
        }),
      );
    }

    const snapshot = await this.repository.load(name);
    if (!snapshot) {
      return err(gameError(ERROR_CODES.PERSISTENCE_MISSING, `没有找到存档 ${name}`));
    }

    try {
      validateSave(snapshot);
    } catch (error) {
      return err(gameError(ERROR_CODES.PERSISTENCE_BAD_SAVE, `存档不合法：${error.message}`));
    }

    if (snapshot.contentId !== this.content.id) {
      return err(
        gameError(
          ERROR_CODES.PERSISTENCE_MISMATCH,
          `存档属于内容包 ${snapshot.contentId}，当前是 ${this.content.id}`,
        ),
      );
    }

    this.state = cloneState(snapshot.state);
    this.stack = SceneStack.from(snapshot.stack);
    this.sceneId = snapshot.scene;
    this.events = EventLog.from(snapshot.events);
    this.rng = this.#rngFor(this.state);
    this.lastOutcome = null;
    this.#opened = true;
    return ok(this.view);
  }

  async list(contentId = this.content.id) {
    if (!this.repository) return ok([]);
    const metas = await this.repository.list();
    return ok(metas.filter((meta) => meta.contentId === contentId));
  }

  // ------------------------------------------------------------- 内部实现

  #rngFor(state) {
    const rng = createRng(state.seed);
    // 读档后要恢复到同一骰子位置：rollIndex 记录已经掷过几次。
    for (let index = 0; index < state.rollIndex; index += 1) rng.d10();
    return rng;
  }

  #checkVersion(expectedVersion, command) {
    if (expectedVersion === undefined) return null;
    if (expectedVersion === this.state.version) return null;
    return this.#reject(
      gameError(
        ERROR_CODES.COMMAND_STALE,
        `命令基于旧版本（你看到的是第 ${expectedVersion} 版，现在是第 ${this.state.version} 版）。`,
        { hint: '重新取一次 view，再发同一条命令。' },
      ),
      { command },
    );
  }

  #transitionError(transition) {
    if (transition.op === 'pop') {
      return this.stack.size === 0
        ? gameError(ERROR_CODES.SCENE_TRANSITION, '场景栈是空的，没有可以退回的地方。')
        : null;
    }
    try {
      this.registry.get(transition.id);
      return null;
    } catch (error) {
      return gameError(ERROR_CODES.SCENE_TRANSITION, error.message);
    }
  }

  #applyTransition(transition) {
    switch (transition.op) {
      case 'push':
        this.stack.push(this.sceneId);
        this.sceneId = transition.id;
        return this.sceneId;
      case 'replace':
        if (this.stack.size > 0) this.stack.replace(transition.id);
        this.sceneId = transition.id;
        return this.sceneId;
      case 'pop':
        this.sceneId = this.stack.pop();
        return this.sceneId;
      default:
        throw new Error(`未知场景切换操作：${transition.op}`);
    }
  }

  #enter(node) {
    this.sceneId = node.id;
    this.state.location = node.locations[0];
    if (!this.state.visited.includes(node.id)) this.state.visited.push(node.id);
    const entry = pickEntry(node, this.state);
    const applied = applyNarrativeEffects(this.state, entry.effects ?? []);
    return { entry, applied };
  }

  /** 逻辑时间只从这里推进。故事时间不在这里动。 */
  #passTime(beats = 1) {
    this.state.time.logical.tick += beats;
  }

  #advanceTurn(command) {
    if (this.finished) {
      return this.#reject(
        gameError(ERROR_CODES.STORY_FINISHED, '故事已经结束，没有下一拍了。'),
        { command },
      );
    }

    const node = this.node;
    const idle = node.idle ?? { narration: '你站着，让时间过去一点。' };
    const applied = applyNarrativeEffects(this.state, idle.effects ?? []);

    this.#passTime(1);
    this.state.turn += 1;
    this.state.version += 1;

    const outcome = this.#composeOutcome({
      narration: idle.narration,
      observations: [...(idle.observations ?? []), ...applied.observations],
      deltas: applied.deltas,
      hooks: [...(idle.hooks ?? [])],
      risks: [...(idle.risks ?? []), ...applied.risks],
      patches: applied.patches,
      node,
      next: null,
      roll: null,
    });

    this.#record(outcome, { kind: 'advance', actionId: null, command });
    this.lastOutcome = outcome;
    return outcome;
  }

  #entryOutcome(node, { entry, applied }) {
    const outcome = this.#composeOutcome({
      narration: entry.narration,
      observations: [...(entry.observations ?? []), ...applied.observations],
      deltas: applied.deltas,
      hooks: [...(entry.hooks ?? [])],
      risks: [...(entry.risks ?? []), ...applied.risks],
      patches: applied.patches,
      node,
      next: null,
      roll: null,
    });
    this.#record(outcome, { kind: 'open', actionId: null, command: undefined });
    return outcome;
  }

  #composeOutcome({ narration, observations, deltas, hooks, risks, patches, node, next, roll }) {
    const feedback = { narration, observations, deltas, hooks, risks };
    if (Array.isArray(node.ambient) && node.ambient.length > 0) {
      feedback.companionFeed = [...node.ambient];
    }

    const outcome = { ok: true, accepted: true, narration, feedback, scenePatch: patches };
    if (next) outcome.next = next;
    if (roll) outcome.roll = roll;
    return outcome;
  }

  #record(outcome, { kind, actionId, command }) {
    assertValid(outcome, outcomeShape, 'Outcome');
    // 等待/发呆的回合：即使没有可见反馈也允许提交（时间推进本身可见）
    if (!hasVisibleFeedback(outcome) && kind !== 'advance') {
      throw new Error(
        `拒绝提交一个「沉默的回合」：${kind}${actionId ? ` / ${actionId}` : ''} ` +
          `（可见反馈数 = ${feedbackSignalCount(outcome.feedback)}，narration = ${JSON.stringify(outcome.feedback.narration)}）`,
      );
    }

    const entry = {
      turn: this.state.turn,
      tick: this.state.time.logical.tick,
      actor: 'player',
      kind,
      actionId,
      text: outcome.narration,
    };

    const meta = {};
    if (outcome.feedback.observations.length > 0) meta.observations = outcome.feedback.observations;
    if (outcome.feedback.deltas.length > 0) meta.deltas = outcome.feedback.deltas;
    if (outcome.feedback.hooks.length > 0) meta.hooks = outcome.feedback.hooks;
    if (outcome.feedback.risks.length > 0) meta.risks = outcome.feedback.risks;
    if (Object.keys(meta).length > 0) entry.meta = meta;

    // 重复的沉默等待（无任何反馈）合并成一条，meta.repeats 记次数
    const previous = this.state.transcript.at(-1);
    const sameSignals = previous
      && JSON.stringify(previous.meta?.observations ?? []) === JSON.stringify(outcome.feedback.observations)
      && JSON.stringify(previous.meta?.hooks ?? []) === JSON.stringify(outcome.feedback.hooks);
    const silentIdle = kind === 'advance' && previous
      && previous.kind === 'advance' && previous.text === outcome.narration
      && sameSignals && outcome.feedback.deltas.length === 0 && outcome.feedback.risks.length === 0;

    if (silentIdle) {
      previous.meta = { ...(previous.meta ?? {}), idle: true, repeats: (previous.meta?.repeats ?? 1) + 1 };
      previous.tick = this.state.time.logical.tick;
      previous.turn = this.state.turn;
    } else {
      this.state.transcript.push(entry);
    }

    this.events.append({
      turn: this.state.turn,
      tick: this.state.time.logical.tick,
      kind: kind === 'enter' ? 'action' : kind,
      actionId,
      narration: outcome.narration,
      deltas: outcome.feedback.deltas,
      accepted: outcome.accepted,
      command: replaySafe(command),
      errorCode: outcome.error?.code,
    });
  }

  #reject(error, { command } = {}) {
    const feedback = { narration: error.message, observations: [], deltas: [], hooks: [], risks: [] };
    const outcome = {
      ok: false,
      accepted: false,
      narration: error.message,
      feedback,
      scenePatch: [],
      error,
    };
    assertValid(outcome, outcomeShape, 'Outcome(rejected)');

    this.events.append({
      turn: this.state.turn,
      tick: this.state.time.logical.tick,
      kind: 'reject',
      actionId:
        command?.kind === 'choose' && typeof command.choiceId === 'string' ? command.choiceId : null,
      narration: error.message,
      deltas: [],
      accepted: false,
      command: replaySafe(command),
      errorCode: error.code,
    });

    return outcome;
  }
}
