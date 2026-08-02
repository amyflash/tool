import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import {
  Paintbrush,
  Eraser,
  Square,
  Move,
  RotateCcw,
  RotateCw,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sparkles,
  Zap,
  Sliders,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { ToolType, ImageDimensions } from '../types';

interface CanvasEditorProps {
  imageSrc: string;
  onProcessInpaint: (maskDataUrl: string) => void;
  isProcessing: boolean;
}

const MASK_COLORS = [
  { label: '荧光红', value: 'rgba(239, 68, 68, ', solid: '#ef4444' },
  { label: '霓虹粉', value: 'rgba(236, 72, 153, ', solid: '#ec4899' },
  { label: '薄荷绿', value: 'rgba(16, 185, 129, ', solid: '#10b981' },
  { label: '青蓝', value: 'rgba(6, 182, 212, ', solid: '#06b6d4' }
];

export const CanvasEditor: React.FC<CanvasEditorProps> = ({
  imageSrc,
  onProcessInpaint,
  isProcessing
}) => {
  // Canvas Refs
  const containerRef = useRef<HTMLDivElement>(null);
  const imageCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const cursorCanvasRef = useRef<HTMLCanvasElement>(null);

  // Loaded Image state
  const [imageObj, setImageObj] = useState<HTMLImageElement | null>(null);
  const [imgDim, setImgDim] = useState<ImageDimensions>({ width: 0, height: 0 });
  const [containerSize, setContainerSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // Tool states
  const [activeTool, setActiveTool] = useState<ToolType>('brush');
  const [brushSize, setBrushSize] = useState<number>(36);
  const [selectedColorIdx, setSelectedColorIdx] = useState<number>(0);
  const [maskOpacity] = useState<number>(0.65);
  const [hasMask, setHasMask] = useState<boolean>(false);

  // Mobile collapsed controls toggle
  const [isMobileControlsOpen, setIsMobileControlsOpen] = useState<boolean>(false);

  // History stack for mask strokes (undo/redo)
  const [historyStack, setHistoryStack] = useState<ImageData[]>([]);
  const [historyStep, setHistoryStep] = useState<number>(-1);

  // Zoom and Pan
  const [scale, setScale] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [startPan, setStartPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Rect drag tool state
  const [rectStart, setRectStart] = useState<{ x: number; y: number } | null>(null);

  // Monitor Container Size with ResizeObserver
  useEffect(() => {
    if (!containerRef.current) return;
    const updateContainerSize = () => {
      if (containerRef.current) {
        setContainerSize({
          w: containerRef.current.clientWidth,
          h: containerRef.current.clientHeight
        });
      }
    };
    updateContainerSize();
    const observer = new ResizeObserver(updateContainerSize);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Load Image on mount or change
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setImageObj(img);
      setImgDim({ width: img.naturalWidth, height: img.naturalHeight });
      setScale(1);
      setPan({ x: 0, y: 0 });
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // Compute Base Display Dimensions that fit inside container perfectly without cropping
  const baseDisplaySize = useMemo(() => {
    if (!imgDim.width || !imgDim.height || !containerSize.w || !containerSize.h) {
      return { w: 0, h: 0 };
    }
    const padding = 20;
    const maxW = Math.max(100, containerSize.w - padding * 2);
    const maxH = Math.max(100, containerSize.h - padding * 2);

    const aspect = imgDim.width / imgDim.height;
    let w = maxW;
    let h = maxW / aspect;

    if (h > maxH) {
      h = maxH;
      w = maxH * aspect;
    }
    return { w: Math.round(w), h: Math.round(h) };
  }, [imgDim, containerSize]);

  // Render Base Image & Setup Mask Canvas Size
  useEffect(() => {
    if (!imageObj || !imgDim.width || !imgDim.height) return;

    const imgCanvas = imageCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    const cursorCanvas = cursorCanvasRef.current;

    if (!imgCanvas || !maskCanvas || !cursorCanvas) return;

    imgCanvas.width = imgDim.width;
    imgCanvas.height = imgDim.height;
    maskCanvas.width = imgDim.width;
    maskCanvas.height = imgDim.height;
    cursorCanvas.width = imgDim.width;
    cursorCanvas.height = imgDim.height;

    // Draw base image
    const ctx = imgCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, imgDim.width, imgDim.height);
      ctx.drawImage(imageObj, 0, 0);
    }

    // Save initial blank mask state
    const maskCtx = maskCanvas.getContext('2d');
    if (maskCtx) {
      maskCtx.clearRect(0, 0, imgDim.width, imgDim.height);
      const initialData = maskCtx.getImageData(0, 0, imgDim.width, imgDim.height);
      setHistoryStack([initialData]);
      setHistoryStep(0);
      setHasMask(false);
    }
  }, [imageObj, imgDim]);

  // Save current mask state into history
  const saveMaskHistory = useCallback(() => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;
    const ctx = maskCanvas.getContext('2d');
    if (!ctx) return;

    const currentImageData = ctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
    
    // Check if mask has non-zero pixels
    const data = currentImageData.data;
    let painted = false;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 10) {
        painted = true;
        break;
      }
    }
    setHasMask(painted);

    const newStack = historyStack.slice(0, historyStep + 1);
    newStack.push(currentImageData);
    setHistoryStack(newStack);
    setHistoryStep(newStack.length - 1);
  }, [historyStack, historyStep]);

  // Undo / Redo mask actions
  const handleUndo = () => {
    if (historyStep > 0) {
      const targetStep = historyStep - 1;
      const maskCanvas = maskCanvasRef.current;
      if (!maskCanvas) return;
      const ctx = maskCanvas.getContext('2d');
      if (!ctx) return;

      ctx.putImageData(historyStack[targetStep], 0, 0);
      setHistoryStep(targetStep);

      const data = historyStack[targetStep].data;
      let painted = false;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 10) {
          painted = true;
          break;
        }
      }
      setHasMask(painted);
    }
  };

  const handleRedo = () => {
    if (historyStep < historyStack.length - 1) {
      const targetStep = historyStep + 1;
      const maskCanvas = maskCanvasRef.current;
      if (!maskCanvas) return;
      const ctx = maskCanvas.getContext('2d');
      if (!ctx) return;

      ctx.putImageData(historyStack[targetStep], 0, 0);
      setHistoryStep(targetStep);
      setHasMask(true);
    }
  };

  const handleClearMask = () => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;
    const ctx = maskCanvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    saveMaskHistory();
    setHasMask(false);
  };

  // Convert client cursor mouse/touch coordinates to image-relative canvas coordinates
  const getCanvasCoords = (pos: { clientX: number; clientY: number }) => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return { x: 0, y: 0 };

    const rect = maskCanvas.getBoundingClientRect();
    const clientX = pos.clientX - rect.left;
    const clientY = pos.clientY - rect.top;

    const x = (clientX / rect.width) * maskCanvas.width;
    const y = (clientY / rect.height) * maskCanvas.height;

    return { x, y };
  };

  // Draw Stroke Handler
  const drawStroke = (x: number, y: number, isStart = false) => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;
    const ctx = maskCanvas.getContext('2d');
    if (!ctx) return;

    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (activeTool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      const colorPrefix = MASK_COLORS[selectedColorIdx].value;
      ctx.strokeStyle = `${colorPrefix}${maskOpacity})`;
    }

    if (isStart) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  // Draw custom dynamic circle cursor
  const drawCursorRing = (x: number, y: number) => {
    const cursorCanvas = cursorCanvasRef.current;
    if (!cursorCanvas) return;
    const ctx = cursorCanvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, cursorCanvas.width, cursorCanvas.height);

    if (activeTool === 'pan' || activeTool === 'rect') return;

    ctx.beginPath();
    ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
    ctx.strokeStyle = activeTool === 'eraser' ? '#ffffff' : MASK_COLORS[selectedColorIdx].solid;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, brushSize / 2 + 1, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  // Mouse event handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === 'pan' || e.button === 1) {
      setIsPanning(true);
      setStartPan({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      return;
    }

    const { x, y } = getCanvasCoords({ clientX: e.clientX, clientY: e.clientY });
    setIsDrawing(true);

    if (activeTool === 'rect') {
      setRectStart({ x, y });
    } else {
      drawStroke(x, y, true);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords({ clientX: e.clientX, clientY: e.clientY });

    drawCursorRing(x, y);

    if (isPanning) {
      setPan({
        x: e.clientX - startPan.x,
        y: e.clientY - startPan.y,
      });
      return;
    }

    if (!isDrawing) return;

    if (activeTool === 'rect' && rectStart) {
      const cursorCanvas = cursorCanvasRef.current;
      if (cursorCanvas) {
        const ctx = cursorCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, cursorCanvas.width, cursorCanvas.height);
          ctx.fillStyle = `${MASK_COLORS[selectedColorIdx].value}${maskOpacity})`;
          const width = x - rectStart.x;
          const height = y - rectStart.y;
          ctx.fillRect(rectStart.x, rectStart.y, width, height);
        }
      }
    } else {
      drawStroke(x, y);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isPanning) {
      setIsPanning(false);
      return;
    }

    if (isDrawing) {
      if (activeTool === 'rect' && rectStart) {
        const { x, y } = getCanvasCoords({ clientX: e.clientX, clientY: e.clientY });
        const maskCanvas = maskCanvasRef.current;
        if (maskCanvas) {
          const ctx = maskCanvas.getContext('2d');
          if (ctx) {
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = `${MASK_COLORS[selectedColorIdx].value}${maskOpacity})`;
            const width = x - rectStart.x;
            const height = y - rectStart.y;
            ctx.fillRect(rectStart.x, rectStart.y, width, height);
          }
        }
        setRectStart(null);
      }

      setIsDrawing(false);
      saveMaskHistory();
    }
  };

  const handleMouseLeave = () => {
    setIsDrawing(false);
    setIsPanning(false);
    const cursorCanvas = cursorCanvasRef.current;
    if (cursorCanvas) {
      const ctx = cursorCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, cursorCanvas.width, cursorCanvas.height);
    }
  };

  // Touch event handlers for mobile screen painting
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      if (activeTool === 'pan') {
        setIsPanning(true);
        setStartPan({ x: e.touches[0].clientX - pan.x, y: e.touches[0].clientY - pan.y });
        return;
      }
      const touch = e.touches[0];
      const { x, y } = getCanvasCoords({ clientX: touch.clientX, clientY: touch.clientY });
      setIsDrawing(true);

      if (activeTool === 'rect') {
        setRectStart({ x, y });
      } else {
        drawStroke(x, y, true);
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (isPanning) {
        setPan({
          x: touch.clientX - startPan.x,
          y: touch.clientY - startPan.y,
        });
        return;
      }

      if (isDrawing) {
        const { x, y } = getCanvasCoords({ clientX: touch.clientX, clientY: touch.clientY });
        drawCursorRing(x, y);

        if (activeTool === 'rect' && rectStart) {
          const cursorCanvas = cursorCanvasRef.current;
          if (cursorCanvas) {
            const ctx = cursorCanvas.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, cursorCanvas.width, cursorCanvas.height);
              ctx.fillStyle = `${MASK_COLORS[selectedColorIdx].value}${maskOpacity})`;
              const width = x - rectStart.x;
              const height = y - rectStart.y;
              ctx.fillRect(rectStart.x, rectStart.y, width, height);
            }
          }
        } else {
          drawStroke(x, y);
        }
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (isPanning) {
      setIsPanning(false);
      return;
    }
    if (isDrawing) {
      if (activeTool === 'rect' && rectStart && e.changedTouches.length > 0) {
        const touch = e.changedTouches[0];
        const { x, y } = getCanvasCoords({ clientX: touch.clientX, clientY: touch.clientY });
        const maskCanvas = maskCanvasRef.current;
        if (maskCanvas) {
          const ctx = maskCanvas.getContext('2d');
          if (ctx) {
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = `${MASK_COLORS[selectedColorIdx].value}${maskOpacity})`;
            const width = x - rectStart.x;
            const height = y - rectStart.y;
            ctx.fillRect(rectStart.x, rectStart.y, width, height);
          }
        }
        setRectStart(null);
      }
      setIsDrawing(false);
      saveMaskHistory();
    }
  };

  // Trigger inpainting execution
  const handleTriggerInpaint = () => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;

    const maskDataUrl = maskCanvas.toDataURL('image/png');
    onProcessInpaint(maskDataUrl);
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-57px)] bg-slate-950 text-white overflow-hidden">
      {/* Mobile Top/Bottom Toggle Bar Header */}
      <div className="lg:hidden bg-slate-900 border-b border-slate-800 p-2.5 flex items-center justify-between z-20">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setActiveTool('brush')}
            className={`p-2 rounded-lg text-xs flex items-center gap-1 ${
              activeTool === 'brush' ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Paintbrush className="w-4 h-4" />
            <span>涂抹</span>
          </button>

          <button
            onClick={() => setActiveTool('eraser')}
            className={`p-2 rounded-lg text-xs flex items-center gap-1 ${
              activeTool === 'eraser' ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Eraser className="w-4 h-4" />
            <span>擦除</span>
          </button>

          <button
            onClick={() => setActiveTool('rect')}
            className={`p-2 rounded-lg text-xs flex items-center gap-1 ${
              activeTool === 'rect' ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Square className="w-4 h-4" />
            <span>框选</span>
          </button>

          <button
            onClick={() => setActiveTool('pan')}
            className={`p-2 rounded-lg text-xs flex items-center gap-1 ${
              activeTool === 'pan' ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Move className="w-4 h-4" />
            <span>平移</span>
          </button>
        </div>

        <button
          onClick={() => setIsMobileControlsOpen(!isMobileControlsOpen)}
          className="p-2 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1"
        >
          <Sliders className="w-4 h-4 text-indigo-400" />
          <span>{isMobileControlsOpen ? '收起设置' : '更多参数'}</span>
          {isMobileControlsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Main Controls Panel (Sidebar on desktop, Collapsible top/drawer on mobile) */}
      <div
        className={`w-full lg:w-80 bg-slate-900 border-r border-slate-800 p-4 flex flex-col justify-between gap-4 overflow-y-auto z-10 shadow-xl transition-all ${
          isMobileControlsOpen ? 'block' : 'hidden lg:flex'
        }`}
      >
        <div className="flex flex-col gap-4">
          {/* Tool Modes (Desktop) */}
          <div className="hidden lg:block">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              画笔工具
            </label>
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => setActiveTool('brush')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-all ${
                  activeTool === 'brush'
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                    : 'bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Paintbrush className="w-5 h-5 mb-1 text-indigo-300" />
                <span>涂抹抹除</span>
              </button>

              <button
                onClick={() => setActiveTool('eraser')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-all ${
                  activeTool === 'eraser'
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                    : 'bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Eraser className="w-5 h-5 mb-1 text-indigo-300" />
                <span>橡皮擦</span>
              </button>

              <button
                onClick={() => setActiveTool('rect')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-all ${
                  activeTool === 'rect'
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                    : 'bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Square className="w-5 h-5 mb-1 text-indigo-300" />
                <span>矩形框选</span>
              </button>

              <button
                onClick={() => setActiveTool('pan')}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-all ${
                  activeTool === 'pan'
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                    : 'bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Move className="w-5 h-5 mb-1 text-indigo-300" />
                <span>拖拽平移</span>
              </button>
            </div>
          </div>

          {/* Section: Brush Size Slider & Presets */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                画笔大小
              </label>
              <span className="text-xs font-mono font-bold text-indigo-400 bg-indigo-950 px-2 py-0.5 rounded border border-indigo-800/50">
                {brushSize}px
              </span>
            </div>
            <input
              type="range"
              min="8"
              max="140"
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
            {/* Quick Size Presets */}
            <div className="flex items-center justify-between gap-1.5 mt-2">
              {[
                { label: '精细', size: 12 },
                { label: '标准', size: 28 },
                { label: '大号', size: 55 },
                { label: '特大', size: 95 }
              ].map((preset) => (
                <button
                  key={preset.size}
                  onClick={() => setBrushSize(preset.size)}
                  className={`flex-1 py-1 text-[11px] rounded border transition-colors ${
                    brushSize === preset.size
                      ? 'bg-indigo-950 border-indigo-500 text-indigo-300 font-bold'
                      : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section: Mask Color & Opacity */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              涂抹标记颜色
            </label>
            <div className="flex items-center gap-2">
              {MASK_COLORS.map((col, idx) => (
                <button
                  key={col.label}
                  onClick={() => setSelectedColorIdx(idx)}
                  className={`flex-1 h-7 rounded-lg border-2 flex items-center justify-center transition-all ${
                    selectedColorIdx === idx
                      ? 'border-white scale-105 shadow-md'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: col.solid }}
                  title={col.label}
                />
              ))}
            </div>
          </div>

          {/* Section: Undo / Redo / Clear Mask */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              画板操作
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={handleUndo}
                disabled={historyStep <= 0}
                className="flex items-center justify-center gap-1 py-2 px-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-medium text-slate-200 transition-all"
                title="撤销上一步"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>撤销</span>
              </button>

              <button
                onClick={handleRedo}
                disabled={historyStep >= historyStack.length - 1}
                className="flex items-center justify-center gap-1 py-2 px-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-medium text-slate-200 transition-all"
                title="重做"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>重做</span>
              </button>

              <button
                onClick={handleClearMask}
                disabled={!hasMask}
                className="flex items-center justify-center gap-1 py-2 px-2 bg-red-950/60 hover:bg-red-900/80 border border-red-800/60 disabled:opacity-40 rounded-xl text-xs font-medium text-red-300 transition-all"
                title="清空全部涂抹区域"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清空</span>
              </button>
            </div>
          </div>

          {/* Image Dim Info & Zoom controls */}
          <div className="bg-slate-950/80 border border-slate-800/80 rounded-xl p-2.5 flex flex-col gap-2 text-xs text-slate-400">
            <div className="flex justify-between items-center">
              <span>原图分辨率:</span>
              <span className="font-mono text-slate-200">{imgDim.width} × {imgDim.height} px</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/60">
              <span className="text-slate-400">视角缩放:</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setScale((prev) => Math.max(0.3, prev - 0.15))}
                  className="p-1 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700"
                  title="缩小"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-slate-200 w-10 text-center text-[11px]">
                  {Math.round(scale * 100)}%
                </span>
                <button
                  onClick={() => setScale((prev) => Math.min(3, prev + 0.15))}
                  className="p-1 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700"
                  title="放大"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => { setScale(1); setPan({ x: 0, y: 0 }); }}
                  className="p-1 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 ml-1"
                  title="还原全景"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Section: Execution Action Button */}
        <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
          <button
            onClick={() => handleTriggerInpaint()}
            disabled={isProcessing || !hasMask}
            className={`w-full py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-xl ${
              !hasMask
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                : isProcessing
                ? 'bg-indigo-700 text-white cursor-wait animate-pulse'
                : 'bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 text-white hover:opacity-95 shadow-indigo-600/30'
            }`}
          >
            {isProcessing ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin text-amber-300" />
                <span>正在无痕去除与合成...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>{hasMask ? '去除水印并自动修复' : '请先涂抹要去除的水印区域'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Center Stage Canvas Viewer */}
      <div
        ref={containerRef}
        className="flex-1 relative overflow-hidden bg-slate-950 flex items-center justify-center select-none p-2 sm:p-4 touch-none"
        style={{ cursor: activeTool === 'pan' ? 'grab' : 'crosshair' }}
      >
        {/* Background Grid Pattern */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(#6366f1 1px, transparent 1px)`,
            backgroundSize: '24px 24px',
          }}
        />

        {/* Dynamic Display Canvas Wrapper: Fits 100% inside container without any cropping */}
        {baseDisplaySize.w > 0 && baseDisplaySize.h > 0 && (
          <div
            className="relative shadow-2xl rounded-lg overflow-hidden border border-slate-800/80 transition-transform duration-75 ease-out"
            style={{
              width: `${baseDisplaySize.w}px`,
              height: `${baseDisplaySize.h}px`,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
              transformOrigin: 'center center',
            }}
          >
            {/* Base Image Canvas */}
            <canvas
              ref={imageCanvasRef}
              className="absolute inset-0 w-full h-full block pointer-events-none"
            />

            {/* Mask Painting Layer */}
            <canvas
              ref={maskCanvasRef}
              className="absolute inset-0 w-full h-full block touch-none"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseLeave}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            />

            {/* Cursor Overlay & Rect Preview Layer */}
            <canvas
              ref={cursorCanvasRef}
              className="absolute inset-0 w-full h-full block pointer-events-none"
            />
          </div>
        )}

        {/* Floating Action CTA on Mobile when mask is active */}
        {hasMask && (
          <div className="lg:hidden absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[90%] max-w-xs">
            <button
              onClick={() => handleTriggerInpaint()}
              disabled={isProcessing}
              className="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 text-white font-bold rounded-full shadow-2xl text-xs flex items-center justify-center gap-2 border border-indigo-400/30"
            >
              {isProcessing ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin text-amber-300" />
                  <span>处理中...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>去除水印并自动修复</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Floating Canvas Tip */}
        {!hasMask && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-900/90 border border-slate-800 text-slate-300 text-[11px] sm:text-xs px-3.5 py-2 rounded-full shadow-2xl backdrop-blur-md flex items-center gap-1.5 pointer-events-none animate-bounce z-10 text-center">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>用手指或鼠标涂抹包裹要去除的水印文字</span>
          </div>
        )}
      </div>
    </div>
  );
};
