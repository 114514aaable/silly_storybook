/**
 * 内容装载：canon 与 content 分开装载、分开校验。
 *
 * 借 docs/07 模式 6：每个阶段输入/输出明确，可单测，不需要起 CLI。
 * 宿主和测试都走这里，不直接 import 节点文件——写错只会在装载期炸。
 */

import { CANON } from '../canon/tavern.mjs';
import tavernContent from './tavern/index.mjs';
import { validateCanon, validateContent } from '../runtime/validate.mjs';

export function loadCanon(canon) {
  return validateCanon(canon);
}

export function loadContent(content, canon) {
  return validateContent(content, canon);
}

export function loadTavern() {
  const canon = loadCanon(CANON);
  const content = loadContent(tavernContent, canon);
  return { canon, content };
}
