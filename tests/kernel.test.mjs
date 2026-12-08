import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';

import { validate } from '../contracts/index.mjs';
import { ERROR_CODES } from '../contracts/errors.mjs';
import { narrativeStateShape } from '../contracts/state.mjs';
import { SceneStack, transitionOf } from '../runtime/scenes.mjs';
import { MemorySaveRepository } from '../runtime/persistence.mjs';
import { EventLog, fromJSONL, toJSONL } from '../runtime/events.mjs';
import { replaySnapshot } from '../runtime/replay.mjs';
import {
  buildRules,
  buildSceneRegistry,
  buildStoryteller,
  createStoryRuntime,
  initState,
  loadCanon,
  loadContent,
} from '../runtime/bootstrap.mjs';
import { FileSaveRepository } from '../hosts/file-save-repository.mjs';
import { WIRED, act, choose, createRuntime, startStory } from './helpers.mjs';

const HERE = import.meta.dirname;

// ------------------------------------------------------------- bootstrap

test('bootstrap 是分阶段的：每一步都能单独调用、单独断言', () => {
  const canon = loadCanon(structuredClone(WIRED.canon));
  const content = loadContent(structuredClone(WIRED.content), canon);

  const state = initState(canon, { seed: 3 });
  assert.equal(validate(state, narrativeStateShape).ok, true);
  assert.equal(state.seed, 3);
  assert.deepEqual(state.time, { logical: { tick: 0 }, story: { day: 1, phase: '黄昏' } });
  assert.equal(state.clocks['clock.guard'].max, canon.clocks['clock.guard'].max);

  const registry = buildSceneRegistry(content);
  assert.equal(registry.has(content.start), true);
  assert.equal(registry.get(content.start).id, content.start);
  assert.throws(() => registry.get('nope'), /未知场景节点/);

  const rules = buildRules(canon);
  assert.equal(rules.clockMax('clock.guard'), 4);
  assert.equal(rules.bonusFor({ bonus: 1, bonusFacts: ['fact.door_noticed'] }, state), 1);
  state.facts['fact.door_noticed'] = true;
  assert.equal(rules.bonusFor({ bonus: 1, bonusFacts: ['fact.door_noticed'] }, state), 3);

  const storyteller = buildStoryteller(content);
  assert.deepEqual(storyteller.cards, []);
  assert.equal(storyteller.maybeEvent({ node: null, state, stack: [] }), null, 'M0/M1 不应该有随机事件');
});

test('createStoryRuntime 把装配好的东西装进同一个 runtime', () => {
  const runtime = createRuntime({ seed: 5 });
  assert.equal(runtime.canon.id, 'tavern');
  assert.equal(runtime.content.id, 'tavern');
  assert.equal(runtime.rules.canon, runtime.canon);
  assert.equal(runtime.registry.get(runtime.content.start).id, runtime.content.start);
  assert.equal(runtime.stack.frames.length, 0, '刚装配时还没有压栈');
  assert.equal(runtime.sceneId, runtime.content.start);
});

// -------------------------------------------------------------- 场景栈

test('SceneStack：空栈可用，push/replace/pop，空栈不能 pop', () => {
  const stack = new SceneStack();
  assert.equal(stack.size, 0);
  assert.equal(stack.top, undefined);

  stack.push('a');
  assert.equal(stack.top, 'a', '压栈记的是“压栈之前所在的场景”');
  stack.push('b');
  assert.deepEqual(stack.frames, ['a', 'b']);

  assert.equal(stack.replace('c'), 'c');
  assert.deepEqual(stack.frames, ['a', 'c']);

  assert.equal(stack.pop(), 'a');
  assert.equal(stack.size, 1);
  assert.equal(stack.pop(), undefined);
  assert.throws(() => stack.pop(), /空的/);

  const frames = stack.frames;
  frames.push('x');
  assert.deepEqual(stack.frames, [], 'frames 必须是副本，外部改不到内部');
});

test('transitionOf：字符串 = replace，对象 = push/replace/pop，别的一律报错', () => {
  assert.deepEqual(transitionOf('tavern.rumor'), { op: 'replace', id: 'tavern.rumor' });
  assert.deepEqual(transitionOf({ op: 'push', id: 'x' }), { op: 'push', id: 'x' });
  assert.deepEqual(transitionOf({ op: 'pop' }), { op: 'pop', id: undefined });
  assert.equal(transitionOf(undefined), null);
  assert.throws(() => transitionOf({ op: 'jump', id: 'x' }), /未知的场景切换操作/);
  assert.throws(() => transitionOf({ op: 'push' }), /需要一个目标节点 id/);
});

// --------------------------------------------------------------- 查询

