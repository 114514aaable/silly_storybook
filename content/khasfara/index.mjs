/**
 * 卡法拉萨（Khas Fara）：改编自 Jason Morningstar 的同名模组（CC-BY 3.0）。
 */

import { CANON } from '../../canon/khasfara.mjs';
import { NODES, START_NODE } from './nodes.mjs';

const khasfaraContent = {
  id: 'khasfara',
  title: '卡法拉萨 · 恐惧之村',
  canonId: CANON.id,
  version: '0.1.0',
  description: '干谷里的小村，一个自称女巫的女人，和一群来找鬣狗的豺狼人。',
  estimatedMinutes: 50,
  author: 'Jason Morningstar（改编：storybook）',
  license: 'CC-BY-3.0',
  start: START_NODE,
  nodes: NODES,
};

export default khasfaraContent;
