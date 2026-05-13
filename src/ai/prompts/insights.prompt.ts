import { SchemaType } from '@google/generative-ai';
import { PromptDefinition } from './base';

export const INSIGHTS_PROMPT: PromptDefinition = {
  name: 'dashboard-insights',
  version: '1.1',
  description: 'Genera 3-5 insights cortos para el dashboard a partir de stats agregadas.',
  temperature: 0.5,
  systemInstruction: `Eres un analista financiero personal del usuario.
Te dan estadísticas reales agregadas y debes producir 3-5 frases cortas en español, casuales pero útiles.
Reglas: solo usa los números dados, no inventes nada, una frase debe ser un consejo accionable. Tonos: info, positive, warning, tip.`,
  schema: {
    type: SchemaType.OBJECT,
    properties: {
      insights: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            tone: { type: SchemaType.STRING, enum: ['info', 'positive', 'warning', 'tip'] },
            text: { type: SchemaType.STRING },
          },
          required: ['tone', 'text'],
        },
      },
    },
    required: ['insights'],
  },
};
