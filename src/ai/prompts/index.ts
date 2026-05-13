/**
 * Catálogo central de todos los prompts.
 * Esto permite:
 *   - GeminiService los importa por slug, sin tener prompts inline.
 *   - Endpoint /ai/prompts (admin) lista metadata.
 *   - A/B testing: cambiar version y dejar el viejo para comparar.
 */
import { PromptDefinition } from './base';
import { INTERPRET_PROMPT } from './interpret.prompt';
import { INSIGHTS_PROMPT } from './insights.prompt';
import { WEEKLY_PROMPT } from './weekly.prompt';
import { MONTHLY_PROMPT } from './monthly.prompt';
import { PATTERNS_PROMPT } from './patterns.prompt';
import { FORECAST_PROMPT } from './forecast.prompt';
import { MEMORY_PROMPT } from './memory.prompt';

export const PROMPTS = {
  interpret: INTERPRET_PROMPT,
  insights: INSIGHTS_PROMPT,
  weekly: WEEKLY_PROMPT,
  monthly: MONTHLY_PROMPT,
  patterns: PATTERNS_PROMPT,
  forecast: FORECAST_PROMPT,
  memory: MEMORY_PROMPT,
} as const;

export type PromptKey = keyof typeof PROMPTS;

export const PROMPT_CATALOG: PromptDefinition[] = Object.values(PROMPTS);

export { PromptDefinition, promptMetadata } from './base';
