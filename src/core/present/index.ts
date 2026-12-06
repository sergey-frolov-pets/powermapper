export type {
  CameraFrame,
  FrameEffect,
  NormPoint,
  PresentationDocument,
  PresentationOverlay,
  PresentationPathKind,
  PresentationTrack,
  PresentationTransition,
  Viewpoint,
} from "@/core/present/types";

export {
  FRAME_EFFECT_KINDS,
  PRESENTATION_OVERLAY_KINDS,
  PRESENTATION_PATH_KINDS,
} from "@/core/present/types";

export {
  PRESENTATION_DEFAULT_DWELL_MS,
  PRESENTATION_DEFAULT_TRANSITION_MS,
  PRESENTATION_SCHEMA_VERSION,
} from "@/core/present/constants";

export {
  activeTrack,
  addEffect,
  addOverlay,
  addTrack,
  captureViewpoint,
  createPresentation,
  createPresentationId,
  createTrack,
  deleteTrack,
  duplicateEffect,
  duplicateTrack,
  duplicateViewpoint,
  durationMsToSeconds,
  durationSecondsToMs,
  insertPolylinePoint,
  moveEffect,
  moveViewpoint,
  placeTransitionControl,
  removeEffect,
  removeOverlay,
  removeViewpoint,
  renameTrack,
  sanitizePresentationDocument,
  selectTrack,
  setShowOverlays,
  setTransitionPath,
  setTransitionPoints,
  updateEffect,
  updateOverlay,
  updateTransitionDuration,
  updateViewpointDwell,
  updateViewpointFrame,
} from "@/core/present/model";

export { frameToPan, panToFrame } from "@/core/present/camera";
export {
  cameraForOverview,
  cameraForRect,
  frameToWorldPan,
  worldPanToFrame,
  worldToNorm,
  normToWorld,
} from "@/core/present/layout-camera";
export type { LayoutBounds, WorldRect } from "@/core/present/layout-camera";

export { buildPresentation } from "@/core/present/build";
export type { BuildPresentationOptions } from "@/core/present/build";

export { easeInOut, lerpScale, sampleTransitionPoint } from "@/core/present/path";

export { visibleOverlays, noteTextOf } from "@/core/present/visible-overlays";
export type { PresentPhase } from "@/core/present/visible-overlays";

export {
  samplePresentationGifFrames,
  presentationGifFileName,
  presentationGifCycleMs,
} from "@/core/present/gif-timeline";
export { renderPresentationGif } from "@/core/present/gif-export";
export type { PresentationGifSource, PresentationGifTheme } from "@/core/present/gif-export";
export {
  renderPresentationHtml,
  presentationHtmlFileName,
  PRESENTATION_HTML_MIME,
} from "@/core/present/html-export";
export type {
  PresentationHtmlSource,
  PresentationHtmlLabels,
} from "@/core/present/html-export";
