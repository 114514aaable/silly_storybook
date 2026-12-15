/**
 * 故事书目录：书架上有哪些书。
 *
 * 一个故事包 = canon（设定）+ content（剧情节点）。
 * 以后加书只改这里；不碰 runtime。
 */

import { CANON as tavernCanon } from '../canon/tavern.mjs';
import tavernContent from './tavern/index.mjs';
import { CANON as lanternCanon } from '../canon/lantern.mjs';
import lanternContent from './lantern/index.mjs';
import { CANON as khasfaraCanon } from '../canon/khasfara.mjs';
import khasfaraContent from './khasfara/index.mjs';

export const STORY_PACKS = [
  { canon: tavernCanon, content: tavernContent },
  { canon: lanternCanon, content: lanternContent },
  { canon: khasfaraCanon, content: khasfaraContent },
];