test('query：view / inspect / journal / events 都是校验过的纯数据', () => {
  const { runtime } = startStory(7);
  act(runtime, 'arrival.enter');

  const view = runtime.query({ kind: 'view' });
  assert.deepEqual(view, runtime.view);

  const inspect = runtime.query({ kind: 'inspect', entityId: 'npc.innkeeper' });
  assert.equal(inspect.entity.id, 'npc.innkeeper');
  assert.ok(Array.isArray(inspect.facts));
  assert.throws(() => runtime.query({ kind: 'inspect', entityId: 'npc.nobody' }), /没有/);

  const journal = runtime.query({ kind: 'journal', limit: 3 });
  assert.ok(journal.entries.length <= 3);
  assert.ok(journal.entries.length >= 1);

  const events = runtime.query({ kind: 'events' });
  assert.equal(events.events.length, runtime.events.length);
  assert.ok(events.events.every((event) => event.seq >= 0));

  assert.throws(() => runtime.query({ kind: 'nope' }), /未知查询/);
});

// --------------------------------------------------------------- 事件流

test('事件流：每个回合都记一条，被拒的命令也记（带错误码）', () => {
  const { runtime } = startStory(7);
  const before = runtime.events.length;

  act(runtime, 'arrival.observe');
  assert.equal(runtime.events.length, before + 1);
  const last = runtime.events.records.at(-1);
  assert.equal(last.kind, 'action');
  assert.equal(last.accepted, true);
  assert.equal(last.command.choiceId, 'arrival.observe');
  assert.equal(last.command.expectedVersion, undefined, '记录的命令要能直接重放');

  runtime.execute({ kind: 'choose', choiceId: 'arrival.fly', expectedVersion: runtime.state.version });
  const rejected = runtime.events.records.at(-1);
  assert.equal(rejected.kind, 'reject');
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.errorCode, ERROR_CODES.COMMAND_UNKNOWN);
});

test('events.jsonl：写出去再读回来，事件逐条一致', () => {
  const { runtime } = startStory(7);
  act(runtime, 'arrival.enter');
  act(runtime, 'rumor.talk_innkeeper');

  const records = runtime.events.records;
  const text = toJSONL(records);
  assert.ok(text.trim().split('\n').length === records.length);

  const parsed = fromJSONL(text);
  assert.deepEqual(parsed, records);

  const log = EventLog.from(parsed);
  assert.equal(log.length, records.length);
});

// ------------------------------------------------------------- 持久化

test('存档/读档：返回 Result，回到同一场景、同一版本、同一时间', async () => {
  const repository = new MemorySaveRepository();
  const { runtime } = startStory(7, { repository });
  act(runtime, 'arrival.enter');
  act(runtime, 'rumor.talk_innkeeper');

  const versionAtSave = runtime.state.version;
  const timeAtSave = structuredClone(runtime.state.time);
  const eventsAtSave = runtime.events.length;

  const saved = await runtime.save('mid');
  assert.equal(saved.ok, true);
  assert.equal(saved.value.protocol, 2);
  assert.equal(saved.value.events.length, eventsAtSave);

  const listed = await runtime.list();
  assert.equal(listed.ok, true);
  assert.equal(listed.value.length, 1);
  assert.equal(listed.value[0].id, 'mid');
  assert.equal(listed.value[0].turn, runtime.state.turn);

  // 走远一点，再读回来
  act(runtime, 'rumor.go_corner');
  assert.equal(runtime.state.location, 'tavern.corner');
  assert.notEqual(runtime.state.version, versionAtSave);

  const loaded = await runtime.load('mid');
  assert.equal(loaded.ok, true);
  assert.equal(loaded.value.sceneId, 'tavern.rumor');
  assert.equal(runtime.state.version, versionAtSave);
  assert.deepEqual(runtime.state.time, timeAtSave);
  assert.equal(runtime.state.location, 'tavern.bar');
  assert.equal(runtime.events.length, eventsAtSave);

  const next = act(runtime, 'rumor.search_crate');
  assert.equal(next.accepted, true);
});

test('读档失败要说清楚：没有仓库 / 没有存档 / 内容包不匹配 / 坏存档', async () => {
  const withoutRepo = startStory(7).runtime;
  const noRepo = await withoutRepo.save('x');
  assert.equal(noRepo.ok, false);
  assert.equal(noRepo.error.code, ERROR_CODES.PERSISTENCE_UNAVAILABLE);
  assert.equal((await withoutRepo.load('x')).ok, false);
  assert.equal((await withoutRepo.list()).ok, true, '没有仓库时列表就是空，不算错');

  const repository = new MemorySaveRepository();
  const runtime = startStory(7, { repository }).runtime;
  const missing = await runtime.load('missing');
  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, ERROR_CODES.PERSISTENCE_MISSING);

  const other = structuredClone(WIRED);
  other.content.id = 'another-pack';
  const stranger = createStoryRuntime({ ...other, seed: 1, repository });
  await stranger.open();
  await stranger.save('stranger');

  const mismatch = await runtime.load('stranger');
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.error.code, ERROR_CODES.PERSISTENCE_MISMATCH);
});

