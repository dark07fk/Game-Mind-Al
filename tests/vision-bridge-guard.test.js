'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const bridge = fs.readFileSync(
  path.join(root, 'android/app/src/main/java/ai/gamemind/bridge/GameMindJsBridge.kt'),
  'utf8'
);

test('local vision rejects oversized decoded frames before native image inference', () => {
  assert.ok(bridge.includes('inJustDecodeBounds = true'));
  assert.ok(bridge.includes('MAX_VISION_IMAGE_DIMENSION = 8192'));
  assert.ok(bridge.includes('MAX_VISION_IMAGE_PIXELS = 16L * 1024L * 1024L'));
  assert.ok(bridge.includes('imageBounds.outWidth.toLong() * imageBounds.outHeight.toLong()'));
});

test('local vision clears the copied image bytes on normal completion and launch cancellation', () => {
  assert.ok(bridge.includes('finally {\n                image.fill(0)'));
  assert.ok(bridge.includes('job.invokeOnCompletion {\n            image.fill(0)'));
  assert.ok(bridge.includes('synchronized(activeJobs) { activeJobs.add(job) }'));
  assert.ok(bridge.includes('synchronized(activeJobs) { activeJobs.remove(job) }'));
});

test('vision inference remains serialized with text inference', () => {
  assert.match(bridge, /inferenceMutex\.withLock\s*\{\s*engine\.sendImagePrompt/);
  assert.match(bridge, /inferenceMutex\.withLock\s*\{\s*engine\.sendUserPrompt/);
});
