import assert from 'node:assert/strict';
import test from 'node:test';

import { buildGraph } from '../codex/graph.mjs';

const NODES = [
  { id: 'saltport', name: '盐港', x: 0, y: 0 },
  { id: 'greenwood', name: '绿林', x: 100, y: 0 },
  { id: 'ash-pass', name: '灰隘', x: 200, y: 0 },
  { id: 'ashkeep', name: '灰堡', x: 300, y: 0 },
  { id: 'salt-marsh', name: '盐沼', x: 0, y: 100 },
];

const EDGES = [
  { from: 'saltport', to: 'greenwood', mode: 'road', cost: 1 },
  { from: 'saltport', to: 'salt-marsh', mode: 'trail', cost: 3 },
  { from: 'salt-marsh', to: 'greenwood', mode: 'trail', cost: 1 },
  { from: 'greenwood', to: 'ash-pass', mode: 'trail', cost: 2, requires: ['fact.papers'], blockedHint: '灰隘要看通行文书。' },
  { from: 'ash-pass', to: 'ashkeep', mode: 'rail', cost: 1 },
];

test('图：端点缺失 / cost 非法会报错', () => {
  assert.throws(() => buildGraph({ nodes: NODES, edges: [{ from: 'x', to: 'greenwood' }] }), /端点不存在/);
  assert.throws(
    () => buildGraph({ nodes: NODES, edges: [{ from: 'saltport', to: 'greenwood', cost: 0 }] }),
    /cost/,
  );
});

test('可达：没有文书时灰隘之后的区域到不了', () => {
  const graph = buildGraph({ nodes: NODES, edges: EDGES });

  const blocked = graph.reachable('saltport', { facts: {} });
  assert.equal(blocked.has('greenwood'), true);
  assert.equal(blocked.has('ash-pass'), false);
  assert.equal(blocked.has('ashkeep'), false);

  const open = graph.reachable('saltport', { facts: { 'fact.papers': true } });
  assert.equal(open.has('ashkeep'), true);
});

test('最短路：走盐沼绕行比直达便宜', () => {
  const graph = buildGraph({
    nodes: NODES,
    edges: [
      { from: 'saltport', to: 'greenwood', mode: 'road', cost: 5 },
      { from: 'saltport', to: 'salt-marsh', cost: 1 },
      { from: 'salt-marsh', to: 'greenwood', cost: 1 },
    ],
  });

  const result = graph.shortestPath('saltport', 'greenwood');
  assert.deepEqual(result.path, ['saltport', 'salt-marsh', 'greenwood']);
  assert.equal(result.cost, 2);
});

test('被拦时说明缺什么', () => {
  const graph = buildGraph({ nodes: NODES, edges: EDGES });
  const result = graph.explainBlocked('saltport', 'ashkeep', { facts: {} });

  assert.equal(result.blocked, true);
  assert.deepEqual(result.missing, ['fact.papers']);
  assert.match(result.reason, /通行文书/);
});

test('有文书时不被拦，路径经过灰隘', () => {
  const graph = buildGraph({ nodes: NODES, edges: EDGES });
  const result = graph.explainBlocked('saltport', 'ashkeep', { facts: { 'fact.papers': true } });

  assert.equal(result.blocked, false);
  assert.ok(result.path.includes('ash-pass'));
});

test('单行道：bidirectional=false 只通一个方向', () => {
  const graph = buildGraph({
    nodes: NODES,
    edges: [{ from: 'saltport', to: 'greenwood', cost: 1, bidirectional: false }],
  });

  assert.ok(graph.shortestPath('saltport', 'greenwood'));
  assert.equal(graph.shortestPath('greenwood', 'saltport'), null);
});

test('点地图取最近节点', () => {
  const graph = buildGraph({ nodes: NODES, edges: EDGES });
  assert.equal(graph.nodeAt(10, 10).id, 'saltport');
  assert.equal(graph.nodeAt(290, 10).id, 'ashkeep');
});