test('坏存档在读的时候就被拒绝（读取侧防线，不依赖仓库）', async () => {
  const store = new Map();
  const rawRepository = {
    async save(snapshot) {
      store.set(snapshot.id, snapshot);
    },
    async load(id) {
      return store.get(id) ?? null;
    },
    async list() {
      return [];
    },
  };

  const { runtime } = startStory(7, { repository: rawRepository });
  const saved = await runtime.save('ok');
  assert.equal(saved.ok, true);

  const broken = store.get('ok');
  broken.protocol = 99;

  const bad = await runtime.load('ok');
  assert.equal(bad.ok, false);
  assert.equal(bad.error.code, ERROR_CODES.PERSISTENCE_BAD_SAVE);
});

test('文件存档仓库：一个存档写快照 + events.jsonl，读完即删', async () => {
  const directory = await mkdtemp(path.join(HERE, '.tmp-save-'));
  try {
    const repository = new FileSaveRepository(directory);
    const { runtime } = startStory(7, { repository });
    act(runtime, 'arrival.enter');

    const saved = await runtime.save('file-save');
    assert.equal(saved.ok, true);

    const files = (await readdir(directory)).sort();
    assert.deepEqual(files, ['file-save.events.jsonl', 'file-save.json']);

    const eventsText = await readFile(path.join(directory, 'file-save.events.jsonl'), 'utf8');
    const parsedEvents = fromJSONL(eventsText);
    assert.equal(parsedEvents.length, saved.value.events.length);
    assert.equal(parsedEvents[0].kind, 'open');

    const loaded = await runtime.load('file-save');
    assert.equal(loaded.ok, true);
    assert.equal(loaded.value.sceneId, 'tavern.rumor');

    const listed = await runtime.list();
    assert.equal(listed.value.length, 1);
    assert.equal(listed.value[0].id, 'file-save');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

// ------------------------------------------------------------- 回放

test('回放：拿 events 重跑一遍，状态逐字段一致', async () => {
  const repository = new MemorySaveRepository();
  const { runtime } = startStory(7, { repository });
  act(runtime, 'arrival.observe');
  act(runtime, 'arrival.enter');
  act(runtime, 'rumor.talk_innkeeper');
  act(runtime, 'rumor.go_corner');

  const saved = await runtime.save('replay-me');
  assert.equal(saved.ok, true);

  const replay = replaySnapshot({ canon: WIRED.canon, content: WIRED.content, snapshot: saved.value });
  assert.equal(replay.ok, true, `回放不一致：${replay.issues.join('；')}`);
  assert.deepEqual(replay.issues, []);
});

test('回放能发现问题：快照被改过就报不一致', async () => {
  const repository = new MemorySaveRepository();
  const { runtime } = startStory(7, { repository });
  act(runtime, 'arrival.enter');

  const saved = await runtime.save('tampered');
  const snapshot = structuredClone(saved.value);
  snapshot.state.facts['clue.salt'] = true;

  const replay = replaySnapshot({ canon: WIRED.canon, content: WIRED.content, snapshot });
  assert.equal(replay.ok, false);
  assert.ok(replay.issues.some((issue) => issue.includes('facts')));
});

// --------------------------------------------------- 架构护栏（这就是内核）

test('runtime/ 不 import fs / http，也不 import hosts（依赖方向只能是 contracts ← runtime ← hosts）', async () => {
  const runtimeDir = path.join(HERE, '..', 'runtime');
  const files = (await readdir(runtimeDir)).filter((file) => file.endsWith('.mjs'));
  assert.ok(files.length >= 8);
  for (const file of files) {
    const source = await readFile(path.join(runtimeDir, file), 'utf8');
    assert.ok(!source.includes("'node:fs"), `${file}: runtime 不能碰 fs`);
    assert.ok(!source.includes("'node:http"), `${file}: runtime 不能碰 http`);
    assert.ok(!source.includes("from '../hosts/"), `${file}: runtime 不能依赖 hosts`);
  }
});

test('contracts/ 不 import runtime/ 或 content/（契约是根，不能被实现反向污染）', async () => {
  const contractsDir = path.join(HERE, '..', 'contracts');
  const files = (await readdir(contractsDir)).filter((file) => file.endsWith('.mjs'));
  for (const file of files) {
    const source = await readFile(path.join(contractsDir, file), 'utf8');
    assert.ok(!source.includes("from '../runtime/"), `${file}: contracts 不能依赖 runtime`);
    assert.ok(!source.includes("from '../content/"), `${file}: contracts 不能依赖 content`);
  }
});

test('时间只由 runtime 推进：一个行动 = 一拍逻辑时间', () => {
  const { runtime } = startStory(7);
  const before = runtime.state.time.logical.tick;
  choose(runtime, 'arrival.observe');
  assert.equal(runtime.state.time.logical.tick, before + 1);
  assert.equal(typeof runtime.advanceTime, 'function');
});
