import React, { useState } from 'react';
import { Header } from './components/Header';
import { ImageUploader } from './components/ImageUploader';
import { CanvasEditor } from './components/CanvasEditor';
import { ComparisonViewer } from './components/ComparisonViewer';
import { HistoryPanel } from './components/HistoryPanel';
import { InpaintHistoryItem } from './types';
import { performLocalInpainting } from './utils/inpainting';
import { History, Sparkles } from 'lucide-react';

export default function App() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [resultSrc, setResultSrc] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [history, setHistory] = useState<InpaintHistoryItem[]>([]);
  const [activeTab, setActiveTab] = useState<'editor' | 'compare'>('editor');
  const [showHistoryPanel, setShowHistoryPanel] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleImageSelected = (dataUrl: string) => {
    setImageSrc(dataUrl);
    setResultSrc(null);
    setActiveTab('editor');
  };

  const handleReset = () => {
    setImageSrc(null);
    setResultSrc(null);
    setActiveTab('editor');
  };

  // Perform Inpainting Request using Local Algorithm
  const handleProcessInpaint = async (maskDataUrl: string) => {
    if (!imageSrc) return;

    setIsProcessing(true);

    try {
      // Run Local Fast Canvas Inpainting
      const resultUrl = await runLocalInpaint(imageSrc, maskDataUrl);
      setResultSrc(resultUrl);

      // Add history item
      const newItem: InpaintHistoryItem = {
        id: `step-${Date.now()}`,
        originalDataUrl: imageSrc,
        maskDataUrl: maskDataUrl,
        resultDataUrl: resultUrl,
        engineUsed: 'local',
        timestamp: Date.now(),
        brushSize: 36,
      };
      setHistory((prev) => [newItem, ...prev]);
      setActiveTab('compare');
      showToast('已使用周边背景融合算法完成水印涂抹修复！');
    } catch (err: any) {
      console.error('Inpaint Error:', err);
      showToast('涂抹擦除失败，请重试');
    } finally {
      setIsProcessing(false);
    }
  };

  // Helper to run local canvas inpainter asynchronously
  const runLocalInpaint = (baseImgUrl: string, maskUrl: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      const mask = new Image();
      img.crossOrigin = 'anonymous';
      mask.crossOrigin = 'anonymous';

      let loadedCount = 0;
      const onLoaded = () => {
        loadedCount++;
        if (loadedCount < 2) return;

        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;

        const imgCanvas = document.createElement('canvas');
        imgCanvas.width = width;
        imgCanvas.height = height;
        const imgCtx = imgCanvas.getContext('2d')!;
        imgCtx.drawImage(img, 0, 0, width, height);

        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = width;
        maskCanvas.height = height;
        const maskCtx = maskCanvas.getContext('2d')!;
        maskCtx.drawImage(mask, 0, 0, width, height);

        // Run local Telea/Bilateral Radial algorithm
        const repairedImageData = performLocalInpainting(imgCtx, maskCtx, width, height, {
          radius: 5,
          iterations: 4
        });

        imgCtx.putImageData(repairedImageData, 0, 0);
        resolve(imgCanvas.toDataURL('image/png'));
      };

      img.onload = onLoaded;
      mask.onload = onLoaded;

      img.src = baseImgUrl;
      mask.src = maskUrl;
    });
  };

  // Continue editing on top of current repaired result
  const handleContinueEditing = (newBaseUrl: string) => {
    setImageSrc(newBaseUrl);
    setResultSrc(null);
    setActiveTab('editor');
    showToast('已将当前修复图片设为新原图，可继续涂抹其他水印！');
  };

  // Re-edit current mask
  const handleReEditMask = () => {
    setActiveTab('editor');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      {/* Top Header Navigation */}
      <Header
        onReset={handleReset}
        hasImage={!!imageSrc}
      />

      {/* Floating History Toggle Button */}
      {history.length > 0 && (
        <button
          onClick={() => setShowHistoryPanel(!showHistoryPanel)}
          className="fixed bottom-6 right-6 z-30 bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-indigo-300 p-3 rounded-full shadow-2xl backdrop-blur-md flex items-center justify-center transition-all hover:scale-105"
          title="查看历史修复记录"
        >
          <History className="w-5 h-5" />
          <span className="absolute -top-1 -right-1 w-5 h-5 bg-indigo-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-slate-950">
            {history.length}
          </span>
        </button>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-indigo-900/90 border border-indigo-500/50 text-white text-xs font-semibold px-4 py-2.5 rounded-full shadow-2xl backdrop-blur-md flex items-center gap-2 animate-bounce">
          <Sparkles className="w-4 h-4 text-amber-300" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Main Content Stage */}
      <main className="flex-1 flex flex-col">
        {!imageSrc ? (
          /* Step 1: Image Uploader State */
          <ImageUploader onImageSelected={handleImageSelected} />
        ) : activeTab === 'editor' ? (
          /* Step 2: Interactive Mask Canvas Editor */
          <CanvasEditor
            imageSrc={imageSrc}
            onProcessInpaint={handleProcessInpaint}
            isProcessing={isProcessing}
          />
        ) : (
          /* Step 3: Comparison & Preview State */
          resultSrc && (
            <ComparisonViewer
              originalUrl={imageSrc}
              resultUrl={resultSrc}
              onContinueEditing={handleContinueEditing}
              onReEditMask={handleReEditMask}
            />
          )
        )}
      </main>

      {/* History Drawer Panel */}
      <HistoryPanel
        history={history}
        onSelectHistoryItem={(item) => {
          setImageSrc(item.originalDataUrl);
          setResultSrc(item.resultDataUrl);
          setActiveTab('compare');
          setShowHistoryPanel(false);
        }}
        onClearHistory={() => setHistory([])}
        isOpen={showHistoryPanel}
        onClose={() => setShowHistoryPanel(false)}
      />
    </div>
  );
}
