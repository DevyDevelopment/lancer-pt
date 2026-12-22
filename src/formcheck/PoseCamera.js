// Camera + on-device pose detection (MoveNet Thunder, TensorFlow Lite).
//
// Renders a full-screen VisionCamera preview, runs MoveNet on every frame it can keep up
// with (usually 15-30 fps on a recent iPhone), and calls onPose(pose) on the JS thread with
// keypoints in frame-pixel coordinates. Draws the tracked skeleton on top when showSkeleton.
//
// Everything runs on the phone. No video leaves the device.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Camera, useCameraDevice, useCameraPermission, useFrameOutput,
} from 'react-native-vision-camera';
import { useResizer } from 'react-native-vision-camera-resizer';
import { useTensorflowModel } from 'react-native-fast-tflite';
import { scheduleOnRN } from 'react-native-worklets';
import PoseOverlay from './PoseOverlay';

const MODEL = require('../../assets/models/movenet-thunder.tflite');

// MoveNet Thunder: input [1, 256, 256, 3] uint8 RGB, output [1, 1, 17, 3] float32 (y, x, score).
const DEFAULT_SIZE = 256;

export default function PoseCamera({
  facing = 'back',
  isActive = true,
  showSkeleton = true,
  skeletonColor,
  onPose,
  onStatus,
  style,
}) {
  const { hasPermission, requestPermission, canRequestPermission } = useCameraPermission();
  const device = useCameraDevice(facing);
  const tflite = useTensorflowModel(MODEL, []);
  const model = tflite.state === 'loaded' ? tflite.model : undefined;

  const input = model?.inputs?.[0];
  const size = input?.shape?.[1] || DEFAULT_SIZE;
  const dataType = input?.dataType === 'float32' ? 'float32' : 'uint8';
  const resizerState = useResizer({
    width: size, height: size, channelOrder: 'rgb', dataType,
    scaleMode: 'contain', pixelLayout: 'interleaved',
  });
  const resizer = resizerState.resizer;

  const [pose, setPose] = useState(null);
  const [layout, setLayout] = useState(null);
  const onPoseRef = useRef(onPose);
  onPoseRef.current = onPose;
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;

  useEffect(() => {
    if (!hasPermission && canRequestPermission) requestPermission();
  }, [hasPermission, canRequestPermission, requestPermission]);

  // Report readiness / failures so screens can fall back to manual mode.
  const status = useMemo(() => {
    if (tflite.state === 'error') return { state: 'error', message: `Pose model failed to load: ${tflite.error?.message || 'unknown error'}` };
    if (resizerState.state === 'error') return { state: 'error', message: `Frame resizer failed: ${resizerState.error?.message || 'unknown error'}` };
    if (!hasPermission) return { state: canRequestPermission ? 'loading' : 'no_permission', message: 'Camera permission needed' };
    if (!device) return { state: 'loading', message: 'Starting camera' };
    if (!model || !resizer) return { state: 'loading', message: 'Loading AI model' };
    return { state: 'ready', message: 'AI form check ready' };
  }, [tflite.state, tflite.error, resizerState.state, resizerState.error, hasPermission, canRequestPermission, device, model, resizer]);

  useEffect(() => { onStatusRef.current?.(status); }, [status]);

  const receivePose = useCallback((p) => {
    setPose(p);
    onPoseRef.current?.(p);
  }, []);

  const reportFrameError = useCallback((message) => {
    onStatusRef.current?.({ state: 'error', message });
  }, []);

  const onFrame = useCallback((frame) => {
    'worklet';
    if (model == null || resizer == null) {
      frame.dispose();
      return;
    }
    let out = null;
    const W = frame.width;
    const H = frame.height;
    const mirrored = frame.isMirrored;
    const t = frame.timestamp;
    try {
      const resized = resizer.resize(frame);
      const buffer = resized.getPixelBuffer();
      const outputs = model.runSync([buffer]);
      resized.dispose();
      out = new Float32Array(outputs[0]);
    } catch (e) {
      frame.dispose();
      scheduleOnRN(reportFrameError, `Pose detection failed: ${e?.message || e}`);
      return;
    }
    frame.dispose();

    // Undo the letterboxing ('contain') so keypoints are in frame pixels.
    const scale = Math.min(size / W, size / H);
    const cw = W * scale;
    const ch = H * scale;
    const padX = (size - cw) / 2;
    const padY = (size - ch) / 2;
    const keypoints = [];
    for (let i = 0; i < 17; i++) {
      const y = out[i * 3];
      const x = out[i * 3 + 1];
      const s = out[i * 3 + 2];
      let fx = ((x * size - padX) / cw) * W;
      const fy = ((y * size - padY) / ch) * H;
      if (mirrored) fx = W - fx;
      keypoints.push({ x: fx, y: fy, score: s });
    }
    scheduleOnRN(receivePose, { keypoints, width: W, height: H, t, mirrored });
  }, [model, resizer, size, receivePose, reportFrameError]);

  const frameOutput = useFrameOutput({
    pixelFormat: 'yuv',
    targetResolution: { width: 1280, height: 720 },
    enablePreviewSizedOutputBuffers: true,
    enablePhysicalBufferRotation: true,
    dropFramesWhileBusy: true,
    onFrame,
  });

  const outputs = useMemo(() => [frameOutput], [frameOutput]);

  return (
    <View
      style={[StyleSheet.absoluteFill, style]}
      onLayout={e => setLayout(e.nativeEvent.layout)}
    >
      {device != null && hasPermission && (
        <Camera
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={isActive}
          outputs={outputs}
          resizeMode="cover"
        />
      )}
      {showSkeleton && pose && layout && (
        <PoseOverlay pose={pose} viewWidth={layout.width} viewHeight={layout.height} color={skeletonColor} />
      )}
    </View>
  );
}
