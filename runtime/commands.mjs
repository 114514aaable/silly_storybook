/**
 * CommandRouter：宿主命令 → 场景里的行动。
 *
 * 借 docs/07 模式 7：CLI/Web 只解析成 Command，runtime 只处理 Command。
 * 这里只做匹配并返回结构化错误（有限错误码），真正的结算在 StoryRuntime。
 */

import { validate } from '../contracts/schema.mjs';
import { storyCommandShape } from '../contracts/action.mjs';
import { ERROR_CODES, gameError } from '../contracts/errors.mjs';
import { availableActions } from './scenes.mjs';

export function parseCommand(raw) {
  return validate(raw, storyCommandShape);
}

export function resolveCommand(command, { node, state }) {
  if (command.kind === 'wait') return { wait: true };

  const candidates = availableActions(node, state);

  switch (command.kind) {
    case 'choose': {
      const exists = node.actions.some((item) => item.id === command.choiceId);
      if (!exists) {
        return {
          error: gameError(
            ERROR_CODES.COMMAND_UNKNOWN,
            `这个场景里没有「${command.choiceId}」这个行动。`,
            { hint: '用 view 重新拿一次 choices。' },
          ),
        };
      }
      const action = candidates.find((item) => item.id === command.choiceId);
      if (!action) {
        const definition = node.actions.find((item) => item.id === command.choiceId);
        return {
          error: gameError(
            ERROR_CODES.COMMAND_UNAVAILABLE,
            `「${definition.label}」现在做不了（条件或地点不满足）。`,
          ),
        };
      }
      return { action };
    }

    case 'move': {
      const action = candidates.find((item) => item.kind === 'move' && item.location === command.to);
      if (!action) {
        return {
          error: gameError(ERROR_CODES.COMMAND_UNAVAILABLE, `现在去不了「${command.to}」。`),
        };
      }
      return { action };
    }

    case 'talk': {
      const action = candidates.find((item) => item.kind === 'talk' && item.npcId === command.npcId);
      if (!action) {
        return {
          error: gameError(ERROR_CODES.COMMAND_UNAVAILABLE, `现在没法跟「${command.npcId}」说话（人不在这里，或者时机不对）。`),
        };
      }
      return { action };
    }

    case 'use': {
      const action = candidates.find((item) => item.kind === 'use' && item.target === command.targetId);
      if (!action) {
        return {
          error: gameError(ERROR_CODES.COMMAND_UNAVAILABLE, `现在用不了「${command.targetId}」。`),
        };
      }
      return { action };
    }

    default:
      return { error: gameError(ERROR_CODES.COMMAND_INVALID, `未知命令：${command.kind}`) };
  }
}

/**
 * 对外契约 NarrativeAction → 宿主命令 StoryCommand。
 * 整个工程只有这一个适配点；其它地方不要各写一套。
 */
export function fromNarrativeAction(action) {
  const version = action.expectedVersion === undefined ? {} : { expectedVersion: action.expectedVersion };
  switch (action.kind) {
    case 'move':
      return { kind: 'move', to: action.target, ...version };
    case 'talk':
      return { kind: 'talk', npcId: action.target, ...version };
    case 'use':
      return { kind: 'use', targetId: action.target, ...version };
    case 'wait':
      return { kind: 'wait', ...version };
    default:
      return { kind: 'choose', choiceId: action.id, ...version };
  }
}
