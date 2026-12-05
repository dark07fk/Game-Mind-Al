'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  analyzeWifiEnvironment,
  recommendWifiAction,
  bandForFrequency,
  channelForFrequency
} = require('../core/wifi-signal-intelligence');

test('يتعرف على نطاقات Wi-Fi والقنوات الشائعة', () => {
  assert.equal(bandForFrequency(2412), '2.4GHz');
  assert.equal(bandForFrequency(5180), '5GHz');
  assert.equal(bandForFrequency(5975), '6GHz');
  assert.equal(channelForFrequency(2437), 6);
  assert.equal(channelForFrequency(2484), 14);
});

test('يرصد ضعف الإشارة دون الخلط بينه وبين ازدحام القناة', () => {
  const result = analyzeWifiEnvironment({
    current: { frequencyMhz: 2437, rssiDbm: -82 },
    scans: [{ frequencyMhz: 2437, rssiDbm: -60 }],
    latencyMs: 28,
    packetLossPercent: 0
  });
  assert.equal(result.signal, 'weak');
  assert.equal(result.diagnosis, 'weak-signal');
  assert.equal(recommendWifiAction(result).automatic, false);
});

test('يقدّر ازدحام القناة من الشبكات المرئية المتداخلة فقط', () => {
  const result = analyzeWifiEnvironment({
    current: { frequencyMhz: 2437, rssiDbm: -55 },
    scans: [
      { frequencyMhz: 2432, rssiDbm: -45 },
      { frequencyMhz: 2437, rssiDbm: -50 },
      { frequencyMhz: 2442, rssiDbm: -48 },
      { frequencyMhz: 5180, rssiDbm: -35 }
    ],
    latencyMs: 24,
    packetLossPercent: 0
  });
  assert.equal(result.currentChannel, 6);
  assert.equal(result.nearbyNetworksOnBand, 3);
  assert.equal(result.bandCounts['5GHz'], 1);
  assert.equal(result.diagnosis, 'possible-channel-congestion');
  assert.equal(recommendWifiAction(result).action, 'review-router-channel-or-try-another-band');
});

test('يفصل فقدان الحزم وارتفاع التأخير عن قوة الإشارة', () => {
  const packetLoss = analyzeWifiEnvironment({
    current: { frequencyMhz: 5180, rssiDbm: -50 },
    scans: [],
    latencyMs: 30,
    packetLossPercent: 8
  });
  assert.equal(packetLoss.signal, 'excellent');
  assert.equal(packetLoss.diagnosis, 'packet-loss');

  const latency = analyzeWifiEnvironment({
    current: { frequencyMhz: 5180, rssiDbm: -50 },
    latencyMs: 180,
    packetLossPercent: 0
  });
  assert.equal(latency.diagnosis, 'high-latency');
});

test('يرفض بيانات المسح غير الصالحة ولا يصدر توصية تلقائية', () => {
  const result = analyzeWifiEnvironment({
    current: { frequencyMhz: 999, rssiDbm: 10 },
    scans: [null, {}, { frequencyMhz: 2412, rssiDbm: -200 }]
  });
  assert.equal(result.currentBand, 'unknown');
  assert.equal(result.nearbyNetworksOnBand, 0);
  assert.equal(result.diagnosis, 'insufficient-data');
  assert.equal(recommendWifiAction(result).automatic, false);
});
