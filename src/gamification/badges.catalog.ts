/**
 * Catálogo de badges. Cada uno tiene una condición evaluable contra el estado del usuario.
 * El catálogo es estático y vive en código (no en DB) para máxima simplicidad.
 */
export interface BadgeDefinition {
  code: string;
  name: string;
  description: string;
  icon: string;
  xpReward: number;
  /** Evalúa contra las stats agregadas del usuario. Retorna true si el badge debería desbloquearse. */
  condition: (stats: UserStats) => boolean;
}

export interface UserStats {
  totalTransactions: number;
  totalDebts: number;
  totalTrackedItems: number;
  completedTrackedItems: number;
  totalImagesProcessed: number;
  totalAudioProcessed: number;
  registrationStreakLongest: number;
  registrationStreakCurrent: number;
  savingsStreakLongest: number;
  monthsWithPositiveBalance: number;
  totalMessages: number;
  uniqueCategoriesUsed: number;
}

export const BADGE_CATALOG: BadgeDefinition[] = [
  {
    code: 'FIRST_STEP',
    name: 'Primer paso',
    description: 'Registraste tu primer movimiento financiero',
    icon: '🎯',
    xpReward: 10,
    condition: (s) => s.totalTransactions + s.totalDebts >= 1,
  },
  {
    code: 'GETTING_SERIOUS',
    name: 'Tomando ritmo',
    description: 'Registraste 10 movimientos',
    icon: '📈',
    xpReward: 25,
    condition: (s) => s.totalTransactions >= 10,
  },
  {
    code: 'FIFTY_MOVES',
    name: 'Constante',
    description: 'Registraste 50 movimientos',
    icon: '⚡',
    xpReward: 75,
    condition: (s) => s.totalTransactions >= 50,
  },
  {
    code: 'WEEK_STREAK',
    name: 'Una semana',
    description: '7 días consecutivos registrando',
    icon: '🔥',
    xpReward: 50,
    condition: (s) => s.registrationStreakLongest >= 7,
  },
  {
    code: 'MONTH_STREAK',
    name: 'Un mes completo',
    description: '30 días consecutivos registrando',
    icon: '🔥🔥',
    xpReward: 200,
    condition: (s) => s.registrationStreakLongest >= 30,
  },
  {
    code: 'OCR_MASTER',
    name: 'OCR Master',
    description: 'Procesaste 5 facturas o recibos por foto',
    icon: '📷',
    xpReward: 40,
    condition: (s) => s.totalImagesProcessed >= 5,
  },
  {
    code: 'AUDIO_FAN',
    name: 'Manos libres',
    description: 'Procesaste 5 notas de voz',
    icon: '🎤',
    xpReward: 40,
    condition: (s) => s.totalAudioProcessed >= 5,
  },
  {
    code: 'FIRST_COMMITMENT',
    name: 'Compromiso',
    description: 'Creaste tu primer item de seguimiento',
    icon: '🤝',
    xpReward: 30,
    condition: (s) => s.totalTrackedItems >= 1,
  },
  {
    code: 'PAID_OFF',
    name: 'Saldado',
    description: 'Completaste un item de seguimiento',
    icon: '🏁',
    xpReward: 100,
    condition: (s) => s.completedTrackedItems >= 1,
  },
  {
    code: 'CATEGORY_EXPLORER',
    name: 'Explorador',
    description: 'Usaste 5 categorías distintas',
    icon: '🗂️',
    xpReward: 30,
    condition: (s) => s.uniqueCategoriesUsed >= 5,
  },
  {
    code: 'POSITIVE_MONTH',
    name: 'Mes positivo',
    description: 'Cerraste un mes con balance positivo',
    icon: '💎',
    xpReward: 75,
    condition: (s) => s.monthsWithPositiveBalance >= 1,
  },
  {
    code: 'CHATTERBOX',
    name: 'Comunicativo',
    description: 'Mandaste 25 mensajes al asistente',
    icon: '💬',
    xpReward: 25,
    condition: (s) => s.totalMessages >= 25,
  },
];

/**
 * Niveles: progresión cuadrática.
 * level 1 = 0..99 XP, level 2 = 100..399, level 3 = 400..899, level 4 = 900..1599, ...
 */
export function xpToLevel(xp: number): number {
  if (xp < 0) return 1;
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

/** XP necesaria para alcanzar el nivel N */
export function levelToXp(level: number): number {
  if (level <= 1) return 0;
  return (level - 1) * (level - 1) * 100;
}

export function xpProgress(xp: number) {
  const currentLevel = xpToLevel(xp);
  const xpCurrent = levelToXp(currentLevel);
  const xpNext = levelToXp(currentLevel + 1);
  const inLevel = xp - xpCurrent;
  const span = xpNext - xpCurrent;
  return {
    level: currentLevel,
    xp,
    xpInLevel: inLevel,
    xpForNextLevel: span,
    pct: span > 0 ? Math.round((inLevel / span) * 100) : 100,
  };
}

/** XP rewards por acción en la pipeline de mensajes */
export const XP_REWARDS = {
  expense: 5,
  income: 8,
  investment: 12,
  bill_payment: 6,
  debt_owed_to_me: 8,
  debt_i_owe: 6,
  image_message: 3,
  audio_message: 3,
  tracked_item_create: 15,
  tracked_item_payment: 20,
  tracked_item_complete: 100,
  daily_first_message: 5,
} as const;
