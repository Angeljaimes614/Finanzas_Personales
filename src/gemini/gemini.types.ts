/**
 * Tipos de evento que el intérprete puede extraer de un mensaje del usuario.
 * Mantener alineado con el responseSchema en gemini.service.ts.
 */
export type FinancialEventType =
  | 'expense'
  | 'income'
  | 'investment'
  | 'bill_payment'
  | 'debt_owed_to_me'
  | 'debt_i_owe'
  | 'vague'
  | 'unknown';

export type TrackedItemAction = 'create' | 'payment' | 'complete' | 'none';
export type TrackedItemKindLite =
  | 'installment_purchase'
  | 'loan'
  | 'savings_goal'
  | 'subscription';

export interface TrackedItemHint {
  action: TrackedItemAction;
  /** Nombre del item — para matching con items existentes o crear uno nuevo */
  name: string | null;
  /** Solo cuando action = "create" o "payment" si hay match parcial */
  itemId?: string | null;
  /** Solo cuando action = "create" */
  kind?: TrackedItemKindLite | null;
  totalAmount?: number | null;
  totalInstallments?: number | null;
  installmentAmount?: number | null;
}

export interface FinancialEvent {
  type: FinancialEventType;
  amount: number | null;
  currency: string | null;
  category: string | null;
  counterparty: string | null;
  merchant: string | null;
  description: string | null;
  occurredAt: string | null; // ISO 8601 — null = "ahora"
  confidence: number;        // 0..1
  reply: string;             // respuesta natural en español
  trackedItem?: TrackedItemHint | null;
}

export interface MediaInput {
  mimeType: string;
  data: Buffer;
  /** nombre original del archivo, sólo para logs */
  filename?: string;
}

export interface TrackedItemSnapshot {
  id: string;
  name: string;
  kind: string;
  totalAmount: number | null;
  paidAmount: number;
  remaining: number | null;
  paidInstallments: number;
  totalInstallments: number | null;
}

export interface InterpretInput {
  text?: string;
  media?: MediaInput[];
  memories?: Array<{ key: string; value: string }>;
  trackedItems?: TrackedItemSnapshot[];
}

export interface MemoryExtraction {
  facts: Array<{ key: string; value: string }>;
}
