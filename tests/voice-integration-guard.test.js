'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('Arabic voice UI reports ASR as integrated source but not yet recording-ready', () => {
  const html = read('index.html');
  assert.match(html, /أُضيف محرك التعرف إلى مصدر Android الاختياري/);
  assert.match(html, /واجهة الضغط للتسجيل، وطلب إذن الميكروفون عند الحاجة/);
  assert.match(html, /لا يُطلب إذن الميكروفون ولا يُسجّل أي صوت حالياً/);
  assert.doesNotMatch(html, /التعرف على الكلام Moonshine لم يُربط بعد/);
});

test('Moonshine engine remains isolated behind the optional Sherpa source set', () => {
  const gradle = read('android/app/build.gradle.kts');
  const engine = read('android/app/src/sherpa/java/ai/gamemind/voice/SherpaArabicMoonshineEngine.kt');
  assert.match(gradle, /if \(withSherpaRuntime\)[\\s\\S]*src\\/sherpa\\/java/);
  assert.match(engine, /decoder_model_merged\\.ort/);
  assert.match(engine, /SAMPLE_RATE = 16000/);
  assert.match(engine, /MAX_SAMPLE_COUNT = SAMPLE_RATE \* 20/);
  assert.match(engine, /stream\\.release\\(\\)/);
  assert.match(engine, /engineMutex\\.withLock/);
});

test('microphone permission is not declared until the explicit capture flow is implemented', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.doesNotMatch(manifest, /android\\.permission\\.RECORD_AUDIO/);
});
