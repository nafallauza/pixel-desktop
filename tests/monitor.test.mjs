import assert from 'node:assert';
import { pickMonitor } from '../pixel-desktop@nafallauza/monitor.js';

const laptop = { index: 0, builtin: true, width: 1920, height: 1080 };
const tv = { index: 1, builtin: false, width: 2560, height: 1440 };
const small = { index: 2, builtin: false, width: 1366, height: 768 };

// laptop only: every choice lands on the laptop
for (const c of ['auto', 'laptop', 'external']) assert.strictEqual(pickMonitor([laptop], c, 0), 0);
// laptop + external
assert.strictEqual(pickMonitor([laptop, tv], 'auto', 0), 1);
assert.strictEqual(pickMonitor([laptop, tv], 'laptop', 1), 0);
assert.strictEqual(pickMonitor([laptop, tv], 'external', 0), 1);
// any external wins in auto, even a smaller one (plug in = room moves there)
assert.strictEqual(pickMonitor([laptop, small], 'auto', 0), 2);
assert.strictEqual(pickMonitor([laptop, small], 'external', 0), 2);
// two externals: the larger one
assert.strictEqual(pickMonitor([laptop, small, tv], 'external', 0), 1);
// lid closed (no builtin): laptop falls back to the primary
assert.strictEqual(pickMonitor([tv], 'laptop', 1), 1);
// same size, laptop is primary: auto still takes the external
assert.strictEqual(pickMonitor([laptop, { ...tv, width: 1920, height: 1080 }], 'auto', 0), 1);
// two same-size externals: prefer the primary
assert.strictEqual(pickMonitor([laptop, { ...small, ...tv, index: 2 }, tv], 'auto', 1), 1);
assert.strictEqual(pickMonitor([], 'auto', 0), 0);
console.log('monitor ok');
