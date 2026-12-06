/** Снимок камеры для PresentationStage (как PanZoomSnapshot в code2graph). */
export interface PanZoomSnapshot {
  panX: number;
  panY: number;
  scale: number;
  imageWidth: number;
  imageHeight: number;
  isDragging: boolean;
  isPinching: boolean;
}
