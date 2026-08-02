export type ToolType = 'brush' | 'eraser' | 'rect' | 'pan';

export type InpaintEngine = 'local';

export type ViewMode = 'sideBySide' | 'resultOnly' | 'originalOnly';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface InpaintHistoryItem {
  id: string;
  originalDataUrl: string;
  maskDataUrl: string;
  resultDataUrl: string;
  engineUsed: 'local';
  timestamp: number;
  brushSize: number;
}
