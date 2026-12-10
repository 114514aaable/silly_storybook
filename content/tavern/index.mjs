/**
 * 酒馆切片的内容包：只放剧情节点。
 *
 * 名词（地点/NPC/时钟/线索）在 canon/tavern.mjs；这里只引用 id，不复制。
 */

import { CANON } from '../../canon/tavern.mjs';
import { NODES, START_NODE } from './nodes.mjs';

const tavernContent = {
  id: 'tavern',
  title: '酒馆的一夜',
  canonId: CANON.id,
  version: '0.1.0',
  description: '雨夜，一间酒馆，三条线索，两个各怀心事的人。',
  estimatedMinutes: 25,
  author: 'storybook',
  license: 'internal',
  start: START_NODE,
  packs: { requires: ['activity.lockpick'], suggests: ['activity.cook'] },
  nodes: NODES,
};

export default tavernContent;
