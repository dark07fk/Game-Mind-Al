'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = path => fs.readFileSync(require.resolve(path), 'utf8');

test('Android OCR captures an atomic JPEG and monotonic timestamp pair', () => {
  const capture = read('../android/app/src/main/java/ai/gamemind/capture/GameMindScreenCaptureService.kt');
  const bridge = read('../android/app/src/main/java/ai/gamemind/bridge/GameMindJsBridge.kt');
  const activity = read('../android/app/src/main/java/ai/gamemind/MainActivity.kt');

  assert.match(capture, /fun latestFrameSnapshot\(\): Pair<String, Long>\?/);
  assert.match(capture, /Base64\.encodeToString\(frame\.jpeg, Base64\.NO_WRAP\) to frame\.capturedAtMs/);
  assert.match(bridge, /ocrFrameSnapshotProvider: \(\) -> Pair<String, Long>\?/);
  assert.match(bridge, /\.put\("capturedAtMs", capturedAtMs\)/);
  assert.match(activity, /ocrFrameSnapshotProvider = \{ captureService\?\.latestFrameSnapshot\(\) \}/);
});
