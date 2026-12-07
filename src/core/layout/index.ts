/**
 * Публичный фасад раскладки (R4 / BL-173).
 * SFC и UI-слой импортируют отсюда, не из внутренних файлов каталога.
 */
export {
  computeLayout,
  withPinned,
  withPinnedMany,
  linkGeometryDelta,
  withUnpinned,
  textWidth,
  measureCard,
  linkColor,
  linkDashed,
  buildLinkPath,
  computeLink,
  computeInfluence,
  computeTeamFrames,
  teamSubtreeIds,
  separateTeamBlocks,
  reportEdges,
  frameLabelBaseline,
  FRAME_PAD,
  FRAME_HEADER,
  FRAME_LABEL_BASELINE,
  CARD_MIN_W,
  CARD_MAX_W,
  CARD_PAD_X,
  CARD_PAD_Y,
  NAME_FONT,
  TITLE_FONT,
  AVATAR,
  ROW_GAP,
  LINK_GAP,
  type LayoutResult,
  type PlacedCard,
  type Point,
  type LinkPath,
  type InfluencePath,
  type TeamFrame,
  type LevelMarker,
  type RenderedEdge,
} from "./layout";

export {
  CARD_VIEWS,
  CARD_VIEW_LABELS,
  AVATAR_SIZE,
  AVATAR_MIN_SIZE,
  FULL_NAME_FONT,
  FULL_TITLE_FONT,
  FULL_CHIP_FONT,
  FULL_LINE,
  FULL_PAD_X,
  FULL_PAD_Y,
  FULL_GAP,
  CHIP_H,
  COUNTER_H,
  COUNTER_LINE,
  COUNTER_PAD,
  FULL_MIN_W,
  EMPTY_CHIP,
  CHIP_STROKE,
  COUNTER_FILL,
  personChips,
  chipMinWidths,
  chipBoxes,
  counterpartOn,
  avatarVisible,
  avatarSize,
  initials,
  contrastInk,
  splitTitleLines,
  counterpartNames,
  counterpartLines,
  fullBaseHeight,
  type CardView,
  type CardMeasure,
  type CardChip,
  type ChipBox,
} from "./card";

export {
  levelState,
  subtreeIds,
  teamDepths,
  type LevelState,
  type CollapsedTeam,
} from "./levels";

export {
  snapCard,
  SNAP_THRESHOLD,
  SNAP_GRID,
  type Guide,
  type SnapResult,
} from "./snap";

export {
  previewLink,
  previewBridge,
  dragRoutePoints,
  type PreviewBox,
} from "./preview";
export { smoothStepPoints } from "./smoothstep";
export {
  ensureLibavoid,
  libavoidReady,
  routeOrthogonalBatch,
} from "./libavoid-route";
export {
  ARROW_HEIGHT,
  MIN_EDGE_STUB,
  ECHELON_GAP,
  buildEchelonAxes,
  routeEchelon,
  routeEchelonBatch,
  OccupiedSegments,
  edgeStubLength,
  stubAlongNormal,
  snapToEchelons,
} from "./echelons";

export {
  assignPorts,
  portAt,
  preferredSidePair,
  resolveSidePair,
  facesAway,
  oppositeSide,
  evenEdgeSlots,
  edgeUsableRange,
  PORT_GAP,
  type Side,
  type PortEnds,
  type PortCard,
  type PortLink,
} from "./ports";

export {
  startEdgeDrag,
  stepEdgeDrag,
  inVisibilitySector,
  nearestSide,
  pickSideForDrag,
  allowedSidesForStraight,
  type EdgeDragModel,
  type EdgeDragPhase,
  type EdgeDragCards,
} from "./edge-drag";

export {
  projectOnPolyline,
  polylinePath,
  polylineMidpoint,
  removeWaypoint,
  orthogonalRoute,
  type Pt,
} from "./route";

export {
  autoRelayout,
  pinnedCount,
  separateAroundPinned,
  type RelayoutOptions,
} from "./relayout";
