'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const activity = fs.readFileSync(
  path.join(__dirname, '../android/app/src/main/java/ai/gamemind/MainActivity.kt'),
  'utf8'
);

test('replacing the text model stops gameplay and disarms input before loading', () => {
  const start = activity.indexOf('private fun loadSelectedModel(uri: android.net.Uri)');
  const end = activity.indexOf('private fun loadSelectedVisionProjector', start);
  const body = activity.slice(start, end);
  const stopAgent = body.indexOf('window.stopGameMindAgent');
  const cancelPending = body.indexOf('cancelPendingAgentStart()');
  const disarm = body.indexOf('GameMindInputAccessibilityService.disarmActiveService()');
  const load = body.indexOf('modelManager.loadFromUri(uri)');

  assert.ok(start >= 0 && end > start);
  assert.ok(stopAgent >= 0 && cancelPending > stopAgent);
  assert.ok(disarm > cancelPending && load > disarm);
});
