'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('Genshin gameplay loop uses original OCR output without localization rewriting', () => {
  const start = html.indexOf('const recognizeGenshinScreen=');
  assert.notEqual(start, -1);
  const end = html.indexOf('};', start);
  assert.notEqual(end, -1);
  const recognizer = html.slice(start, end + 2);
  assert.match(recognizer, /ocrProvider\.recognizeLatestFrame\(\)/);
  assert.doesNotMatch(recognizer, /GenshinLiveOcrTranslation|translateGenshinContent|translateOcrResult/);
});

test('Genshin gameplay adapter advertises vision-gated movement and camera capabilities', () => {
  assert.match(html, /id:"genshin\.gameplay"/);
  assert.match(html, /"local-vision","calibrated-movement","camera-control","calibrated-interact"/);
});


test('Genshin gameplay requires and forwards an explicit session objective', () => {
  assert.match(html, /id="genshinAgentGoal"/);
  assert.match(html, /goal:document\.getElementById\('genshinAgentGoal'\)\?\.value\.trim\(\)\|\|''/);
  assert.match(html, /if\(!goal\)throw new Error\('اكتب هدف جلسة Genshin Impact أولاً'\)/);
  assert.match(html, /لا يُعدّ ذلك دليلاً تلقائياً على اكتماله/);
});
