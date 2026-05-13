import { ResponseSchema } from '@google/generative-ai';

/**
 * Metadata + cuerpo de un prompt. Cada prompt vive en su archivo.
 * Esto facilita:
 *   - Inspeccionar y A/B-testear prompts (endpoint /ai/prompts)
 *   - Trazabilidad: AiInsight.model + prompt.version queda guardado
 *   - Cambios sin tocar la lógica de GeminiService
 */
export interface PromptDefinition {
  /** Slug en kebab-case, único. Ej: "interpret-message" */
  name: string;
  /** Bump cuando cambies el systemInstruction de forma significativa */
  version: string;
  /** Una línea sobre qué hace */
  description: string;
  /** El system instruction que se envía a Gemini */
  systemInstruction: string;
  /** Schema de respuesta — fuerza JSON estructurado */
  schema: ResponseSchema;
  /** 0.0 (determinístico) a 1.0 (creativo). Default 0.3 */
  temperature?: number;
}

/** Metadata pública para inspección (sin el systemInstruction completo). */
export function promptMetadata(p: PromptDefinition) {
  return {
    name: p.name,
    version: p.version,
    description: p.description,
    temperature: p.temperature ?? 0.3,
    systemInstructionLength: p.systemInstruction.length,
    schemaKeys: Object.keys((p.schema as any).properties ?? {}),
  };
}
