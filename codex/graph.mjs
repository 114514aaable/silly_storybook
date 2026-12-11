/**
 * 世界图：节点 + 带条件的边。
 *
 *   reachable      带门过滤的可达集合
 *   shortestPath   Dijkstra（按 cost 权重）
 *   explainBlocked 被拦时说明缺什么
 *   nodeAt         按坐标取最近节点（点地图用）
 *
 * 图不关心渲染，x/y 只用于取点和画线。
 */

export function buildGraph({ nodes = [], edges = [] } = {}) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const adjacency = new Map(nodes.map((node) => [node.id, []]))

  for (const edge of edges) {
    if (!byId.has(edge.from) || !byId.has(edge.to)) {
      throw new Error(`边 ${edge.from} → ${edge.to}: 端点不存在`);
    }
    const weight = Number(edge.cost ?? 1);
    if (!Number.isFinite(weight) || weight <= 0) {
      throw new Error(`边 ${edge.from} → ${edge.to}: cost 必须是正数`);
    }
    adjacency.get(edge.from).push({ ...edge, cost: weight });
    if (edge.bidirectional !== false) {
      adjacency.get(edge.to).push({ ...edge, from: edge.to, to: edge.from, cost: weight });
    }
  }

  const edgeOpen = (edge, facts = {}) => (edge.requires ?? []).every((fact) => facts[fact] === true);

  function reachable(startId, { facts = {} } = {}) {
    if (!byId.has(startId)) throw new Error(`未知节点：${startId}`);
    const seen = new Set([startId]);
    const queue = [startId];

    while (queue.length > 0) {
      const current = queue.shift();
      for (const edge of adjacency.get(current)) {
        if (!edgeOpen(edge, facts)) continue;
        if (seen.has(edge.to)) continue;
        seen.add(edge.to);
        queue.push(edge.to);
      }
    }

    return seen;
  }

  function shortestPath(from, to, { facts = {} } = {}) {
    if (!byId.has(from) || !byId.has(to)) throw new Error(`未知节点：${from} 或 ${to}`);

    const distance = new Map([[from, 0]]);
    const previous = new Map();
    const visited = new Set();

    while (visited.size < byId.size) {
      let current = null;
      let best = Infinity;
      for (const [id, cost] of distance) {
        if (visited.has(id) || cost >= best) continue;
        best = cost;
        current = id;
      }
      if (current === null || current === to) break;
      visited.add(current);

      for (const edge of adjacency.get(current)) {
        if (!edgeOpen(edge, facts)) continue;
        const next = distance.get(current) + edge.cost;
        if (next < (distance.get(edge.to) ?? Infinity)) {
          distance.set(edge.to, next);
          previous.set(edge.to, { from: current, edge });
        }
      }
    }

    if (!distance.has(to)) return null;

    const path = [to];
    let cursor = to;
    while (cursor !== from) {
      const step = previous.get(cursor);
      if (!step) return null;
      path.unshift(step.from);
      cursor = step.from;
    }

    return { path, cost: distance.get(to) };
  }

  /** 被拦时：沿最短路的前沿找第一条缺条件的边。 */
  function explainBlocked(from, to, { facts = {} } = {}) {
    const open = shortestPath(from, to, { facts });
    if (open) return { blocked: false, path: open.path, cost: open.cost };

    // 忽略条件做一次最短路，看看是被哪条边卡住
    const allFacts = {};
    for (const edge of edges) for (const fact of edge.requires ?? []) allFacts[fact] = true;
    const ignoring = shortestPath(from, to, { facts: allFacts });
    if (!ignoring) return { blocked: true, reason: '没有连通的路', missing: [] };

    for (let index = 0; index < ignoring.path.length - 1; index += 1) {
      const a = ignoring.path[index];
      const b = ignoring.path[index + 1];
      const edge = adjacency.get(a).find((item) => item.to === b);
      if (edge && !edgeOpen(edge, facts)) {
        return {
          blocked: true,
          edge,
          missing: (edge.requires ?? []).filter((fact) => facts[fact] !== true),
          reason: edge.blockedHint ?? `去 ${byId.get(b)?.name ?? b} 的路走不通。`,
        };
      }
    }

    return { blocked: true, reason: '没有可走的路', missing: [] };
  }

  function nodeAt(x, y) {
    let nearest = null;
    let best = Infinity;
    for (const node of byId.values()) {
      if (typeof node.x !== 'number' || typeof node.y !== 'number') continue;
      const distance = (node.x - x) ** 2 + (node.y - y) ** 2;
      if (distance < best) {
        best = distance;
        nearest = node;
      }
    }
    return nearest;
  }

  return { nodes: byId, edges, adjacency, reachable, shortestPath, explainBlocked, nodeAt };
}
