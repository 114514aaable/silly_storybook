/**
 * 内景网格：城镇、地牢内部用格子，不用图。
 *
 * 原因：在这个尺度上，"点"不再能代表一个房间，墙、门、拐角、距离都需要位置。
 *
 * 地图用字符画：
 *   #  墙      .  地面     +  门      E  出口（回到世界图）
 */

const TILE = { WALL: '#', FLOOR: '.', DOOR: '+', EXIT: 'E' };

export function loadInterior(raw) {
  if (!raw || !Array.isArray(raw.tiles) || raw.tiles.length === 0) {
    throw new Error('interior: 缺少 tiles');
  }

  const height = raw.tiles.length;
  const width = raw.tiles[0].length;
  for (const [y, row] of raw.tiles.entries()) {
    if (row.length !== width) throw new Error(`interior.tiles[${y}]: 行宽不一致`);
    for (const char of row) {
      if (!Object.values(TILE).includes(char)) throw new Error(`interior.tiles[${y}]: 未知字符 ${char}`);
    }
  }

  const spawn = raw.spawn && typeof raw.spawn === 'object'
    ? raw.spawn
    : findTile(raw.tiles, raw.spawn ?? TILE.FLOOR);
  if (!spawn) throw new Error('interior: 没有出生点');

  const exits = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (raw.tiles[y][x] === TILE.EXIT) exits.push({ x, y, to: raw.exits?.[`${x},${y}`] ?? null });
    }
  }

  return {
    id: raw.id ?? 'interior',
    width,
    height,
    tiles: raw.tiles,
    spawn,
    exits,
    at: (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? TILE.WALL : raw.tiles[y][x]),
    walkable: (x, y) => {
      const tile = (x < 0 || y < 0 || x >= width || y >= height) ? TILE.WALL : raw.tiles[y][x];
      return tile === TILE.FLOOR || tile === TILE.DOOR || tile === TILE.EXIT;
    },
  };
}

export function moveOnGrid(interior, position, dx, dy) {
  const next = { x: position.x + dx, y: position.y + dy };
  if (!interior.walkable(next.x, next.y)) {
    return { moved: false, position, blocked: true };
  }
  return { moved: true, position: next, blocked: false };
}

/** 点地板自动寻路：BFS，返回坐标路径（不含起点）。 */
export function pathOnGrid(interior, from, to) {
  if (!interior.walkable(to.x, to.y)) return null;

  const key = (point) => `${point.x},${point.y}`;
  const queue = [from];
  const previous = new Map([[key(from), null]]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === to.x && current.y === to.y) {
      const path = [];
      let cursor = current;
      while (cursor && key(cursor) !== key(from)) {
        path.unshift(cursor);
        cursor = previous.get(key(cursor));
      }
      return path;
    }

    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { x: current.x + dx, y: current.y + dy };
      if (!interior.walkable(next.x, next.y)) continue;
      if (previous.has(key(next))) continue;
      previous.set(key(next), current);
      queue.push(next);
    }
  }

  return null;
}

function findTile(tiles, char) {
  for (let y = 0; y < tiles.length; y += 1) {
    const x = tiles[y].indexOf(char);
    if (x >= 0) return { x, y };
  }
  return null;
}
