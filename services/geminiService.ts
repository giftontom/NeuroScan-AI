import { GoogleGenAI, Type, Schema, GenerateContentResponse } from "@google/genai";
import { ReportData } from "../types";

const apiKey = process.env.API_KEY || '';

const ai = new GoogleGenAI({ apiKey });

const reportSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    modality: { type: Type.STRING, description: "The imaging modality (e.g., MRI T1, MRI T2, CT, X-Ray)" },
    patientContext: { type: Type.STRING, description: "Inferred context based on the image (e.g., 'Adult brain axial slice')" },
    findings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          structure: { type: Type.STRING, description: "The anatomical structure observed" },
          observation: { type: Type.STRING, description: "Detailed description of the finding" },
          severity: { type: Type.STRING, enum: ["Normal", "Benign", "Concern", "Critical"] },
          confidence: { type: Type.NUMBER, description: "Confidence score 0-100" }
        },
        required: ["id", "structure", "observation", "severity", "confidence"]
      }
    },
    diagnosis: {
      type: Type.OBJECT,
      properties: {
        primary: { type: Type.STRING, description: "Most likely diagnosis" },
        differential: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Other possible diagnoses" },
        confidence: { type: Type.NUMBER, description: "Overall confidence 0-100" }
      },
      required: ["primary", "differential", "confidence"]
    },
    recommendations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Follow-up actions or tests"
    },
    boundingBoxes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          ymin: { type: Type.NUMBER },
          xmin: { type: Type.NUMBER },
          ymax: { type: Type.NUMBER },
          xmax: { type: Type.NUMBER },
          label: { type: Type.STRING }
        }
      },
      description: "Coordinates for any anomalies found (0-1000 scale)"
    }
  },
  required: ["modality", "findings", "diagnosis", "recommendations"]
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const analyzeScan = async (base64Image: string, mimeType: string): Promise<ReportData> => {
  // Use Gemini 3 Pro for high-fidelity medical image analysis and reasoning
  const model = 'gemini-3-pro-preview'; 

  const prompt = `
    You are a world-class radiologist. Analyze this specific medical image slice with high precision.
    1. Identify the modality and view.
    2. Systematically review visible anatomical structures.
    3. Identify any anomalies, lesions, or pathological signs in this specific slice.
    4. Provide a differential diagnosis and recommendations.
    5. If specific anomalies are visible, provide bounding box coordinates (0-1000 scale) for them.
    
    Be extremely professional, objective, and precise in your language.
  `;

  // Helper function to handle retries for 429 errors
  const generateWithRetry = async (retries = 0, maxRetries = 3): Promise<GenerateContentResponse> => {
      try {
          return await ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType: mimeType, data: base64Image } },
                { text: prompt }
              ]
            },
            config: {
              responseMimeType: "application/json",
              responseSchema: reportSchema,
              temperature: 0.1, 
            }
          });
      } catch (error: any) {
          // Inspect error structure deeply
          let status = error?.status || error?.response?.status || 0;
          let message = error?.message || '';
          
          // Check for nested error object often returned by Google APIs
          if (error?.error?.code) {
            status = error.error.code;
          }
          if (error?.error?.message) {
            message += ' ' + error.error.message;
          }
          if (typeof error === 'string') {
            message = error;
          }
          
          const isRateLimit = status === 429 || message.includes('429') || message.includes('RESOURCE_EXHAUSTED');
          const isServerOverload = status === 503 || message.includes('503');

          if ((isRateLimit || isServerOverload) && retries < maxRetries) {
              // Exponential backoff: 3s, 6s, 12s... (Increased base delay)
              const delay = Math.pow(2, retries) * 3000 + (Math.random() * 1000);
              console.warn(`Gemini API 429/503 detected (Attempt ${retries + 1}). Retrying in ${Math.round(delay)}ms...`);
              await wait(delay);
              return generateWithRetry(retries + 1, maxRetries);
          }
          throw error;
      }
  };

  try {
    // 240 seconds global timeout limit for the UI flow
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error("Analysis timed out. The model took too long to respond.")), 240000)
    );

    const response = await Promise.race([generateWithRetry(), timeoutPromise]) as GenerateContentResponse;

    const text = response.text;
    if (!text) throw new Error("No response text from AI");

    return JSON.parse(text) as ReportData;
  } catch (error) {
    console.error("Gemini Analysis Failed:", error);
    throw error;
  }
};