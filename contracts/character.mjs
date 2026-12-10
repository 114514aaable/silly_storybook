/**
 * 角色卡契约（兼容 SillyTavern 的 V2 数据块）。
 *
 * 我们的角色卡 = ST 卡的核心字段 + 角色定位（npc / player / companion）。
 * ST 的 extensions 原样保留，不校验——那是别人的扩展区，我们只读不改。
 */

import { arr, obj, str } from './schema.mjs';

const nonEmpty = { minLength: 1 };

export const characterRoleValues = ['npc', 'player', 'companion'];

export const characterCardShape = obj(
  {
    id: str(nonEmpty),
    name: str(nonEmpty),
    role: str(nonEmpty),
    description: str(),
    personality: str(),
    scenario: str(),
    greeting: str(),
    exampleDialogue: str(),
    systemPrompt: str(),
    postHistory: str(),
    tags: arr(str()),
    creator: str(),
    version: str(),
    source: str(nonEmpty),
  },
  {
    optional: [
      'personality',
      'scenario',
      'greeting',
      'exampleDialogue',
      'systemPrompt',
      'postHistory',
      'tags',
      'creator',
      'version',
    ],
  },
);

/** role 不是 schema 枚举，单独判一次，错误信息要能指出值。 */
export function assertCharacterRole(card) {
  if (!characterRoleValues.includes(card.role)) {
    const error = new Error(`角色 ${card.id} 的 role 非法：${card.role}（只接受 ${characterRoleValues.join(' / ')}）`);
    error.code = 'card.bad_role';
    throw error;
  }
  return card;
}
