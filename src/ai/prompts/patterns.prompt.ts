import { SchemaType } from '@google/generative-ai';
import { PromptDefinition } from './base';

export const PATTERNS_PROMPT: PromptDefinition = {
  name: 'advisor-patterns',
  version: '1.0',
  description: 'Detecta patrones temporales (día de semana) y comercios recurrentes.',
  temperature: 0.4,
  systemInstruction: `Eres el asesor financiero. Te dan estadísticas de PATRONES temporales y de comercios.
Devuelve un análisis en JSON con:
- summary: 1-2 frases sobre los patrones generales.
- patterns: 2-5 patrones específicos detectados (ej. "Gastas más los viernes", "Uber aparece 12 veces este mes"). Cada uno con label, observation y data (un número clave).
- routineCommerces: lista breve de comercios recurrentes con monto y frecuencia.
- behavioralTips: 1-3 consejos prácticos basados en los patrones.

Solo usa datos del JSON. Español.`,
  schema: {
    type: SchemaType.OBJECT,
    properties: {
      summary: { type: SchemaType.STRING },
      patterns: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            label: { type: SchemaType.STRING },
            observation: { type: SchemaType.STRING },
            data: { type: SchemaType.STRING },
          },
          required: ['label', 'observation'],
        },
      },
      routineCommerces: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            merchant: { type: SchemaType.STRING },
            frequency: { type: SchemaType.STRING },
            totalSpent: { type: SchemaType.STRING },
          },
          required: ['merchant', 'frequency'],
        },
      },
      behavioralTips: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    },
    required: ['summary', 'patterns', 'behavioralTips'],
  },
};
