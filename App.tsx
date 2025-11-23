import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Viewer from './components/Viewer';
import ReportPanel from './components/ReportPanel';
import UploadZone from './components/UploadZone';
import { FileData, AppState, ReportData, DicomMetadata, BoundingBox } from './types';
import { analyzeScan } from './services/geminiService';
import { AlertTriangle, RefreshCw, FileX } from 'lucide-react';
import { jsPDF } from "jspdf";

// Declare dcmjs on window
declare global {
  interface Window {
    dcmjs: any;
  }
}

const App: React.FC = () => {
  const [fileData, setFileData] = useState<FileData | null>(null);
  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  
  // Reports dictionary
  const [reports, setReports] = useState<Record<number, ReportData>>({});
  
  const [dicomMetadata, setDicomMetadata] = useState<DicomMetadata | null>(null);
  const [currentSliceIndex, setCurrentSliceIndex] = useState(0);
  const [apiKeyMissing, setApiKeyMissing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Batch analysis state
  const [isBatchAnalyzing, setIsBatchAnalyzing] = useState(false);
  const shouldStopBatchRef = useRef(false);
  
  // Shared state for highlighting
  const [highlightedBox, setHighlightedBox] = useState<number | null>(null);

  useEffect(() => {
    if (!process.env.API_KEY) {
      setApiKeyMissing(true);
    }
  }, []);

  // Optimize standard images
  const processStandardImage = async (url: string, forceSize = 1024): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxDim = forceSize;
          
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = (height / width) * maxDim;
              width = maxDim;
            } else {
              width = (width / height) * maxDim;
              height = maxDim;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error("Canvas error");
          
          ctx.fillStyle = '#000000'; 
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = () => reject(new Error("Failed to load image"));
      img.src = url;
    });
  };

  // Convert DICOM buffer to array of image URLs (Multi-frame support)
  const convertDicomToImages = async (buffer: ArrayBuffer): Promise<{ urls: string[], metadata: DicomMetadata }> => {
    return new Promise(async (resolve, reject) => {
      try {
        if (!window.dcmjs) {
          reject(new Error("DICOM library (dcmjs) not loaded"));
          return;
        }

        const dcmjs = window.dcmjs;
        let dataset;
        
        try {
          const dicomData = dcmjs.data.DicomMessage.readFile(buffer);
          dataset = dcmjs.data.DicomMetaDictionary.naturalizeDataset(dicomData.dict);
        } catch (e) {
          reject(new Error("Invalid DICOM file structure."));
          return;
        }

        let {
          Rows,
          Columns,
          BitsStored,
          BitsAllocated,
          PixelRepresentation,
          PhotometricInterpretation,
          RescaleSlope = 1,
          RescaleIntercept = 0,
          WindowCenter,
          WindowWidth,
          PixelData,
          NumberOfFrames
        } = dataset;

        // Extract all raw tags for the Info panel
        const rawTags: Record<string, string> = {};
        for (const key in dataset) {
            // Skip large binary data and internal keys
            if (key === 'PixelData' || key === 'overlays' || key === '_vr') continue;
            
            const val = dataset[key];
            if (val === null || val === undefined) continue;

            if (typeof val === 'object') {
                if (val.Alphabetic) {
                    rawTags[key] = val.Alphabetic;
                } else if (Array.isArray(val)) {
                    // Simplify arrays
                    if (val.length > 10) rawTags[key] = `Array(${val.length})`;
                    else rawTags[key] = `[${val.join(', ')}]`;
                } else {
                     // Try stringifying object, fallback to object notation
                     try {
                         const str = JSON.stringify(val);
                         rawTags[key] = str.length > 50 ? str.substring(0, 50) + '...' : str;
                     } catch (e) {
                         rawTags[key] = '[Complex Object]';
                     }
                }
            } else {
                rawTags[key] = String(val);
            }
        }

        const numFrames = Number(NumberOfFrames) || 1;
        const metadata: DicomMetadata = {
          patientId: dataset.PatientID || 'N/A',
          patientName: typeof dataset.PatientName === 'object' ? dataset.PatientName.Alphabetic : (dataset.PatientName || 'Anonymous'),
          studyDate: dataset.StudyDate,
          studyTime: dataset.StudyTime,
          modality: dataset.Modality || 'MR',
          manufacturer: dataset.Manufacturer,
          institutionName: dataset.InstitutionName,
          studyDescription: dataset.StudyDescription,
          numberOfFrames: numFrames,
          rawTags: rawTags
        };

        if (!PixelData) {
          reject(new Error("DICOM missing pixel data."));
          return;
        }

        if (Array.isArray(WindowCenter)) WindowCenter = WindowCenter[0];
        if (Array.isArray(WindowWidth)) WindowWidth = WindowWidth[0];

        let rawBuffer: ArrayBuffer;
        
        if (Array.isArray(PixelData) && PixelData.length > 0 && PixelData[0] instanceof ArrayBuffer) {
           let totalSize = 0;
           PixelData.forEach((p: any) => totalSize += p.byteLength);
           const combined = new Uint8Array(totalSize);
           let offset = 0;
           PixelData.forEach((p: any) => {
               combined.set(new Uint8Array(p), offset);
               offset += p.byteLength;
           });
           rawBuffer = combined.buffer;
        } else if (PixelData instanceof ArrayBuffer) {
           rawBuffer = PixelData;
        } else if (PixelData.buffer) {
           rawBuffer = PixelData.buffer;
        } else {
           // Fallback for some types where PixelData might be a typed array
           rawBuffer = new Uint8Array(PixelData).buffer; 
        }

        const view = new Uint8Array(rawBuffer);
        // Quick check for JPEG SOI marker
        if (view.length > 2 && view[0] === 0xFF && view[1] === 0xD8) {
             const blob = new Blob([rawBuffer], { type: 'image/jpeg' });
             const url = URL.createObjectURL(blob);
             const processed = await processStandardImage(url);
             URL.revokeObjectURL(url);
             resolve({ urls: [processed], metadata });
             return;
        }

        const numPixelsPerFrame = Rows * Columns;
        const bytesPerSample = BitsAllocated <= 8 ? 1 : 2;
        const frameSize = numPixelsPerFrame * bytesPerSample;

        const generatedUrls: string[] = [];

        for (let f = 0; f < numFrames; f++) {
            const startByte = f * frameSize;
            const endByte = startByte + frameSize;
            
            // Safety check for buffer bounds
            if (endByte > rawBuffer.byteLength) {
              console.warn(`Frame ${f} out of bounds. Stopping extraction.`);
              break;
            }

            const frameBuffer = rawBuffer.slice(startByte, endByte);
            
            let rawData: Int16Array | Uint16Array | Uint8Array;
            if (BitsAllocated <= 8) rawData = new Uint8Array(frameBuffer);
            else if (PixelRepresentation === 1) rawData = new Int16Array(frameBuffer);
            else rawData = new Uint16Array(frameBuffer);

            let min = Infinity;
            let max = -Infinity;
            const pixelValues = new Float32Array(numPixelsPerFrame);

            for (let i = 0; i < numPixelsPerFrame; i++) {
                const val = rawData[i] * RescaleSlope + RescaleIntercept;
                pixelValues[i] = val;
                if (val < min) min = val;
                if (val > max) max = val;
            }

            let wc = WindowCenter;
            let ww = WindowWidth;
            if (wc === undefined || ww === undefined || ww <= 0) {
                ww = max - min;
                wc = min + ww / 2;
                if (ww === 0) ww = 1;
            }

            const windowMin = wc - 0.5 - (ww - 1) / 2;
            const windowMax = wc - 0.5 + (ww - 1) / 2;

            const canvas = document.createElement('canvas');
            canvas.width = Columns;
            canvas.height = Rows;
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;

            const imageData = ctx.createImageData(Columns, Rows);
            const data = imageData.data;
            const isMonochrome1 = PhotometricInterpretation === 'MONOCHROME1';

            for (let i = 0; i < numPixelsPerFrame; i++) {
                let val = pixelValues[i];
                let normalized = 0;
                if (val <= windowMin) normalized = 0;
                else if (val >= windowMax) normalized = 255;
                else normalized = ((val - windowMin) / (ww - 1)) * 255;

                if (isMonochrome1) normalized = 255 - normalized;
                
                const pixelByte = Math.min(255, Math.max(0, Math.floor(normalized)));
                const idx = i * 4;
                data[idx] = pixelByte;
                data[idx + 1] = pixelByte;
                data[idx + 2] = pixelByte;
                data[idx + 3] = 255;
            }

            ctx.putImageData(imageData, 0, 0);
            
            // Scale down if image is huge to save bandwidth for AI
            if (Columns > 1024 || Rows > 1024) {
                const sc = document.createElement('canvas');
                const scCtx = sc.getContext('2d');
                const scale = 1024 / Math.max(Columns, Rows);
                sc.width = Columns * scale;
                sc.height = Rows * scale;
                scCtx?.drawImage(canvas, 0, 0, sc.width, sc.height);
                generatedUrls.push(sc.toDataURL('image/jpeg', 0.9));
            } else {
                generatedUrls.push(canvas.toDataURL('image/png'));
            }
        }

        resolve({ urls: generatedUrls, metadata });
      } catch (err) {
        console.error("DICOM Parse Error:", err);
        reject(new Error("Failed to parse DICOM file structure."));
      }
    });
  };

  const generateReportForSlice = async (imageUrl: string, sliceIndex: number): Promise<ReportData> => {
    const base64Data = imageUrl.split(',')[1];
    const mimeType = imageUrl.substring(imageUrl.indexOf(':') + 1, imageUrl.indexOf(';'));
    
    const reportResult = await analyzeScan(base64Data, mimeType);
    reportResult.analyzedSliceIndex = sliceIndex;
    reportResult.timestamp = Date.now();
    return reportResult;
  };

  const runAiAnalysis = async (imageUrl: string, sliceIndex: number) => {
      setAppState(AppState.ANALYZING);
      setProcessingStatus("Analyzing current slice...");
      
      try {
        const reportResult = await generateReportForSlice(imageUrl, sliceIndex);
        setReports(prev => ({ ...prev, [sliceIndex]: reportResult }));
        setAppState(AppState.COMPLETE);
        setProcessingStatus("");
      } catch (err: any) {
        console.error("Analysis Error:", err);
        setAppState(AppState.ERROR);
        setErrorMsg(err.message || "AI Analysis failed.");
      }
  };

  const runBatchAnalysis = async () => {
    if (!fileData || !fileData.urls.length) return;
    
    // Toggle behavior if already running
    if (isBatchAnalyzing) {
        shouldStopBatchRef.current = true;
        return;
    }
    
    setIsBatchAnalyzing(true);
    setAppState(AppState.ANALYZING);
    shouldStopBatchRef.current = false;
    const total = fileData.urls.length;

    for (let i = 0; i < total; i++) {
        if (shouldStopBatchRef.current) break;
        if (reports[i]) continue;

        setCurrentSliceIndex(i);
        setProcessingStatus(`Processing Slice ${i + 1} of ${total}`);

        try {
            const report = await generateReportForSlice(fileData.urls[i], i);
            setReports(prev => ({ ...prev, [i]: report }));
        } catch (e) {
            console.warn(`Failed to analyze slice ${i}`, e);
        }
        // INCREASED DELAY: Wait 2.5s between requests to respect 15 RPM limits (approx 4s per cycle incl processing)
        await new Promise(resolve => setTimeout(resolve, 2500));
    }

    setIsBatchAnalyzing(false);
    setProcessingStatus("");
    setAppState(AppState.COMPLETE);
  };

  const stopBatchAnalysis = () => {
      shouldStopBatchRef.current = true;
  };

  const handleExportAll = () => {
    if (Object.keys(reports).length === 0) {
        alert("No analysis data generated yet. Please run analysis first.");
        return;
    }

    const allReportsArray = (Object.values(reports) as ReportData[]).sort((a, b) => (a.analyzedSliceIndex || 0) - (b.analyzedSliceIndex || 0));
    const exportData = { metadata: dicomMetadata, reports: allReportsArray };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `NeuroScan_DataSet_${dicomMetadata?.patientId || 'Anon'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const generateAnnotatedImage = (imageUrl: string, boxes: BoundingBox[] | undefined): Promise<string> => {
      return new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = "Anonymous";
          img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              if (!ctx) { reject(new Error("Canvas context error")); return; }
              
              ctx.drawImage(img, 0, 0);

              if (boxes && boxes.length > 0) {
                  ctx.lineWidth = Math.max(2, img.width * 0.005); 
                  ctx.font = `bold ${Math.max(12, img.width * 0.02)}px Arial`;
                  
                  boxes.forEach(box => {
                      const x = (box.xmin / 1000) * img.width;
                      const y = (box.ymin / 1000) * img.height;
                      const w = ((box.xmax - box.xmin) / 1000) * img.width;
                      const h = ((box.ymax - box.ymin) / 1000) * img.height;

                      ctx.strokeStyle = '#ef4444'; 
                      ctx.strokeRect(x, y, w, h);
                      const text = box.label;
                      const textMetrics = ctx.measureText(text);
                      const textHeight = parseInt(ctx.font, 10);
                      
                      ctx.fillStyle = '#ef4444';
                      ctx.fillRect(x, y - textHeight - 4, textMetrics.width + 8, textHeight + 4);
                      ctx.fillStyle = '#ffffff';
                      ctx.fillText(text, x + 4, y - 4);
                  });
              }
              resolve(canvas.toDataURL('image/jpeg', 0.85));
          };
          img.onerror = reject;
          img.src = imageUrl;
      });
  };

  const handleExportPDF = async () => {
    const sortedReports = (Object.values(reports) as ReportData[]).sort((a, b) => (a.analyzedSliceIndex || 0) - (b.analyzedSliceIndex || 0));
    
    if (sortedReports.length === 0) {
      alert("No analysis data available to export.");
      return;
    }

    setProcessingStatus("Generating PDF...");
    setAppState(AppState.SCANNING);

    try {
        const doc = new jsPDF();
        const dateStr = new Date().toISOString().split('T')[0];

        // Cover Page
        doc.setFillColor(5, 5, 5); doc.rect(0, 0, 210, 297, 'F'); // Dark BG
        doc.setFontSize(24); doc.setTextColor(14, 165, 233);
        doc.text("NEUROSCAN AI", 105, 100, { align: 'center' });
        doc.setFontSize(12); doc.setTextColor(150);
        doc.text("RADIOLOGY REPORT", 105, 110, { align: 'center' });
        doc.text(`Patient ID: ${dicomMetadata?.patientId || 'Anon'}`, 105, 130, { align: 'center' });
        doc.text(`Date: ${dateStr}`, 105, 136, { align: 'center' });

        // Content
        for (const report of sortedReports) {
            doc.addPage();
            // Reset to white bg for printable pages
            doc.setFillColor(255, 255, 255); doc.rect(0, 0, 210, 297, 'F');
            
            const sliceIdx = report.analyzedSliceIndex !== undefined ? report.analyzedSliceIndex : 0;
            const sliceUrl = fileData?.urls[sliceIdx];

            doc.setFontSize(14); doc.setTextColor(0);
            doc.text(`Slice ${sliceIdx + 1} Findings`, 15, 20);
            doc.setDrawColor(200); doc.line(15, 22, 195, 22);

            let yPos = 35;

            if (sliceUrl) {
                const annotatedImgData = await generateAnnotatedImage(sliceUrl, report.boundingBoxes);
                const imgProps = doc.getImageProperties(annotatedImgData);
                const pdfImgWidth = 100;
                const pdfImgHeight = (imgProps.height * pdfImgWidth) / imgProps.width;
                doc.addImage(annotatedImgData, 'JPEG', 15, yPos, pdfImgWidth, pdfImgHeight);
                
                // Side stats
                doc.setFontSize(10); doc.setFont("helvetica", "bold");
                doc.text("Diagnosis:", 125, yPos + 5);
                doc.setFont("helvetica", "normal");
                doc.text(doc.splitTextToSize(report.diagnosis.primary, 70), 125, yPos + 10);
                
                yPos += Math.max(pdfImgHeight + 10, 50);
            } else { yPos = 30; }

            // Text Details
            doc.setFont("helvetica", "bold"); doc.text("Observations", 15, yPos); yPos += 6;
            doc.setFont("helvetica", "normal"); doc.setFontSize(10);
            report.findings.forEach(f => {
                 if (yPos > 270) { doc.addPage(); yPos = 20; }
                 const line = `• ${f.structure}: ${f.observation} (${f.severity})`;
                 doc.text(doc.splitTextToSize(line, 180), 15, yPos);
                 yPos += 6;
            });
        }
        doc.save("report.pdf");
    } catch (e) {
        console.error(e);
    } finally {
        setAppState(AppState.COMPLETE);
        setProcessingStatus("");
    }
  };

  const processFile = async (file: File) => {
    setAppState(AppState.SCANNING);
    // Save raw file for retries
    setCurrentFile(file);
    
    setReports({}); setDicomMetadata(null); setErrorMsg(null); setFileData(null); setHighlightedBox(null);
    
    try {
      let imageUrls: string[] = [];
      let metadata: DicomMetadata | null = null;
      
      if (file.name.toLowerCase().endsWith('.dcm') || file.type === 'application/dicom') {
        setProcessingStatus("Parsing DICOM structure...");
        const buffer = await file.arrayBuffer();
        const result = await convertDicomToImages(buffer);
        imageUrls = result.urls;
        metadata = result.metadata;
      } else {
        setProcessingStatus("Processing image...");
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve, reject) => {
          reader.onload = (e) => resolve(e.target?.result as string);
          reader.onerror = reject;
        });
        reader.readAsDataURL(file);
        const rawUrl = await base64Promise;
        const finalUrl = await processStandardImage(rawUrl);
        imageUrls = [finalUrl];
      }

      if (imageUrls.length === 0) throw new Error("No valid images extracted.");

      setDicomMetadata(metadata);
      setFileData({ name: file.name, urls: imageUrls, type: file.type || 'application/octet-stream', lastModified: file.lastModified });

      const middleIndex = Math.floor(imageUrls.length / 2);
      setCurrentSliceIndex(middleIndex);
      // Auto-run first analysis
      await runAiAnalysis(imageUrls[middleIndex], middleIndex);

    } catch (err: any) {
      console.error("Processing Error:", err);
      setAppState(AppState.ERROR);
      setErrorMsg(err.message || "File processing failed.");
    }
  };

  const handleSliceChange = (index: number) => {
    setCurrentSliceIndex(index);
    setHighlightedBox(null);
  };
  
  const handleNewCase = () => {
      setFileData(null);
      setCurrentFile(null);
      setReports({});
      setDicomMetadata(null);
      setAppState(AppState.IDLE);
      setHighlightedBox(null);
  };

  const handleRetry = () => {
      if (currentFile) {
          processFile(currentFile);
      } else {
          handleNewCase();
      }
  };

  const currentReport = reports[currentSliceIndex] || null;
  const analyzedIndices = Object.keys(reports).map(Number);

  return (
    <div className="flex h-screen bg-[#000000] text-zinc-200 font-sans overflow-hidden selection:bg-sky-500/30">
      <Sidebar 
        hasFile={!!fileData}
        isMultiFrame={!!dicomMetadata?.numberOfFrames && dicomMetadata.numberOfFrames > 1}
        onNewCase={handleNewCase}
        onBatchAnalyze={runBatchAnalysis}
        onExportPDF={handleExportPDF}
        onExportJSON={handleExportAll}
        isBatchAnalyzing={isBatchAnalyzing}
      />
      
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-14 bg-[#09090b] border-b border-zinc-800 flex items-center justify-between px-6 shrink-0">
            <div className="flex items-center gap-4">
                <h1 className="text-lg font-bold tracking-tight text-white">
                    <span className="text-sky-500">Neuro</span>Scan AI
                </h1>
                {dicomMetadata && (
                    <>
                    <div className="h-4 w-px bg-zinc-800" />
                    <div className="text-xs font-mono text-zinc-400">
                        PATIENT: <span className="text-white">{dicomMetadata.patientId}</span>
                    </div>
                    </>
                )}
            </div>
            <div className="flex items-center gap-3">
                 {apiKeyMissing && <span className="text-xs text-red-500 font-bold flex items-center gap-1"><AlertTriangle size={12}/> API KEY MISSING</span>}
            </div>
        </header>

        {/* Main Workspace */}
        <div className="flex-1 flex overflow-hidden relative">
             {/* Center: Viewer */}
             <div className="flex-1 flex flex-col relative bg-black">
                {fileData && appState !== AppState.ERROR ? (
                    <Viewer 
                        imageUrls={fileData.urls} 
                        currentReport={currentReport}
                        analyzedIndices={analyzedIndices}
                        appState={appState}
                        currentIndex={currentSliceIndex}
                        onSliceChange={handleSliceChange}
                        highlightedBox={highlightedBox}
                        onHoverBox={setHighlightedBox}
                    />
                ) : (
                    <div className="flex-1 flex items-center justify-center p-8">
                        {appState === AppState.ERROR ? (
                            <div className="text-center max-w-md bg-zinc-900 p-8 rounded-2xl border border-zinc-800">
                                <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500"><FileX size={24} /></div>
                                <h3 className="text-lg font-semibold text-white">Analysis Failed</h3>
                                <p className="text-zinc-500 mt-2 text-sm mb-6">{errorMsg}</p>
                                <div className="flex gap-3 justify-center">
                                    <button onClick={handleRetry} className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm">Retry</button>
                                    <button onClick={handleNewCase} className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm">Close</button>
                                </div>
                            </div>
                        ) : (
                            <UploadZone onFileSelect={processFile} />
                        )}
                    </div>
                )}

                {/* Loading Toast */}
                {(appState === AppState.SCANNING || appState === AppState.ANALYZING) && (
                    <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-50">
                         <div className="bg-zinc-900/90 backdrop-blur border border-zinc-700 text-zinc-200 px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4">
                             <RefreshCw className="animate-spin text-sky-500" size={18} />
                             <span className="text-sm font-medium tracking-wide">{processingStatus}</span>
                         </div>
                    </div>
                )}
             </div>

             {/* Right: Panel */}
             {fileData && appState !== AppState.ERROR && (
                 <ReportPanel 
                    report={currentReport} 
                    appState={appState} 
                    metadata={dicomMetadata} 
                    onReanalyze={() => runAiAnalysis(fileData.urls[currentSliceIndex], currentSliceIndex)}
                    onBatchAnalyze={runBatchAnalysis}
                    onStopBatch={stopBatchAnalysis}
                    isBatchAnalyzing={isBatchAnalyzing}
                    analyzedIndices={analyzedIndices}
                    highlightedBox={highlightedBox}
                    onHoverBox={setHighlightedBox}
                 />
             )}
        </div>
      </div>
    </div>
  );
};

export default App;
