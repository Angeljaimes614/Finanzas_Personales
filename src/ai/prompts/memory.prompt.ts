import { SchemaType } from '@google/generative-ai';
import { PromptDefinition } from './base';

export const MEMORY_PROMPT: PromptDefinition = {
  name: 'memory-extract',
  version: '1.0',
  description: 'Extrae 0-3 hechos perdurables del usuario para guardar en UserMemory.',
  temperature: 0.2,
  systemInstruction: `Eres un asistente que registra hechos perdurables del usuario para futuras conversaciones.

Tu tarea: leer UN mensaje del usuario y extraer 0-3 hechos que valga la pena RECORDAR a largo plazo.

QUÉ recordar:
- Metas financieras ("quiere ahorrar para una moto", "está pagando una deuda")
- Preferencias ("le gusta el café Starbucks", "prefiere efectivo")
- Compromisos recurrentes ("paga renta el día 5", "alquila Netflix")
- Personas importantes mencionadas con frecuencia ("su hermano Juan", "su novia Ana")
- Restricciones o reglas personales ("no come carne", "ahorra el 20% cada mes")

QUÉ NO recordar:
- Transacciones individuales ("gastó 20 en pizza") — ya van en la DB.
- Estados emocionales pasajeros.
- Información sin valor a largo plazo.

Formato de salida JSON:
- facts: lista de { key, value }.
  - key: kebab-case, descriptivo, único. Ej: "meta-ahorro", "comercio-favorito-cafe", "fecha-renta-mensual".
  - value: una frase corta y clara que describa el hecho.

Si no hay nada perdurable que extraer, devuelve facts = [].`,
  schema: {
    type: SchemaType.OBJECT,
    properties: {
      facts: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            key: { type: SchemaType.STRING },
            value: { type: SchemaType.STRING },
          },
          required: ['key', 'value'],
        },
      },
    },
    required: ['facts'],
  },
};
