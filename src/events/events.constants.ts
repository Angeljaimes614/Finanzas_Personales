/**
 * Constantes de eventos del dominio.
 * Usar siempre estas constantes — nunca strings sueltos al emit/on.
 */
export const EVT = {
  TX_CREATED: 'transaction.created',
  DEBT_CREATED: 'debt.created',
  TRACKED_ITEM_CREATED: 'tracked-item.created',
  TRACKED_ITEM_PAYMENT: 'tracked-item.payment',
  TRACKED_ITEM_COMPLETED: 'tracked-item.completed',

  AUTH_LOGIN: 'auth.login',
  AUTH_REGISTER: 'auth.register',
  AUTH_LOGOUT: 'auth.logout',

  CACHE_INVALIDATE: 'cache.invalidate',
} as const;

export interface TxCreatedPayload {
  userId: string;
  transactionId: string;
  kind: string;
  amount: number;
  source: string;
  groupId?: string | null;
}

export interface DebtCreatedPayload {
  userId: string;
  debtId: string;
  direction: string;
  amount: number;
  counterparty: string;
}

export interface TrackedItemPayload {
  userId: string;
  itemId: string;
  name: string;
  kind: string;
  status?: string;
}
