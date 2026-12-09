'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const activity = fs.readFileSync(
  path.join(__dirname, '../android/app/src/main/java/ai/gamemind/MainActivity.kt'),
  'utf8'
);

test('replacing the text model awaits agent shutdown and disarms input before loading', () => {
  const helperStart = activity.indexOf('private suspend fun stopAgentAndAwait()');
  const modelStart = activity.indexOf('private fun loadSelectedModel(uri: android.net.Uri)');
  const helper = activity.slice(helperStart, modelStart);
  const modelEnd = activity.indexOf('private fun loadSelectedVisionProjector', modelStart);
  const body = activity.slice(modelStart, modelEnd);

  const cancelPending = helper.indexOf('cancelPendingAgentStart()');
  const disarm = helper.indexOf('GameMindInputAccessibilityService.disarmActiveService()');
  const stopAgent = helper.indexOf('window.stopGameMindAgent');
  const awaitStop = body.indexOf('stopAgentAndAwait()');
  const load = body.indexOf('modelManager.loadFromUri(uri)');

  assert.ok(helperStart >= 0 && modelStart > helperStart && modelEnd > modelStart);
  assert.ok(cancelPending >= 0 && disarm > cancelPending && stopAgent > disarm);
  assert.ok(awaitStop >= 0 && load > awaitStop);
});
