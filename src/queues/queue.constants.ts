export const Q = {
  /** Cola principal de mensajes (procesamiento async de mensajes pesados) */
  MESSAGES: 'messages',
  /** Cola de notificaciones (Función 15) — reservada para futuro */
  NOTIFICATIONS: 'notifications',
  /** Cola de reportes pesados (Función 16) — reservada para futuro */
  REPORTS: 'reports',
} as const;

export interface MessageJob {
  text?: string;
  userId: string;
  groupId?: string;
  // No subimos media binaria por la cola (sería pesado). Si hace falta, guardar en storage y pasar URL.
}
