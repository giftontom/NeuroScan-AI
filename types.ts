
export interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  label: string;
}

export interface Finding {
  id: string;
  structure: string;
  observation: string;
  severity: 'Normal' | 'Benign' | 'Concern' | 'Critical';
  confidence: number;
}

export interface ReportData {
  patientContext?: string;
  modality: string;
  findings: Finding[];
  diagnosis: {
    primary: string;
    differential: string[];
    confidence: number;
  };
  recommendations: string[];
  boundingBoxes?: BoundingBox[]; // These act as the AI Annotations
  analyzedSliceIndex?: number; 
  timestamp?: number;
}

export interface DicomMetadata {
  patientId: string;
  patientName?: string;
  studyDate?: string;
  studyTime?: string;
  modality?: string;
  manufacturer?: string;
  institutionName?: string;
  studyDescription?: string;
  numberOfFrames?: number;
  rawTags?: Record<string, string>; // Full dictionary of all tags
}

export enum AppState {
  IDLE = 'IDLE',
  SCANNING = 'SCANNING', // Parsing/Loading file
  ANALYZING = 'ANALYZING', // Sending to AI
  COMPLETE = 'COMPLETE',
  ERROR = 'ERROR'
}

export interface FileData {
  name: string;
  urls: string[]; 
  type: string;
  lastModified: number;
}
