import assert from 'node:assert/strict';
import test from 'node:test';

import { buildWindowRegistry, builtinWindows, defineWindow } from '../hosts/web/public/window-registry.mjs';
import { WINDOW_IDS, defaultWindows } from '../hosts/web/public/windows-core.mjs';

test('defineWindow：校验 id / 标题 / 尺寸', () => {
  assert.throws(() => defineWindow({ id: 'Bad Id', title: 'x' }), /id 不合法/);
  assert.throws(() => defineWindow({ id: 'ok', title: '' }), /缺少 title/);
  assert.throws(() => defineWindow({ id: 'ok', title: 'x', defaultRect: { x: 0, y: 0, w: 10, h: 10 } }), /默认尺寸太小/);

  const def = defineWindow({ id: 'ok', title: '好', defaultRect: { x: 1, y: 2, w: 300, h: 200 } });
  assert.equal(def.icon, '▫');
  assert.equal(def.defaultVisible, true);
});

test('buildWindowRegistry：重复 id 报错', () => {
  assert.throws(() => buildWindowRegistry([
    { id: 'a', title: '甲' },
    { id: 'a', title: '乙' },
  ]), /窗口重复/);
});

test('内置窗口：图鉴默认隐藏，其他窗口都有图标与默认位置', () => {
  const reg = builtinWindows();
  assert.ok(reg.ids.includes('codex'));
  assert.equal(reg.get('codex').defaultVisible, false);
  assert.ok(reg.get('log').defaultVisible);

  for (const def of reg.list) {
    assert.ok(def.icon && def.icon !== '');
    assert.ok(def.defaultRect.w >= 160);
  }
});

test('windows-core 的默认摆位来自注册表', () => {
  const reg = builtinWindows();
  const state = defaultWindows();

  assert.deepEqual(WINDOW_IDS, reg.ids);
  for (const def of reg.list) {
    const win = state.windows[def.id];
    assert.equal(win.x, def.defaultRect.x);
    assert.equal(win.vis, def.defaultVisible);
  }
});

test('embed 窗口：kind=embed 且带 src', () => {
  const reg = builtinWindows();
  const demo = reg.get('demo');
  assert.equal(demo.kind, 'embed');
  assert.equal(demo.src, './apps/demo/index.html');
  const def = defineWindow({ id: 'x', title: 'X', kind: 'embed', src: './x.html' });
  assert.equal(def.kind, 'embed');
  assert.equal(def.src, './x.html');
});
