import React from 'react';
import { FolderPlus, FileText, FileJson, Layers, Brain } from 'lucide-react';

interface SidebarProps {
  hasFile: boolean;
  isMultiFrame: boolean;
  onNewCase: () => void;
  onBatchAnalyze: () => void;
  onExportPDF: () => void;
  onExportJSON: () => void;
  isBatchAnalyzing: boolean;
}

const Sidebar: React.FC<SidebarProps> = ({ 
  hasFile, 
  isMultiFrame,
  onNewCase, 
  onBatchAnalyze, 
  onExportPDF, 
  onExportJSON,
  isBatchAnalyzing
}) => {
  return (
    <div className="w-16 flex flex-col items-center py-6 bg-[#09090b] border-r border-zinc-800 z-30 shrink-0">
      <div className="mb-8 text-sky-500">
        <Brain size={28} strokeWidth={2.5} />
      </div>
      
      <div className="flex-1 flex flex-col gap-4 w-full px-2">
        <ActionButton 
            onClick={onNewCase} 
            icon={<FolderPlus size={20} />} 
            label="New Case" 
            active={!hasFile}
        />
        
        {hasFile && (
            <>
                <div className="h-px w-8 bg-zinc-800 mx-auto my-2" />
                
                {isMultiFrame && (
                    <ActionButton 
                        onClick={onBatchAnalyze} 
                        icon={<Layers size={20} />} 
                        label={isBatchAnalyzing ? "Stop Batch" : "Analyze All"} 
                        highlight={isBatchAnalyzing}
                    />
                )}

                <ActionButton 
                    onClick={onExportPDF} 
                    icon={<FileText size={20} />} 
                    label="Export PDF" 
                />
                
                <ActionButton 
                    onClick={onExportJSON} 
                    icon={<FileJson size={20} />} 
                    label="Export JSON" 
                />
            </>
        )}
      </div>
    </div>
  );
};

const ActionButton: React.FC<{ 
    onClick: () => void; 
    icon: React.ReactNode; 
    label: string; 
    active?: boolean;
    highlight?: boolean; 
}> = ({ onClick, icon, label, active, highlight }) => (
  <button 
    onClick={onClick}
    className={`
      group relative w-full aspect-square flex items-center justify-center rounded-xl transition-all duration-200
      ${highlight 
        ? 'text-sky-400 bg-sky-900/20 ring-1 ring-sky-500/30 animate-pulse' 
        : active 
            ? 'text-zinc-100 bg-zinc-800' 
            : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800'}
    `}
    title={label}
  >
    {icon}
    
    {/* Tooltip */}
    <div className="absolute left-full ml-3 px-2 py-1 bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50 shadow-xl">
        {label}
    </div>
  </button>
);

export default Sidebar;