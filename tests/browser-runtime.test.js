'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('browser builds expose the native provider and AI adapter globals', () => {
  const context = vm.createContext({});
  const providerSource = fs.readFileSync('core/native-model-provider.js', 'utf8');
  const adapterSource = fs.readFileSync('core/ai-adapter.js', 'utf8');

  vm.runInContext(providerSource, context, { filename: 'native-model-provider.js' });
  vm.runInContext(adapterSource, context, { filename: 'ai-adapter.js' });

  assert.equal(typeof context.GameMindNativeProvider.createNativeModelProvider, 'function');
  assert.equal(typeof context.GameMindAIAdapter.createAiAdapter, 'function');
  assert.equal(typeof context.GameMindAIAdapter.validateProposal, 'function');
});
