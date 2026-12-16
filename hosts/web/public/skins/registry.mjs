/**
 * 全局 UI 皮肤注册表（主界面）。
 *
 * 皮肤 = 一份 CSS（可选贴图目录 skins/<id>/）+ 一个条目。
 * 只依赖 CSS 变量与 DOM 语义钩子，新增风格不改 app.js。
 *
 * 契约见 docs/25-全局UI皮肤规范.md。
 */

export const SKINS = [
  { id: 'default', label: '默认 · 冷夜', css: './skins/default.css' },
  { id: 'ember', label: '余烬 · 暖色', css: './skins/ember.css' },
];

export const DEFAULT_SKIN = 'default';

export function resolveSkin(id) {
  return SKINS.find((skin) => skin.id === id) ?? SKINS.find((skin) => skin.id === DEFAULT_SKIN) ?? SKINS[0];
}

export function skinAssetDir(id) {
  return `./skins/${resolveSkin(id).id}/`;
}
