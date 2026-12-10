# Wi-Fi Signal Intelligence

## Scope

This feature is designed to work with whichever Wi-Fi network the phone is currently connected to. It does not store SSIDs or BSSIDs and does not send scan data to a server.

## Current implementation

- `core/wifi-signal-intelligence.js` classifies the current connection band and channel from frequency data.
- It grades RSSI signal strength and estimates overlap from visible access points on the same band.
- It keeps signal weakness, visible-channel congestion, packet loss, and high latency as separate diagnoses.
- Recommendations are advisory only. Every recommendation has `automatic: false`.
- The analyzer explicitly warns that visible access points are not a full radio-spectrum measurement.

## Android integration still required

1. Add an explicit user-started scan/monitoring flow and explain Android's location/nearby-device permission requirements before requesting them.
2. Read current connection frequency and RSSI from Android Wi-Fi APIs.
3. Read scan results only after the user grants the required runtime permission and Android allows the scan; respect OS scan throttling and location settings.
4. Measure latency and packet loss using a bounded, user-visible diagnostic target. Do not infer RF interference from ping alone.
5. Pass only frequency and RSSI values to the analyzer. Do not persist SSID, BSSID, or location-derived identifiers.
6. Display confidence and limitations; never claim that a nearby appliance has been identified from Wi-Fi scan results.
7. Keep router channel changes, band changes, and network switching as user-approved actions. Android generally cannot change a third-party router's channel.

## Interpretation

A high count of nearby networks on overlapping channels is only a congestion hint. Non-Wi-Fi emitters (including some household devices) may not appear in Wi-Fi scan results. To identify those sources reliably requires compatible spectrum-analysis hardware; a normal Android Wi-Fi scan cannot do that.

## Validation status

The pure JavaScript analysis and recommendation layer has automated unit tests. It is not yet connected to Android's Wi-Fi APIs, so it does not currently monitor or improve the live phone connection. No APK has been built and no device test has been performed.
