# Hand tracking assets

Bundled for local inference. No camera frames or hand trajectories are sent to the source URLs below.

- SDK / WASM: `@mediapipe/tasks-vision@1.3.0`, installed from npm; the `wasm/` directory is copied from that exact package. Retain `LICENSE` (Apache-2.0) and `NOTICE` from the package when redistributing these runtime files.
- Model: Google's official Hand Landmarker, float16, revision 1.
- Download: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
- Model size: 7,819,105 bytes.
- Model SHA-256: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`.
- API and model documentation: https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web
- Upstream source and notices: https://github.com/google-ai-edge/mediapipe

The application enforces same-origin connections through a Content-Security-Policy in `index.html`. This also blocks the SDK's built-in external logging endpoint. Keep that policy when deploying. SDK logging policy errors may appear in the console; local model inference is independent of log delivery.

To refresh runtime assets, install the explicitly selected SDK version, copy its complete `wasm` directory and license notices, download the explicitly selected model revision, verify its hash, and rerun the real-model browser test. Do not mix WASM and JS from different versions.
