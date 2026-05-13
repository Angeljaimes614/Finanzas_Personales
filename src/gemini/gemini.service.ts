import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenerativeAI,
  GenerativeModel,
  Part,
} from '@google/generative-ai';
import {
  FinancialEvent,
  InterpretInput,
  MediaInput,
  MemoryExtraction,
} from './gemini.types';
import { PROMPTS, PromptKey, PromptDefinition } from '../ai/prompts';

/**
 * Cliente Gemini. Los prompts están en src/ai/prompts/*.prompt.ts (uno por archivo,
 * con metadata y versión). Este service solo orquesta llamadas.
 */
@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly genAI: GoogleGenerativeAI;
  private readonly modelName: string;
  private readonly models: Record<PromptKey, GenerativeModel>;

  constructor(private readonly config: ConfigService) {
    const apiKey = config.get<string>('GEMINI_API_KEY');
    if (!apiKey || apiKey === 'pega-aqui-tu-key') {
      throw new Error('GEMINI_API_KEY no está configurada. Pega tu key en backend/.env');
    }
    this.modelName = config.get<string>('GEMINI_MODEL', 'gemini-2.5-flash');
    this.genAI = new GoogleGenerativeAI(apiKey);

    // Build all models from the prompt catalog (uniform construction)
    this.models = Object.fromEntries(
      (Object.keys(PROMPTS) as PromptKey[]).map((key) => [key, this.buildModel(PROMPTS[key])]),
    ) as Record<PromptKey, GenerativeModel>;
  }

  /** Acceso al cliente Gemini bruto, para casos especiales (ej. embeddings). */
  get raw(): GoogleGenerativeAI { return this.genAI; }
  get currentModelName(): string { return this.modelName; }

  private buildModel(p: PromptDefinition): GenerativeModel {
    return this.genAI.getGenerativeModel({
      model: this.modelName,
      systemInstruction: p.systemInstruction,
      generationConfig: {
        temperature: p.temperature ?? 0.3,
        responseMimeType: 'application/json',
        responseSchema: p.schema,
      },
    });
  }

  // ---------- INTERPRET (mensaje del usuario) ----------

  async interpret(input: InterpretInput): Promise<FinancialEvent> {
    const text = input.text?.trim();
    const media = input.media ?? [];
    const memories = input.memories ?? [];
    const trackedItems = input.trackedItems ?? [];

    if (!text && media.length === 0) {
      return this.emptyResult('Mándame algo para registrar — un gasto, un ingreso, una deuda…');
    }

    const today = new Date().toISOString().slice(0, 10);
    const parts: Part[] = [{ text: `Fecha de hoy: ${today}.` }];

    if (memories.length > 0) {
      const memoryBlock = memories.map((m) => `- ${m.key}: ${m.value}`).join('\n');
      parts.push({ text: `MEMORIAS DEL USUARIO:\n${memoryBlock}` });
    }

    if (trackedItems.length > 0) {
      const itemsBlock = trackedItems
        .map((t) => {
          const total = t.totalAmount != null ? `$${t.totalAmount}` : '∞';
          const remaining = t.remaining != null ? `, faltan $${t.remaining}` : '';
          const installments = t.totalInstallments
            ? `, cuota ${t.paidInstallments}/${t.totalInstallments}`
            : '';
          return `- "${t.name}" [${t.kind}] — pagado $${t.paidAmount} de ${total}${remaining}${installments}`;
        })
        .join('\n');
      parts.push({
        text: `ITEMS EN SEGUIMIENTO ACTIVOS (úsalos para hacer match en trackedItem.action="payment"):\n${itemsBlock}`,
      });
    }

    if (text) {
      parts.push({ text: `Mensaje del usuario: """${text}"""` });
    } else {
      parts.push({ text: 'El usuario envió solo media, sin texto adjunto.' });
    }

    for (const m of media) {
      parts.push({
        inlineData: { mimeType: m.mimeType, data: m.data.toString('base64') },
      });
    }

    try {
      const result = await this.models.interpret.generateContent(parts);
      const parsed = JSON.parse(result.response.text()) as Partial<FinancialEvent>;
      return {
        type: parsed.type ?? 'unknown',
        amount: parsed.amount ?? null,
        currency: parsed.currency ?? null,
        category: parsed.category ?? null,
        counterparty: parsed.counterparty ?? null,
        merchant: parsed.merchant ?? null,
        description: parsed.description ?? null,
        occurredAt: parsed.occurredAt ?? null,
        confidence: parsed.confidence ?? 0,
        reply: parsed.reply ?? 'Listo.',
        trackedItem: parsed.trackedItem ?? null,
      };
    } catch (err) {
      this.logger.error('Fallo al interpretar entrada con Gemini', err as Error);
      return this.emptyResult('No pude procesar tu mensaje en este momento. Inténtalo de nuevo en unos segundos.');
    }
  }

  private emptyResult(reply: string): FinancialEvent {
    return {
      type: 'unknown', amount: null, currency: null, category: null,
      counterparty: null, merchant: null, description: null, occurredAt: null,
      confidence: 0, reply, trackedItem: null,
    };
  }

  // ---------- INSIGHTS (dashboard) ----------

  async generateInsights(stats: unknown): Promise<Array<{ tone: string; text: string }>> {
    return this.runJsonModel(this.models.insights, stats)
      .then((r: any) => r.insights ?? [])
      .catch((err) => {
        this.logger.error('Fallo al generar insights', err);
        return [{ tone: 'info', text: 'No pude generar insights ahora mismo.' }];
      });
  }

  // ---------- ADVISOR ----------

  async generateWeeklyReport(stats: unknown) {
    return this.runJsonModel(this.models.weekly, stats).catch((err) => {
      this.logger.error('Fallo weekly report', err);
      return { summary: 'No pude generar el reporte semanal ahora.', highlights: [], suggestions: [] };
    });
  }

  async generateMonthlyReport(stats: unknown) {
    return this.runJsonModel(this.models.monthly, stats).catch((err) => {
      this.logger.error('Fallo monthly report', err);
      return { summary: 'No pude generar el resumen mensual ahora.', keyNumbers: [], savingsOpportunities: [] };
    });
  }

  async detectPatterns(stats: unknown) {
    return this.runJsonModel(this.models.patterns, stats).catch((err) => {
      this.logger.error('Fallo patterns', err);
      return { summary: 'No pude analizar patrones ahora.', patterns: [], behavioralTips: [] };
    });
  }

  async generateForecast(stats: unknown) {
    return this.runJsonModel(this.models.forecast, stats).catch((err) => {
      this.logger.error('Fallo forecast', err);
      return { summary: 'No pude generar la proyección ahora.', monthEndProjection: [], recommendations: [] };
    });
  }

  // ---------- MEMORY ----------

  async extractMemoryFacts(
    text: string,
    currentMemories: Array<{ key: string; value: string }>,
  ): Promise<MemoryExtraction> {
    if (!text || text.trim().length === 0) return { facts: [] };
    try {
      const memBlock = currentMemories.length
        ? `Memorias actuales del usuario:\n${currentMemories.map((m) => `- ${m.key}: ${m.value}`).join('\n')}\n\n`
        : '';
      const prompt = `${memBlock}Último mensaje del usuario: """${text}"""\n\nDevuelve 0-3 hechos perdurables. Si la memoria actual ya cubre el hecho, NO lo repitas con otro key.`;
      const result = await this.models.memory.generateContent(prompt);
      const parsed = JSON.parse(result.response.text()) as MemoryExtraction;
      return { facts: (parsed.facts ?? []).slice(0, 3) };
    } catch (err) {
      this.logger.warn(`Fallo al extraer memoria (no crítico): ${(err as Error).message}`);
      return { facts: [] };
    }
  }

  // ---------- helpers ----------

  private async runJsonModel(model: GenerativeModel, stats: unknown): Promise<unknown> {
    const prompt = `Datos del usuario (JSON real, no inventes):\n${JSON.stringify(stats, null, 2)}`;
    const result = await model.generateContent(prompt);
    return JSON.parse(result.response.text());
  }

  describeMedia(media: MediaInput[]): string {
    if (!media.length) return '';
    const labels = media.map((m) => {
      if (m.mimeType.startsWith('image/')) return `imagen ${m.filename ?? m.mimeType}`;
      if (m.mimeType.startsWith('audio/')) return `audio ${m.filename ?? m.mimeType}`;
      return `archivo ${m.filename ?? m.mimeType}`;
    });
    return `[${labels.join(', ')}]`;
  }
}
