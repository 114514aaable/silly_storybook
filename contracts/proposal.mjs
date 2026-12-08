/**
 * NarrativeProposal：AI 端口的输出契约（M2 才会接上）。
 *
 * 现在只定义形状和边界，不实现任何角色：
 * - AI 只能提案，输出里不允许出现 Effect / next / 世界写入；
 * - 信息不够就返回 inspectRequests，不许猜（AGENTS.md §5）。
 */

import { arr, num, obj, oneOf, str } from './schema.mjs';

const nonEmpty = { minLength: 1 };

export const choiceProposalShape = obj(
  {
    id: str(nonEmpty),
    label: str(nonEmpty),
    suggestedAction: str({ nullable: true }),
  },
  { optional: ['suggestedAction'] },
);

export const inspectRequestShape = obj({
  entityId: str(nonEmpty),
  fields: arr(str(nonEmpty), { min: 1 }),
});

export const narrativeProposalShape = obj(
  {
    kind: oneOf('narration', 'dialogue', 'gm', 'continuity'),
    text: str(),
    choices: arr(choiceProposalShape),
    suggestedActions: arr(str(nonEmpty)),
    inspectRequests: arr(inspectRequestShape),
    meta: obj({
      model: str({ minLength: 1 }),
      promptHash: str({ minLength: 1 }),
      latencyMs: num({ min: 0 }),
    }),
  },
  { optional: ['text', 'choices', 'suggestedActions', 'inspectRequests'] },
);
