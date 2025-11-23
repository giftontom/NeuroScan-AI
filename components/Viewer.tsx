import React, { useState, useEffect, useRef } from 'react';
import { ZoomIn, ZoomOut, Eye, EyeOff, ChevronUp, ChevronDown, RotateCcw } from 'lucide-react';
import { ReportData, AppState } from '../types';

interface ViewerProps {
  imageUrls: string[];
  currentReport: ReportData | null;
  analyzedIndices: number[];
  appState: AppState;
  onSliceChange: (index: number) => void;
  currentIndex: number;
  highlightedBox: number | null;
  onHoverBox: (index: number | null) => void;
}

const Viewer: React.FC<ViewerProps> = ({ 
  imageUrls, 
  currentReport,
  analyzedIndices,
  appState,
  onSliceChange,
  currentIndex,
  highlightedBox,
  onHoverBox
}) => {
  const [zoom, setZoom] = useState(1);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [showOverlays, setShowOverlays] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  // Reset zoom on new file load
  useEffect(() => {
    setZoom(1);
  }, [imageUrls.length]);

  // Keyboard Navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (imageUrls.length <= 1) return;
        
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            onSliceChange(Math.min(imageUrls.length - 1, currentIndex + 1));
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            onSliceChange(Math.max(0, currentIndex - 1));
        }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, imageUrls.length, onSliceChange]);

  const handleZoom = (delta: number) => {
    setZoom(prev => Math.min(Math.max(0.5, prev + delta), 5));
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey) {
      e.preventDefault();
      handleZoom(e.deltaY > 0 ? -0.1 : 0.1);
      return;
    }
    
    if (imageUrls.length > 1) {
      const direction = e.deltaY > 0 ? 1 : -1;
      const newIndex = Math.min(Math.max(0, currentIndex + direction), imageUrls.length - 1);
      onSliceChange(newIndex);
    }
  };

  const resetView = () => {
      setZoom(1);
      setBrightness(100);
      setContrast(100);
  };

  if (!imageUrls || imageUrls.length === 0) return <div className="flex-1 bg-[#000000]" />;

  const boxes = currentReport?.boundingBoxes;
  const shouldShowBoxes = showOverlays && boxes && currentReport.analyzedSliceIndex === currentIndex;
  
  // Slider Logic:
  // We want the Top of the slider to be Index 0.
  // Standard vertical sliders usually put Min (0) at the Bottom.
  // So we invert the value: Input Value = (Total - 1) - Current Index.
  // When Input Value is Max (Top), Current Index is 0.
  // When Input Value is Min (Bottom), Current Index is Max.
  const totalSlices = imageUrls.length;
  const maxIndex = totalSlices - 1;
  const inputValue = maxIndex - currentIndex;

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = parseInt(e.target.value);
      onSliceChange(maxIndex - val);
  };

  return (
    <div 
      className="flex-1 flex flex-col bg-[#000000] relative overflow-hidden group select-none focus:outline-none"
      onWheel={handleWheel}
      tabIndex={0}
    >
      {/* Top Toolbar */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-zinc-900/90 backdrop-blur-md border border-zinc-800 rounded-lg p-1 z-30 shadow-xl transition-opacity duration-300">
        <ToolButton onClick={() => handleZoom(-0.2)} icon={<ZoomOut size={16} />} tooltip="Zoom Out" />
        <span className="text-[10px] font-mono w-10 text-center text-zinc-400">{Math.round(zoom * 100)}%</span>
        <ToolButton onClick={() => handleZoom(0.2)} icon={<ZoomIn size={16} />} tooltip="Zoom In" />
        <div className="w-px h-4 bg-zinc-700 mx-1" />
        <ToolButton 
            onClick={() => setShowOverlays(!showOverlays)} 
            active={showOverlays}
            icon={showOverlays ? <Eye size={16} /> : <EyeOff size={16} />} 
            tooltip="Toggle Annotations"
        />
        <div className="w-px h-4 bg-zinc-700 mx-1" />
        <ToolButton onClick={resetView} icon={<RotateCcw size={16} />} tooltip="Reset View" />
      </div>

      {/* Image Area */}
      <div 
        ref={containerRef}
        className="flex-1 flex items-center justify-center overflow-hidden relative w-full h-full cursor-crosshair"
      >
        <div 
          className="relative transition-transform duration-75 ease-out"
          style={{ 
            transform: `scale(${zoom})`,
            filter: `brightness(${brightness}%) contrast(${contrast}%)`
          }}
        >
          <img 
            src={imageUrls[currentIndex]} 
            alt={`Slice ${currentIndex}`} 
            className="max-h-[90vh] max-w-full object-contain"
            draggable={false}
          />

          {appState === AppState.ANALYZING && (
             <div className="scan-line"></div>
          )}

          {/* Annotations */}
          {shouldShowBoxes && boxes.map((box, idx) => (
            <div
              key={idx}
              onMouseEnter={() => onHoverBox(idx)}
              onMouseLeave={() => onHoverBox(null)}
              className={`
                absolute border-2 shadow-[0_0_15px_rgba(239,68,68,0.3)] transition-all duration-200
                ${highlightedBox === idx ? 'border-white bg-red-500/20 z-20' : 'border-red-500/80 bg-transparent'}
              `}
              style={{
                top: `${box.ymin / 10}%`,
                left: `${box.xmin / 10}%`,
                height: `${(box.ymax - box.ymin) / 10}%`,
                width: `${(box.xmax - box.xmin) / 10}%`,
              }}
            >
               <div className={`
                    absolute -top-7 left-0 px-2 py-1 text-[10px] font-bold rounded backdrop-blur-sm whitespace-nowrap pointer-events-none
                    ${highlightedBox === idx ? 'bg-white text-red-600' : 'bg-red-600/90 text-white'}
               `}>
                 {box.label}
               </div>
            </div>
          ))}
        </div>
      </div>

      {/* Vertical Scrubber (Right Side) */}
      {totalSlices > 1 && (
        <div className="absolute right-6 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-3 py-4 px-2 bg-zinc-950/50 backdrop-blur-sm border border-zinc-800 rounded-full shadow-2xl animate-in fade-in slide-in-from-right-8 duration-500">
           {/* Prev/Up Button */}
           <button 
             className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
             onClick={() => onSliceChange(Math.max(0, currentIndex - 1))}
           >
             <ChevronUp size={18} />
           </button>

           {/* Vertical Track Container */}
           <div className="relative w-2 h-64 xl:h-96 bg-zinc-900 rounded-full ring-1 ring-zinc-800 group/scrubber">
               {/* Analyzed Markers */}
               {analyzedIndices.map(idx => (
                   <div 
                       key={idx}
                       className="absolute w-full h-[2px] bg-emerald-500/50 z-10 pointer-events-none"
                       // Position top based on index (0 at top)
                       style={{ top: `${(idx / maxIndex) * 100}%` }}
                   />
               ))}

               {/* Progress Fill (Top down) */}
               <div 
                 className="absolute w-full bg-sky-900/50 rounded-full"
                 style={{ 
                    top: 0,
                    height: `${(currentIndex / maxIndex) * 100}%`
                 }}
               />
               
               {/* Thumb Handle */}
               <div 
                  className="absolute left-1/2 -translate-x-1/2 w-4 h-4 bg-sky-500 rounded-full border-2 border-black shadow-[0_0_10px_rgba(14,165,233,0.6)] pointer-events-none transition-transform group-hover/scrubber:scale-125 z-20"
                  style={{ top: `${(currentIndex / maxIndex) * 100}%` }}
               />

               {/* Input Range */}
               <input 
                  type="range" 
                  min={0} 
                  max={maxIndex}
                  value={inputValue}
                  onChange={handleSliderChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-30 appearance-none"
                  style={{ 
                      appearance: 'slider-vertical',
                      WebkitAppearance: 'slider-vertical' 
                  } as React.CSSProperties}
               />
           </div>

           {/* Next/Down Button */}
           <button 
             className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
             onClick={() => onSliceChange(Math.min(maxIndex, currentIndex + 1))}
           >
             <ChevronDown size={18} />
           </button>

           {/* Counter */}
           <div className="flex flex-col items-center gap-0.5 mt-1">
              <span className="text-white font-bold text-sm font-mono">{currentIndex + 1}</span>
              <div className="w-3 h-px bg-zinc-700" />
              <span className="text-[10px] text-zinc-500 font-mono">{totalSlices}</span>
           </div>
        </div>
      )}
    </div>
  );
};

const ToolButton: React.FC<{ onClick: () => void; icon: React.ReactNode; active?: boolean; tooltip?: string }> = ({ onClick, icon, active, tooltip }) => (
    <button 
        onClick={onClick}
        title={tooltip}
        className={`p-1.5 rounded-md transition-colors ${active ? 'bg-sky-500/20 text-sky-400' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'}`}
    >
        {icon}
    </button>
);

export default Viewer;