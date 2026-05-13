/**
 * Catálogo de planes. Es la fuente de verdad — al iniciar el módulo se sincroniza con la DB.
 * Cuando cambies features acá, también sube el "version" (todavía no implementado, futuro).
 */

export interface PlanFeatures {
  /** -1 = ilimitado */
  messagesPerMonth: number;
  /** -1 = ilimitado */
  advisorReportsPerMonth: number;
  multimodalSupport: 'none' | 'basic' | 'full';
  groupsAllowed: number;          // -1 = ilimitado
  membersPerGroup: number;        // 0 = sin grupos
  aiInsightsEnabled: boolean;
  embeddingsEnabled: boolean;
  reportsFormats: string[];       // ['pdf','xlsx','csv']
  notificationChannels: string[]; // ['in_app','email','whatsapp','push']
  bankIntegrations: boolean;
  prioritySupport: boolean;
  whiteLabel: boolean;
  apiAccess: boolean;
  maxAccountsPerUser: number;     // -1 = ilimitado
  customCategories: boolean;
}

export interface PlanCatalogItem {
  slug: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice?: number | null;
  currency: string;
  tier: number;
  features: PlanFeatures;
  isPublic: boolean;
  badge?: string | null;
}

export const PLAN_CATALOG: PlanCatalogItem[] = [
  {
    slug: 'free',
    name: 'Free',
    description: 'Para empezar a usar Finanzas IA sin compromiso. Suficiente para probar el sistema.',
    monthlyPrice: 0,
    yearlyPrice: 0,
    currency: 'USD',
    tier: 0,
    isPublic: true,
    badge: null,
    features: {
      messagesPerMonth: 50,
      advisorReportsPerMonth: 0,
      multimodalSupport: 'basic',
      groupsAllowed: 0,
      membersPerGroup: 0,
      aiInsightsEnabled: false,
      embeddingsEnabled: false,
      reportsFormats: [],
      notificationChannels: ['in_app'],
      bankIntegrations: false,
      prioritySupport: false,
      whiteLabel: false,
      apiAccess: false,
      maxAccountsPerUser: 1,
      customCategories: false,
    },
  },
  {
    slug: 'premium',
    name: 'Premium',
    description: 'Para tu vida financiera completa: IA ilimitada, multimodal sin límites, todos los reportes.',
    monthlyPrice: 4.99,
    yearlyPrice: 49.99,
    currency: 'USD',
    tier: 1,
    isPublic: true,
    badge: 'Popular',
    features: {
      messagesPerMonth: -1,
      advisorReportsPerMonth: -1,
      multimodalSupport: 'full',
      groupsAllowed: 0,
      membersPerGroup: 0,
      aiInsightsEnabled: true,
      embeddingsEnabled: true,
      reportsFormats: ['pdf', 'xlsx', 'csv'],
      notificationChannels: ['in_app', 'whatsapp', 'email'],
      bankIntegrations: false,
      prioritySupport: false,
      whiteLabel: false,
      apiAccess: false,
      maxAccountsPerUser: 5,
      customCategories: true,
    },
  },
  {
    slug: 'family',
    name: 'Familiar',
    description: 'Premium para toda la familia: 1 grupo con hasta 6 miembros, vista consolidada y split de gastos.',
    monthlyPrice: 9.99,
    yearlyPrice: 99.99,
    currency: 'USD',
    tier: 2,
    isPublic: true,
    badge: 'Para familias',
    features: {
      messagesPerMonth: -1,
      advisorReportsPerMonth: -1,
      multimodalSupport: 'full',
      groupsAllowed: 1,
      membersPerGroup: 6,
      aiInsightsEnabled: true,
      embeddingsEnabled: true,
      reportsFormats: ['pdf', 'xlsx', 'csv'],
      notificationChannels: ['in_app', 'whatsapp', 'email', 'push'],
      bankIntegrations: false,
      prioritySupport: false,
      whiteLabel: false,
      apiAccess: false,
      maxAccountsPerUser: 10,
      customCategories: true,
    },
  },
  {
    slug: 'business',
    name: 'Business',
    description: 'Para PyMEs y freelancers: múltiples cuentas empresariales, exportaciones contables, API access, integraciones bancarias.',
    monthlyPrice: 19.99,
    yearlyPrice: 199.99,
    currency: 'USD',
    tier: 3,
    isPublic: true,
    badge: null,
    features: {
      messagesPerMonth: -1,
      advisorReportsPerMonth: -1,
      multimodalSupport: 'full',
      groupsAllowed: 3,
      membersPerGroup: 15,
      aiInsightsEnabled: true,
      embeddingsEnabled: true,
      reportsFormats: ['pdf', 'xlsx', 'csv'],
      notificationChannels: ['in_app', 'whatsapp', 'email', 'push'],
      bankIntegrations: true,
      prioritySupport: false,
      whiteLabel: false,
      apiAccess: true,
      maxAccountsPerUser: 50,
      customCategories: true,
    },
  },
  {
    slug: 'enterprise',
    name: 'Enterprise',
    description: 'Para corporaciones y multi-país: SLA, white-label, soporte dedicado, on-premise opcional.',
    monthlyPrice: 0, // Custom
    yearlyPrice: null,
    currency: 'USD',
    tier: 4,
    isPublic: false,
    badge: 'A medida',
    features: {
      messagesPerMonth: -1,
      advisorReportsPerMonth: -1,
      multimodalSupport: 'full',
      groupsAllowed: -1,
      membersPerGroup: -1,
      aiInsightsEnabled: true,
      embeddingsEnabled: true,
      reportsFormats: ['pdf', 'xlsx', 'csv'],
      notificationChannels: ['in_app', 'whatsapp', 'email', 'push'],
      bankIntegrations: true,
      prioritySupport: true,
      whiteLabel: true,
      apiAccess: true,
      maxAccountsPerUser: -1,
      customCategories: true,
    },
  },
];

export type FeatureKey = keyof PlanFeatures;
