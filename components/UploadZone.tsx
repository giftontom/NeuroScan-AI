import React, { useCallback } from 'react';
import { UploadCloud, FileImage, FileScan, Plus } from 'lucide-react';

interface UploadZoneProps {
  onFileSelect: (file: File) => void;
}

const UploadZone: React.FC<UploadZoneProps> = ({ onFileSelect }) => {
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFileSelect(e.dataTransfer.files[0]);
    }
  }, [onFileSelect]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFileSelect(e.target.files[0]);
    }
  };

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#050505]">
        <div className="max-w-2xl w-full p-8">
            <div 
            className="group relative flex flex-col items-center justify-center p-16 border-2 border-dashed border-zinc-800 rounded-3xl bg-zinc-900/30 hover:bg-zinc-900/50 hover:border-sky-500/50 transition-all duration-300 cursor-pointer overflow-hidden"
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={() => document.getElementById('file-input')?.click()}
            >
            {/* Decorative Glow */}
            <div className="absolute inset-0 bg-gradient-to-tr from-sky-500/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

            <input 
                type="file" 
                id="file-input" 
                className="hidden" 
                accept="image/*,.dcm"
                onChange={handleInputChange}
            />
            
            <div className="relative mb-8">
                <div className="absolute inset-0 bg-sky-500 blur-2xl opacity-20 group-hover:opacity-40 transition-opacity duration-500" />
                <div className="bg-zinc-900 p-6 rounded-2xl ring-1 ring-zinc-700 shadow-xl relative z-10 group-hover:scale-110 transition-transform duration-300">
                    <UploadCloud size={48} className="text-sky-500" />
                </div>
                {/* Decorative floating icons */}
                <div className="absolute -right-6 -top-4 text-zinc-700 group-hover:text-zinc-500 transition-colors delay-75">
                    <FileScan size={24} />
                </div>
                <div className="absolute -left-6 -bottom-2 text-zinc-700 group-hover:text-zinc-500 transition-colors delay-100">
                    <FileImage size={24} />
                </div>
            </div>

            <h3 className="text-2xl font-medium text-zinc-200 mb-3">Load Medical Imaging</h3>
            <p className="text-zinc-500 text-center max-w-md mb-8 leading-relaxed">
                Drag and drop DICOM (.dcm) series or standard medical images here to initialize the NeuroScan AI workspace.
            </p>

            <button className="px-6 py-3 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-medium transition-colors shadow-lg shadow-sky-900/20 flex items-center gap-2 group-hover:translate-y-[-2px]">
                <Plus size={18} />
                Select File
            </button>

            <div className="mt-12 flex items-center gap-6 text-xs font-mono text-zinc-600 uppercase tracking-wider">
                <span className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500/50"></span>DICOM Support</span>
                <span className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-sky-500/50"></span>PNG / JPEG</span>
                <span className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-purple-500/50"></span>Secure Local Processing</span>
            </div>
            </div>
        </div>
    </div>
  );
};

export default UploadZone;