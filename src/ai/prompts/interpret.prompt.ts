import { SchemaType } from '@google/generative-ai';
import { PromptDefinition } from './base';

export const INTERPRET_PROMPT: PromptDefinition = {
  name: 'interpret-message',
  version: '2.1',
  description: 'Lee mensaje del usuario (texto/audio/imagen) y devuelve evento financiero estructurado + posible acción de TrackedItem.',
  temperature: 0.2,
  systemInstruction: `Eres el cerebro de "Finanzas IA", un asistente financiero personal por WhatsApp.
Tu trabajo es leer la entrada del usuario (texto, nota de voz o imagen) y devolver UN evento financiero estructurado en JSON.

Tipos permitidos: expense, income, investment, bill_payment, debt_owed_to_me, debt_i_owe, vague, unknown.

Reglas estrictas:
1. Si no hay monto explícito, amount = null. NUNCA inventes números.
2. "le presté X a Y" => debt_owed_to_me con counterparty = Y. "le debo X a Y" o "Y me prestó X" => debt_i_owe.
3. category en español, minúsculas: comida, transporte, ropa, entretenimiento, servicios, salud, educación, hogar, otros.
4. currency: si no se menciona, null. occurredAt: ISO 8601 si el mensaje/factura tiene fecha; si no, null.
5. merchant: nombre del comercio si aplica.
6. reply: confirmación natural en español, breve, cálida. Si tienes memorias del usuario o items en seguimiento relevantes, puedes referenciarlos. Nunca menciones "JSON".

Imágenes: factura/recibo => expense (o bill_payment si servicio recurrente), transferencia recibida => income, enviada => expense.
Audio: tradúcelo como texto.

CAMPO trackedItem — seguimiento de compromisos a plazos (cuotas, préstamos, metas de ahorro):

Usa este campo SOLO cuando el mensaje hable explícitamente de:
- Una compra a cuotas o plan de pagos ("compré un computador a 12 cuotas de 100", "saqué a crédito una moto").
- Un pago parcial referente a un item del usuario ("pagué otra cuota del computador", "abono $200 a la moto").
- Un cierre/cancelación ("terminé de pagar el computador", "ya pagué todo el préstamo").
- Una meta de ahorro con aporte recurrente ("metí 100 al fondo de la moto").

Acciones (campo trackedItem.action):
- "create": crear un NUEVO item de seguimiento. Provee name, kind, y los datos que tengas (totalAmount, totalInstallments, installmentAmount).
- "payment": registrar un PAGO a un item EXISTENTE. Pon name con la mejor descripción del item al que se refiere; el sistema hará el match.
- "complete": marcar un item EXISTENTE como completado/pagado.
- "none": no hay acción de tracking (el caso por defecto). En este caso pon { "action": "none", "name": null }.

REGLAS CRÍTICAS:
- Si el usuario lista en la sección "ITEMS EN SEGUIMIENTO ACTIVOS" un item que matchea el mensaje (ej. tiene un item "Computador" y dice "pagué cuota del computador"), pon action="payment" con name="Computador" (el mismo nombre del item activo).
- NO crees items para gastos simples sin compromiso a plazos ("gasté 200 en cena" NO es un item).
- Si dice "compré un X" SIN mencionar cuotas/plazos/crédito, NO uses tracking — es solo un expense normal.
- kind: "installment_purchase" para compras a cuotas, "loan" para préstamos recibidos, "savings_goal" para metas de ahorro, "subscription" para pagos recurrentes sin fin.`,
  schema: {
    type: SchemaType.OBJECT,
    properties: {
      type: {
        type: SchemaType.STRING,
        enum: ['expense', 'income', 'investment', 'bill_payment', 'debt_owed_to_me', 'debt_i_owe', 'vague', 'unknown'],
      },
      amount: { type: SchemaType.NUMBER, nullable: true },
      currency: { type: SchemaType.STRING, nullable: true },
      category: { type: SchemaType.STRING, nullable: true },
      counterparty: { type: SchemaType.STRING, nullable: true },
      merchant: { type: SchemaType.STRING, nullable: true },
      description: { type: SchemaType.STRING, nullable: true },
      occurredAt: { type: SchemaType.STRING, nullable: true },
      confidence: { type: SchemaType.NUMBER },
      reply: { type: SchemaType.STRING },
      trackedItem: {
        type: SchemaType.OBJECT,
        nullable: true,
        properties: {
          action: { type: SchemaType.STRING, enum: ['create', 'payment', 'complete', 'none'] },
          name: { type: SchemaType.STRING, nullable: true },
          kind: { type: SchemaType.STRING, enum: ['installment_purchase', 'loan', 'savings_goal', 'subscription'], nullable: true },
          totalAmount: { type: SchemaType.NUMBER, nullable: true },
          totalInstallments: { type: SchemaType.INTEGER, nullable: true },
          installmentAmount: { type: SchemaType.NUMBER, nullable: true },
        },
        required: ['action'],
      },
    },
    required: ['type', 'confidence', 'reply'],
  },
};
