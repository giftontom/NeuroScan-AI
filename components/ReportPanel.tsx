import React, { useState } from 'react';
import { Activity, List, CheckCircle2, ChevronRight, Target, Info, PlayCircle, LayoutList, Layers, StopCircle, Search } from 'lucide-react';
import { ReportData, AppState, DicomMetadata } from '../types';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

interface ReportPanelProps {
  report: ReportData | null;
  appState: AppState;
  metadata: DicomMetadata | null;
  onReanalyze: () => void;
  onBatchAnalyze: () => void;
  onStopBatch: () => void;
  isBatchAnalyzing: boolean;
  analyzedIndices: number[];
  highlightedBox: number | null;
  onHoverBox: (index: number | null) => void;
}

type Tab = 'analysis' | 'annotations' | 'info';

const ReportPanel: React.FC<ReportPanelProps> = ({ 
  report, 
  appState, 
  metadata, 
  onReanalyze,
  onBatchAnalyze,
  onStopBatch,
  isBatchAnalyzing,
  analyzedIndices,
  highlightedBox,
  onHoverBox
}) => {
  const [activeTab, setActiveTab] = useState<Tab>('analysis');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const formatDate = (dateStr?: string) => {
    if (!dateStr || dateStr.length !== 8) return dateStr || 'N/A';
    return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
  };

  // -- Render Helpers --

  const renderEmptyState = () => (
    <div className="h-full flex flex-col items-center justify-center text-zinc-500 p-8 text-center space-y-4">
      <div className="w-16 h-16 rounded-full bg-zinc-900 flex items-center justify-center">
        <Activity size={32} className="opacity-20" />
      </div>
      <div>
        <p className="text-zinc-400 font-medium">No Analysis Data</p>
        <p className="text-xs text-zinc-600 mt-1">Run AI analysis on this slice to generate a report.</p>
      </div>
      <button 
          onClick={onReanalyze}
          disabled={appState === AppState.ANALYZING}
          className="px-6 py-2 bg-sky-600 hover:bg-sky-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white rounded-lg text-sm font-medium transition-all flex items-center gap-2"
      >
          <PlayCircle size={16} /> {appState === AppState.ANALYZING ? 'Processing...' : 'Analyze Slice'}
      </button>
    </div>
  );

  const renderLoading = () => (
    <div className="h-full flex flex-col items-center justify-center p-8 space-y-6">
        <div className="relative w-16 h-16">
          <div className="absolute inset-0 border-4 border-zinc-800 rounded-full"></div>
          <div className="absolute inset-0 border-4 border-t-sky-500 border-r-transparent border-b-transparent border-l-transparent rounded-full animate-spin"></div>
        </div>
        <div className="text-center">
          <h3 className="text-lg font-medium text-zinc-200 animate-pulse">
            {appState === AppState.SCANNING ? 'Processing...' : 'Analyzing...'}
          </h3>
          <p className="text-sm text-zinc-500 mt-2">Gemini 3 Pro is examining structures</p>
        </div>
    </div>
  );

  const renderAnalysisTab = () => {
    if (!report) return renderEmptyState();
    
    const confidenceData = [
        { name: 'Confidence', value: report.diagnosis.confidence },
        { name: 'Uncertainty', value: 100 - report.diagnosis.confidence },
    ];
    const COLORS = ['#0ea5e9', '#27272a']; 

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
             {/* Diagnosis Card */}
             <div className="bg-zinc-900/50 rounded-xl p-5 border border-zinc-800/80 shadow-sm">
                <div className="flex justify-between items-start mb-3">
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Primary Diagnosis</h3>
                    <button onClick={onReanalyze} className="text-xs text-sky-500 hover:text-sky-400 flex items-center gap-1">
                        <PlayCircle size={12} /> Re-run
                    </button>
                </div>
                <div className="text-xl font-light text-white mb-2 leading-snug">{report.diagnosis.primary}</div>
                
                <div className="flex items-center gap-4 mt-4">
                    <div className="w-14 h-14">
                        <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={confidenceData} innerRadius={16} outerRadius={22} paddingAngle={5} dataKey="value" stroke="none">
                                {confidenceData.map((entry, index) => (<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />))}
                            </Pie>
                        </PieChart>
                        </ResponsiveContainer>
                    </div>
                    <div>
                        <div className="text-xl font-bold text-sky-500">{report.diagnosis.confidence}%</div>
                        <div className="text-[10px] text-zinc-500 font-medium uppercase">Confidence</div>
                    </div>
                </div>

                {report.diagnosis.differential.length > 0 && (
                <div className="mt-4 pt-4 border-t border-zinc-800">
                    <span className="text-xs text-zinc-500 block mb-2">Differential Diagnosis:</span>
                    <div className="flex flex-wrap gap-2">
                        {report.diagnosis.differential.map((d, i) => (
                        <span key={i} className="px-2 py-1 bg-zinc-800 text-zinc-300 rounded text-xs">{d}</span>
                        ))}
                    </div>
                </div>
                )}
            </div>

            {/* Findings */}
            <div>
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2"><List size={14} /> Findings</h3>
                <div className="space-y-2">
                {report.findings.map((finding, idx) => (
                    <div key={idx} className="group bg-zinc-900/30 p-3 rounded-lg border border-zinc-800 hover:border-zinc-700 transition-all">
                    <div className="flex justify-between items-start mb-1">
                        <span className="font-medium text-zinc-300 text-sm">{finding.structure}</span>
                        <span className={`
                        text-[10px] uppercase font-bold px-1.5 py-0.5 rounded
                        ${finding.severity === 'Critical' ? 'bg-red-500/20 text-red-400' : 
                            finding.severity === 'Concern' ? 'bg-orange-500/20 text-orange-400' :
                            finding.severity === 'Benign' ? 'bg-emerald-500/20 text-emerald-400' :
                            'bg-zinc-800 text-zinc-400'}
                        `}>
                        {finding.severity}
                        </span>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">{finding.observation}</p>
                    </div>
                ))}
                </div>
            </div>

            {/* Recommendations */}
            <div>
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2"><CheckCircle2 size={14} /> Recommendations</h3>
                <ul className="space-y-2">
                {report.recommendations.map((rec, idx) => (
                    <li key={idx} className="flex gap-3 text-xs text-zinc-300 bg-sky-900/10 p-3 rounded-lg border border-sky-900/20">
                    <div className="w-1 h-1 rounded-full bg-sky-500 mt-1.5 shrink-0"></div>
                    {rec}
                    </li>
                ))}
                </ul>
            </div>
        </div>
    );
  };

  const renderAnnotationsTab = () => {
    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
             {/* Batch Controls */}
             {metadata && metadata.numberOfFrames && metadata.numberOfFrames > 1 && (
                 <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800">
                     <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">Series Processing</h3>
                     <button 
                        onClick={isBatchAnalyzing ? onStopBatch : onBatchAnalyze}
                        className={`w-full py-2.5 rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors
                            ${isBatchAnalyzing 
                                ? 'bg-red-900/20 text-red-400 border border-red-900/50 hover:bg-red-900/30' 
                                : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700 border border-zinc-700'}
                        `}
                      >
                        {isBatchAnalyzing ? <StopCircle size={16} className="animate-pulse"/> : <Layers size={16} />}
                        {isBatchAnalyzing ? 'Stop Batch Analysis' : 'Analyze All Slices'}
                      </button>
                      <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
                          <span>Annotated Slices</span>
                          <span className="font-mono text-white">{analyzedIndices.length} / {metadata.numberOfFrames}</span>
                      </div>
                      {/* Mini progress bar */}
                      <div className="mt-2 w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${(analyzedIndices.length / metadata.numberOfFrames) * 100}%` }} />
                      </div>
                 </div>
             )}

             {/* Current Slice Annotations */}
             {report?.boundingBoxes && report.boundingBoxes.length > 0 ? (
                <div>
                    <h3 className="text-xs font-bold text-sky-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Target size={14} /> On Current Slice
                    </h3>
                    <div className="space-y-2">
                        {report.boundingBoxes.map((box, i) => (
                            <div 
                                key={i} 
                                className={`
                                    flex items-center justify-between p-3 rounded-lg border transition-all cursor-pointer group
                                    ${highlightedBox === i 
                                        ? 'bg-zinc-800 border-sky-500 shadow-md shadow-sky-900/20' 
                                        : 'bg-zinc-900/50 border-zinc-800 hover:border-zinc-600'}
                                `}
                                onMouseEnter={() => onHoverBox(i)}
                                onMouseLeave={() => onHoverBox(null)}
                            >
                                <span className={`text-sm font-medium transition-colors ${highlightedBox === i ? 'text-white' : 'text-zinc-300'}`}>{box.label}</span>
                                <span className="text-[10px] font-mono text-zinc-500">
                                    [{Math.round(box.xmin)}-{Math.round(box.xmax)}]
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
             ) : (
                 <div className="p-8 border-2 border-dashed border-zinc-800 rounded-xl flex flex-col items-center justify-center text-center">
                     <Target className="text-zinc-700 mb-2" size={24} />
                     <p className="text-sm text-zinc-500">No findings detected on this slice.</p>
                 </div>
             )}
        </div>
    );
  };

  const renderInfoTab = () => {
      if (!metadata) return <div className="text-center p-8 text-zinc-500 text-sm">No Metadata Available</div>;

      // Filter tags based on search
      const filteredTags = metadata.rawTags 
        ? Object.entries(metadata.rawTags)
            .filter(([k, v]) => 
                k.toLowerCase().includes(searchTerm.toLowerCase()) || 
                String(v).toLowerCase().includes(searchTerm.toLowerCase())
            )
            .sort((a, b) => a[0].localeCompare(b[0]))
        : [];

      return (
        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6 h-full flex flex-col">
            {/* Summary Card (Fixed Top) */}
            <div className="bg-zinc-900/50 rounded-xl p-4 border border-zinc-800 flex-shrink-0">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Info size={14} /> Key Attributes
                </h3>
                <dl className="grid grid-cols-1 gap-y-3 text-sm">
                    <div className="grid grid-cols-3 gap-2">
                        <dt className="text-xs text-zinc-500 uppercase">Patient ID</dt>
                        <dd className="col-span-2 text-zinc-200 font-mono">{metadata.patientId || 'N/A'}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <dt className="text-xs text-zinc-500 uppercase">Modality</dt>
                        <dd className="col-span-2 text-zinc-200">{metadata.modality || 'Unknown'}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <dt className="text-xs text-zinc-500 uppercase">Date</dt>
                        <dd className="col-span-2 text-zinc-200">{formatDate(metadata.studyDate)}</dd>
                    </div>
                </dl>
            </div>

            {/* Search & List */}
            <div className="flex-1 bg-zinc-900/30 rounded-xl border border-zinc-800 overflow-hidden flex flex-col">
                 <div className="p-3 border-b border-zinc-800 bg-zinc-900/50">
                     <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14} />
                        <input 
                            type="text" 
                            placeholder="Search all DICOM tags..." 
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg py-2 pl-9 pr-3 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-sky-500/50 transition-colors"
                        />
                     </div>
                 </div>
                 <div className="flex-1 overflow-y-auto custom-scrollbar">
                     {filteredTags.length > 0 ? (
                         <table className="w-full text-left border-collapse">
                             <thead className="bg-zinc-900/80 text-[10px] uppercase text-zinc-500 font-medium sticky top-0 backdrop-blur-sm z-10">
                                 <tr>
                                     <th className="px-4 py-2 border-b border-zinc-800">Tag Name</th>
                                     <th className="px-4 py-2 border-b border-zinc-800">Value</th>
                                 </tr>
                             </thead>
                             <tbody className="text-xs divide-y divide-zinc-800/50">
                                 {filteredTags.map(([key, val]) => (
                                     <tr key={key} className="hover:bg-zinc-800/30 transition-colors group">
                                         <td className="px-4 py-2 font-mono text-sky-500/80 whitespace-nowrap align-top group-hover:text-sky-400" title={key}>{key}</td>
                                         <td className="px-4 py-2 text-zinc-300 break-all align-top leading-relaxed">{val}</td>
                                     </tr>
                                 ))}
                             </tbody>
                         </table>
                     ) : (
                         <div className="h-full flex flex-col items-center justify-center text-zinc-600 p-8">
                             <Search size={24} className="mb-2 opacity-50" />
                             <p className="text-xs">No tags found matching "{searchTerm}"</p>
                         </div>
                     )}
                 </div>
            </div>
        </div>
      );
  };

  // -- Main Render --

  if (appState === AppState.IDLE) return null;

  return (
    <div className={`h-full flex flex-col bg-[#09090b] border-l border-zinc-800 transition-all duration-300 ${isCollapsed ? 'w-12' : 'w-[400px] xl:w-[450px]'}`}>
       
       {/* Collapse Toggle */}
       <div className="flex-none h-12 border-b border-zinc-800 flex items-center justify-between px-2 bg-zinc-900/50">
           {!isCollapsed && (
               <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest ml-2">Analysis Panel</span>
           )}
           <button 
             onClick={() => setIsCollapsed(!isCollapsed)}
             className="p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 rounded-md transition-colors"
           >
              <ChevronRight size={18} className={`transition-transform duration-300 ${isCollapsed ? 'rotate-180' : ''}`} />
           </button>
       </div>

       {!isCollapsed && (
         <>
            {/* Tabs Header */}
            <div className="flex items-center px-4 pt-4 border-b border-zinc-800 gap-6">
                <TabButton active={activeTab === 'analysis'} onClick={() => setActiveTab('analysis')} label="Report" icon={<Activity size={16} />} />
                <TabButton active={activeTab === 'annotations'} onClick={() => setActiveTab('annotations')} label="Entities" icon={<LayoutList size={16} />} />
                <TabButton active={activeTab === 'info'} onClick={() => setActiveTab('info')} label="Info" icon={<Info size={16} />} />
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-6 scrollbar-thin flex flex-col">
                {(appState === AppState.SCANNING || appState === AppState.ANALYZING) && !report && !isBatchAnalyzing 
                    ? renderLoading() 
                    : (
                        <>
                            {activeTab === 'analysis' && renderAnalysisTab()}
                            {activeTab === 'annotations' && renderAnnotationsTab()}
                            {activeTab === 'info' && renderInfoTab()}
                        </>
                    )
                }
            </div>
         </>
       )}
    </div>
  );
};

const TabButton: React.FC<{ active: boolean; onClick: () => void; label: string; icon: React.ReactNode }> = ({ active, onClick, label, icon }) => (
    <button 
        onClick={onClick}
        className={`pb-3 text-sm font-medium flex items-center gap-2 transition-all relative ${active ? 'text-sky-400' : 'text-zinc-500 hover:text-zinc-300'}`}
    >
        {icon}
        {label}
        {active && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-500 shadow-[0_0_8px_#0ea5e9]" />}
    </button>
);

export default ReportPanel;