'use strict';

const BAND_24_MIN = 2400;
const BAND_24_MAX = 2500;

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeScan(scan) {
  if (!scan || !finite(scan.frequencyMhz) || !finite(scan.rssiDbm)) return null;
  if (scan.frequencyMhz < 2300 || scan.frequencyMhz > 7125) return null;
  if (scan.rssiDbm < -110 || scan.rssiDbm > 0) return null;
  return {
    frequencyMhz: scan.frequencyMhz,
    rssiDbm: scan.rssiDbm
  };
}

function bandForFrequency(frequencyMhz) {
  if (frequencyMhz >= BAND_24_MIN && frequencyMhz <= BAND_24_MAX) return '2.4GHz';
  if (frequencyMhz >= 4900 && frequencyMhz <= 5900) return '5GHz';
  if (frequencyMhz >= 5925 && frequencyMhz <= 7125) return '6GHz';
  return 'unknown';
}

function channelForFrequency(frequencyMhz) {
  if (frequencyMhz === 2484) return 14;
  if (frequencyMhz >= 2412 && frequencyMhz <= 2472) {
    const channel = Math.round((frequencyMhz - 2407) / 5);
    return channel >= 1 && channel <= 13 ? channel : null;
  }
  if (frequencyMhz >= 5000 && frequencyMhz <= 5900) {
    const channel = Math.round((frequencyMhz - 5000) / 5);
    return channel > 0 ? channel : null;
  }
  return null;
}

function analyzeWifiEnvironment(input = {}) {
  const scans = Array.isArray(input.scans) ? input.scans.map(normalizeScan).filter(Boolean) : [];
  const current = normalizeScan(input.current);
  const latencyMs = finite(input.latencyMs) && input.latencyMs >= 0 ? input.latencyMs : null;
  const packetLossPercent = finite(input.packetLossPercent)
    ? Math.max(0, Math.min(100, input.packetLossPercent))
    : null;
  const bandCounts = { '2.4GHz': 0, '5GHz': 0, '6GHz': 0, unknown: 0 };
  for (const scan of scans) bandCounts[bandForFrequency(scan.frequencyMhz)] += 1;

  const currentBand = current ? bandForFrequency(current.frequencyMhz) : 'unknown';
  const currentChannel = current ? channelForFrequency(current.frequencyMhz) : null;
  const nearbyOnBand = currentBand === 'unknown'
    ? []
    : scans.filter(scan => bandForFrequency(scan.frequencyMhz) === currentBand);
  const channelLoad = currentChannel == null ? null : nearbyOnBand.reduce((sum, scan) => {
    const otherChannel = channelForFrequency(scan.frequencyMhz);
    if (otherChannel == null) return sum;
    const overlap = Math.max(0, 1 - Math.abs(otherChannel - currentChannel) / (currentBand === '2.4GHz' ? 5 : 4));
    const strength = Math.max(0, Math.min(1, (scan.rssiDbm + 100) / 65));
    return sum + overlap * strength;
  }, 0);

  const signal = current ? (
    current.rssiDbm >= -55 ? 'excellent' :
      current.rssiDbm >= -67 ? 'good' :
        current.rssiDbm >= -75 ? 'fair' : 'weak'
  ) : 'unknown';

  let diagnosis = 'insufficient-data';
  if (current && (current.rssiDbm <= -75) && (latencyMs == null || latencyMs < 100) &&
      (packetLossPercent == null || packetLossPercent < 2)) {
    diagnosis = 'weak-signal';
  } else if (packetLossPercent != null && packetLossPercent >= 3) {
    diagnosis = 'packet-loss';
  } else if (latencyMs != null && latencyMs >= 100) {
    diagnosis = 'high-latency';
  } else if (channelLoad != null && channelLoad >= 1.5) {
    diagnosis = 'possible-channel-congestion';
  } else if (current) {
    diagnosis = 'connection-looks-stable';
  }

  return {
    currentBand,
    currentChannel,
    signal,
    diagnosis,
    nearbyNetworksOnBand: nearbyOnBand.length,
    bandCounts,
    channelLoad: channelLoad == null ? null : Number(channelLoad.toFixed(3)),
    latencyMs,
    packetLossPercent,
    confidence: scans.length >= 3 && current ? 'moderate' : 'low',
    limitations: [
      'Wi-Fi scan results show nearby access points, not all radio interference sources.',
      'Channel load is an estimate from visible networks, not a spectrum-analyzer measurement.',
      'The app cannot change router channels or transmit power.'
    ]
  };
}

function recommendWifiAction(analysis) {
  if (!analysis || typeof analysis !== 'object') return { action: 'collect-data', automatic: false };
  switch (analysis.diagnosis) {
    case 'weak-signal':
      return { action: 'move-closer-or-reposition-access-point', automatic: false };
    case 'possible-channel-congestion':
      return { action: 'review-router-channel-or-try-another-band', automatic: false };
    case 'packet-loss':
    case 'high-latency':
      return { action: 'repeat-measurement-and-compare-another-network', automatic: false };
    case 'connection-looks-stable':
      return { action: 'keep-current-connection-and-monitor', automatic: false };
    default:
      return { action: 'collect-more-measurements', automatic: false };
  }
}

module.exports = {
  analyzeWifiEnvironment,
  recommendWifiAction,
  bandForFrequency,
  channelForFrequency
};
