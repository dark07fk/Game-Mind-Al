'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('Arabic voice UI reports ASR as integrated source but not yet recording-ready', () => {
  const html = read('index.html');
  assert.ok(html.includes('أُضيف محرك التعرف إلى مصدر Android الاختياري'));
  assert.ok(html.includes('واجهة الضغط للتسجيل، وطلب إذن الميكروفون عند الحاجة'));
  assert.ok(html.includes('لا يُطلب إذن الميكروفون ولا يُسجّل أي صوت حالياً'));
  assert.ok(!html.includes('التعرف على الكلام Moonshine لم يُربط بعد'));
});

test('Moonshine engine remains isolated behind the optional Sherpa source set', () => {
  const gradle = read('android/app/build.gradle.kts');
  const engine = read('android/app/src/sherpa/java/ai/gamemind/voice/SherpaArabicMoonshineEngine.kt');
  assert.ok(gradle.includes('if (withSherpaRuntime)'));
  assert.ok(gradle.includes('src/sherpa/java'));
  assert.ok(engine.includes('decoder_model_merged.ort'));
  assert.ok(engine.includes('SAMPLE_RATE = 16000'));
  assert.ok(engine.includes('MAX_SAMPLE_COUNT = SAMPLE_RATE * 20'));
  assert.ok(engine.includes('stream.release()'));
  assert.ok(engine.includes('engineMutex.withLock'));
});

test('microphone permission is not declared until the explicit capture flow is implemented', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.ok(!manifest.includes('android.permission.RECORD_AUDIO'));
});
