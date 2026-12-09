/**
 * 第二本书（占位）：灯塔的最后一夜。
 *
 * 只用来验证书架、多故事、按书过滤存档；内容本身两幕就结束。
 */

import { CANON } from '../../canon/lantern.mjs';
import { NODES, START_NODE } from './nodes.mjs';

const lanternContent = {
  id: 'lantern',
  title: '灯塔的最后一夜',
  canonId: CANON.id,
  version: '0.0.1',
  description: '风暴夜，灯塔上多了一个不该出现的人。',
  estimatedMinutes: 5,
  author: 'storybook',
  license: 'internal',
  start: START_NODE,
  nodes: NODES,
};

export default lanternContent;
