/**
 * StoryMeta：一个故事的元数据。
 *
 * 对应 docs/09 §2.1。它是"故事包"的身份证，不是运行时状态；
 * 以后多故事时由 StoryCatalog 提供，v1 直接从 content/tavern 导出。
 */

import { arr, num, obj, str } from './schema.mjs';

const nonEmpty = { minLength: 1 };

export const storyMetaShape = obj(
  {
    contentId: str(nonEmpty),
    version: str(nonEmpty),
    title: str(nonEmpty),
    description: str(nonEmpty),
    startNode: str(nonEmpty),
    author: str(),
    license: str(),
    estimatedMinutes: num({ integer: true, min: 1 }),
    contentWarnings: arr(str(nonEmpty)),
    coverAsset: str(nonEmpty),
  },
  {
    optional: ['author', 'license', 'estimatedMinutes', 'contentWarnings', 'coverAsset'],
  },
);
