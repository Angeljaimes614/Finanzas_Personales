import { SchemaType } from '@google/generative-ai';
import { PromptDefinition } from './base';

export const WEEKLY_PROMPT: PromptDefinition = {
  name: 'advisor-weekly',
  version: '1.0',
  description: 'Análisis semanal con malos hábitos y sugerencias accionables.',
  temperature: 0.4,
  systemInstruction: `Eres el asesor financiero del usuario. Te dan estadísticas estructuradas de la SEMANA actual y la anterior.
Tu trabajo es producir un análisis semanal en JSON estructurado con:
- summary: 1-2 frases que resuman la semana en español natural.
- highlights: 2-4 bullets con números reales (categorías, comparaciones, totales).
- badHabits: 0-3 malos hábitos detectados (gastos repetidos, fugas, picos). Cada uno con la categoría/comercio y el monto.
- suggestions: 1-3 sugerencias accionables y cuantificadas (ej. "Si recortas X 30%, ahorras $Y a la semana").

NO inventes datos. Solo usa lo que ves en el JSON. Si la semana es muy temprana o sin datos, dilo directamente.`,
  schema: {
    type: SchemaType.OBJECT,
    properties: {
      summary: { type: SchemaType.STRING },
      highlights: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
      badHabits: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            label: { type: SchemaType.STRING },
            amount: { type: SchemaType.NUMBER },
            note: { type: SchemaType.STRING },
          },
          required: ['label', 'note'],
        },
      },
      suggestions: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    },
    required: ['summary', 'highlights', 'suggestions'],
  },
};
