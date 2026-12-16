import assert from 'node:assert/strict';
import test from 'node:test';
import { access, readdir } from 'node:fs/promises';
import path from 'node:path';

import { SKINS, DEFAULT_SKIN, resolveSkin, skinAssetDir } from '../hosts/web/public/skins/registry.mjs';

const PUBLIC = path.join(import.meta.dirname, '..', 'hosts', 'web', 'public');

test('皮肤注册表：id 唯一、必须有默认皮肤', () => {
  const ids = SKINS.map((skin) => skin.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes(DEFAULT_SKIN));
  for (const skin of SKINS) {
    assert.match(skin.id, /^[a-z][a-z0-9-]*$/);
    assert.ok(skin.label);
  }
});

test('皮肤注册表：每套皮肤的 CSS 文件都存在', async () => {
  for (const skin of SKINS) {
    assert.ok(skin.css, `${skin.id} 缺少 css 路径`);
    await access(path.join(PUBLIC, ...skin.css.replace(/^\.\//, '').split('/')));
  }
});

test('皮肤解析：未知 id 回退默认', () => {
  assert.equal(resolveSkin('ember').id, 'ember');
  assert.equal(resolveSkin('nope').id, DEFAULT_SKIN);
  assert.equal(resolveSkin(undefined).id, DEFAULT_SKIN);
  assert.equal(skinAssetDir('ember'), './skins/ember/');
});

test('皮肤目录：skins 下只放注册过的 css', async () => {
  const files = (await readdir(path.join(PUBLIC, 'skins'))).filter((name) => name.endsWith('.css'));
  const registered = SKINS.map((skin) => path.basename(skin.css));
  assert.deepEqual(files.sort(), registered.sort());
});
