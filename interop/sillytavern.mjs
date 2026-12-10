/**
 * SillyTavern 角色卡导入（V2 数据块 / V1 扁平字段 / PNG tEXt 内嵌）。
 *
 * Covel 自己也用这条兼容路径（st-import），所以先吃 ST 卡等于同时服务两边。
 * 零依赖：PNG 的 tEXt 块未压缩，直接按块扫描，不需要 zlib。
 */

import { assertValid } from '../contracts/schema.mjs';
import { assertCharacterRole, characterCardShape } from '../contracts/character.mjs';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function slugify(name, fallbackSeed) {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (ascii.length >= 2) return ascii;

  // 中文名等非 ASCII 名字：用名字的哈希给一个稳定 id，避免全变 card-1。
  let hash = 5381;
  for (const character of fallbackSeed ?? name) hash = ((hash << 5) + hash + character.codePointAt(0)) >>> 0;
  return `card-${hash.toString(16)}`;
}

/** 从 PNG 的 tEXt 块里取 `chara`（ST v1/v2）或 `ccv3`（V3）里的 JSON。 */
export function readCardJsonFromPng(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    const error = new Error('不是 PNG 文件');
    error.code = 'card.bad_png';
    throw error;
  }

  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const body = bytes.subarray(offset + 8, offset + 8 + length);

    if (type === 'tEXt') {
      const zero = body.indexOf(0);
      const key = body.toString('latin1', 0, zero);
      if (key === 'chara' || key === 'ccv3') {
        const encoded = body.toString('latin1', zero + 1);
        return JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
      }
    }

    if (type === 'IEND') break;
    offset += 12 + length;
  }

  const error = new Error('PNG 里没有 chara / ccv3 块（不是 SillyTavern 角色卡）');
  error.code = 'card.no_payload';
  throw error;
}

/**
 * @param {object} raw  V2（带 data 块）或 V1（扁平字段）
 * @param {{ id?: string, role?: string }} [options]
 */
export function parseSillyTavernCard(raw, options = {}) {
  if (!raw || typeof raw !== 'object') {
    const error = new Error('角色卡必须是对象');
    error.code = 'card.bad';
    throw error;
  }

  const source = raw.data && typeof raw.data === 'object' ? raw.data : raw;
  const name = text(source.name);
  if (!name) {
    const error = new Error('角色卡缺少 name');
    error.code = 'card.no_name';
    throw error;
  }

  const card = {
    id: options.id ?? slugify(name),
    name,
    role: options.role ?? 'npc',
    description: text(source.description),
    source: 'sillytavern',
  };

  const optional = {
    personality: source.personality,
    scenario: source.scenario,
    greeting: source.first_mes ?? source.greeting,
    exampleDialogue: source.mes_example ?? source.example_dialogue,
    systemPrompt: source.system_prompt,
    postHistory: source.post_history_instructions,
    creator: source.creator,
    version: source.character_version,
  };

  for (const [key, value] of Object.entries(optional)) {
    const cleaned = text(value);
    if (cleaned) card[key] = cleaned;
  }

  if (Array.isArray(source.tags)) card.tags = source.tags.map((tag) => String(tag));

  assertCharacterRole(assertValid(card, characterCardShape, `角色卡 ${name}`));
  return card;
}

/** 统一入口：路径/JSON 对象/PNG buffer 都接受。 */
export function loadCharacterCard(input, options = {}) {
  if (Buffer.isBuffer(input) || input instanceof Uint8Array) {
    return parseSillyTavernCard(readCardJsonFromPng(input), options);
  }
  if (typeof input === 'string') {
    return parseSillyTavernCard(JSON.parse(input), options);
  }
  return parseSillyTavernCard(input, options);
}
