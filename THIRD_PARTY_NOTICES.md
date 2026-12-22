# Third-party notices

## MoveNet SinglePose Thunder (Google)

`public/models/movenet-thunder/` (web) and `assets/models/movenet-thunder.tflite`
(phone, downloaded by `npm install` through `scripts/fetch-pose-model.js`) are
Google's MoveNet pose model, from https://tfhub.dev/google/movenet/singlepose/thunder/4.
They are licensed under the Apache License, Version 2.0:
https://www.apache.org/licenses/LICENSE-2.0. They are not modified.

## Cadence audio

The push-up cadence recording used in the battalion's own build is not included
because it is a third-party recording. `assets/audio/cadence.mp3` in this
repository is a silent placeholder so the app builds. To use real audio, replace it
with a recording you have the rights to use. The beat timing the form checker
expects is in `src/formcheck/cadenceSchedule.js`.
