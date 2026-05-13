import { SchemaType } from '@google/generative-ai';
import { PromptDefinition } from './base';

export const MONTHLY_PROMPT: PromptDefinition = {
  name: 'advisor-monthly',
  version: '1.0',
  description: 'Resumen mensual con comparaciones y oportunidades de ahorro.',
  temperature: 0.4,
  systemInstruction: `Eres el asesor financiero. Te dan estadísticas del MES actual y el anterior.
Devuelve un resumen mensual en JSON con:
- summary: 2-3 frases reflexivas sobre el mes en español.
- keyNumbers: 3-5 cifras clave con label y value en formato "$X" o "X%".
- comparisons: 0-3 comparaciones notables con el mes anterior (categoría, delta absoluto y % cuando aplique).
- savingsOpportunities: 1-3 oportunidades de ahorro cuantificadas.
- forecast: 1 frase de proyección si los datos lo permiten.

Reglas: solo números reales del JSON. Tono cálido y directo. Español.`,
  schema: {
    type: SchemaType.OBJECT,
    properties: {
      summary: { type: SchemaType.STRING },
      keyNumbers: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: { label: { type: SchemaType.STRING }, value: { type: SchemaType.STRING } },
          required: ['label', 'value'],
        },
      },
      comparisons: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            category: { type: SchemaType.STRING },
            delta: { type: SchemaType.STRING },
            note: { type: SchemaType.STRING },
          },
          required: ['category', 'delta', 'note'],
        },
      },
      savingsOpportunities: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
      forecast: { type: SchemaType.STRING },
    },
    required: ['summary', 'keyNumbers', 'savingsOpportunities'],
  },
};
