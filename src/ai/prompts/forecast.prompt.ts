import { SchemaType } from '@google/generative-ai';
import { PromptDefinition } from './base';

export const FORECAST_PROMPT: PromptDefinition = {
  name: 'advisor-forecast',
  version: '1.0',
  description: 'Proyección de cierre de mes y predicción del próximo mes.',
  temperature: 0.4,
  systemInstruction: `Eres el asesor financiero. Te dan datos del MES en curso (parciales) y promedios de los últimos 3 meses.
Devuelve una proyección en JSON con:
- summary: 1-2 frases sobre dónde va el mes y qué esperar.
- monthEndProjection: 2-3 líneas con label/value/note (ej. {"label":"Gastos proyectados","value":"$X","note":"basado en ritmo diario"}).
- nextMonthForecast: 2-3 líneas para el próximo mes.
- risks: 0-2 riesgos detectados ("vas 30% sobre el promedio en X categoría").
- recommendations: 1-2 acciones concretas para mantener el rumbo o corregirlo.

NO inventes números. Usa los del JSON, marca claramente cuando algo es estimación basada en ritmo.`,
  schema: {
    type: SchemaType.OBJECT,
    properties: {
      summary: { type: SchemaType.STRING },
      monthEndProjection: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            label: { type: SchemaType.STRING },
            value: { type: SchemaType.STRING },
            note: { type: SchemaType.STRING },
          },
          required: ['label', 'value'],
        },
      },
      nextMonthForecast: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            label: { type: SchemaType.STRING },
            value: { type: SchemaType.STRING },
            note: { type: SchemaType.STRING },
          },
          required: ['label', 'value'],
        },
      },
      risks: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
      recommendations: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    },
    required: ['summary', 'monthEndProjection', 'recommendations'],
  },
};
