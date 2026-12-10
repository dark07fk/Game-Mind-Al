# BetterGI-derived minimap orientation algorithm

This directory records third-party provenance for the experimental minimap camera-rotation estimator in:

- `android/app/src/main/java/ai/gamemind/genshin/vision/GenshinCameraOrientation.kt`

The estimator is an independently written Kotlin adaptation of the radial-polar edge-pairing approach documented and implemented by the BetterGI project. It is not copied from the BetterGI Pocket repository. The upstream algorithm reference is:

- Project: BetterGI
- Source: `BetterGenshinImpact/GameTask/Common/Map/Camera/CameraOrientationFromGia.cs`
- Repository: https://github.com/babalae/better-genshin-impact
- License: GNU General Public License, version 3 (GNU GPL version 3)
- License text: see `LICENSE` in this directory.

The implementation in Game-Mind-Al is distributed under GNU GPL version 3 as a derivative adaptation of the referenced algorithm. Changes and adaptations are maintained in this repository.

Important limitation: this estimates the minimap camera view-sector rotation only. It does not verify player identity, world position, or the character's facing direction, and must not be used as proof that autonomous movement is safe.
