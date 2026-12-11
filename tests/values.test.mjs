import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_BANDS, allowedOutcomes, classifyRatio, loadValues, measure } from '../codex/values.mjs';

test('默认档位：从超出理解到远小于', () => {
  assert.equal(classifyRatio(5000).label, '超出理解');
  assert.equal(classifyRatio(10).label, '远大于');
  assert.equal(classifyRatio(2.5).label, '大于');
  assert.equal(classifyRatio(1).label, '相持');
  assert.equal(classifyRatio(0.05).label, '远小于');
});

test('世界自定义档位：读数来自世界书，不是硬编码', () => {
  const { bands } = loadValues({
    values: {
      bands: [
        { id: 'myth', min: 100, label: '神话级', verdict: 'auto-success' },
        { id: 'human', min: 1, label: '同一层次', verdict: 'check' },
        { id: 'mortal', min: 0, label: '凡俗', verdict: 'fail' },
      ],
    },
  });

  assert.equal(classifyRatio(150, bands).label, '神话级');
  assert.equal(classifyRatio(1, bands).label, '同一层次');
  assert.equal(classifyRatio(0.1, bands).label, '凡俗');
});

test('档位按 min 降序排列，保证先命中高段', () => {
  const { bands } = loadValues({
    values: {
      bands: [
        { id: 'low', min: 0, label: '低', verdict: 'fail' },
        { id: 'high', min: 100, label: '高', verdict: 'auto-success' },
      ],
    },
  });

  assert.equal(bands[0].id, 'high');
  assert.equal(classifyRatio(50, bands).label, '低');
});

test('非法档位直接报错', () => {
  assert.throws(
    () => loadValues({ values: { bands: [{ min: 1, label: 'x', verdict: 'maybe' }] } }),
    /verdict/,
  );
  assert.throws(
    () => loadValues({ values: { bands: [{ min: '1', label: 'x', verdict: 'check' }] } }),
    /min/,
  );
});

test('世界不写 bands 时退回默认值，但不修改默认常量', () => {
  const { bands } = loadValues({});
  assert.equal(bands.length, DEFAULT_BANDS.length);
  bands[0].label = '被改了';
  assert.equal(DEFAULT_BANDS[0].label, '超出理解');
});

test('比较方式：线性用比值，对数用差值，档位用下标差', () => {
  assert.equal(measure({ kind: 'linear', a: 200, b: 100 }).score, 2);
  assert.equal(measure({ kind: 'log', a: 200, b: 100 }).score, 100);
  assert.equal(measure({ kind: 'ordinal', a: '金丹', b: '练气', order: ['练气', '筑基', '金丹'] }).score, 2);
});

test('比较方式：分贝差 100 和力的比值 1.5 是两码事', () => {
  const loudness = measure({ kind: 'log', a: 200, b: 100 }).score;
  const force = measure({ kind: 'linear', a: 150, b: 100 }).score;

  assert.equal(loudness, 100);
  assert.equal(force, 1.5);
});

test('世界可指定每个标尺的比较方式', () => {
  const { scales } = loadValues({
    values: {
      scales: {
        force: { unit: 'N', comparison: 'linear' },
        loudness: { unit: 'dB', comparison: 'log' },
      },
    },
  });

  assert.equal(scales.force.comparison, 'linear');
  assert.equal(scales.loudness.comparison, 'log');
});

test('未知比较方式报错', () => {
  assert.throws(() => measure({ kind: 'quantum', a: 1, b: 2 }), /未知比较方式/);
  assert.throws(
    () => loadValues({ values: { scales: { x: { comparison: 'magic' } } } }),
    /comparison/,
  );
});

test('每个标尺可以有自己的档位表', () => {
  const values = loadValues({
    values: {
      scales: {
        force: { unit: 'N', comparison: 'linear' },
        loudness: { unit: 'dB', comparison: 'log' },
      },
      bands: {
        force: [
          { id: 'over', min: 5, label: '压制', verdict: 'auto-success' },
          { id: 'even', min: 0.5, label: '接近', verdict: 'check' },
          { id: 'under', min: 0, label: '不足', verdict: 'fail' },
        ],
        loudness: [
          { id: 'deafening', min: 60, label: '震耳欲聋', verdict: 'auto-success' },
          { id: 'loud', min: 10, label: '更响', verdict: 'check' },
          { id: 'quiet', min: 0, label: '差不多', verdict: 'fail' },
        ],
      },
    },
  });

  // 力：2.5 倍 → 接近
  assert.equal(values.classify('force', measure({ kind: 'linear', a: 100, b: 40 }).score).label, '接近');
  // 声：差 100 dB → 震耳欲聋
  assert.equal(values.classify('loudness', measure({ kind: 'log', a: 200, b: 100 }).score).label, '震耳欲聋');
});

test('指数比较：震级差 2 级', () => {
  assert.equal(measure({ kind: 'exp', a: 7, b: 5 }).score, 2);
});

test('未知标尺退回默认档位表', () => {
  const values = loadValues({});
  assert.equal(values.classify('whatever', 2.5).label, '大于');
});

test('结局范围：按 verdict 给默认集合', () => {
  assert.deepEqual(allowedOutcomes({ verdict: 'auto-success' }), ['auto-success', 'success', 'miracle']);
  assert.ok(allowedOutcomes({ verdict: 'check' }).includes('costly-success'));
  assert.ok(allowedOutcomes({ verdict: 'fail' }).includes('disaster'));
});

test('结局范围：世界可以自定义，且覆写优先级最高', () => {
  const { bands } = loadValues({
    values: {
      bands: [
        { id: 'beyond', min: 100, label: '超出理解', verdict: 'auto-success', outcomes: ['miracle', 'world-changing'] },
      ],
    },
  });

  assert.deepEqual(allowedOutcomes(bands[0]), ['miracle', 'world-changing']);
});
