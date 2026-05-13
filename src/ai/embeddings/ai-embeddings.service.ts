import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeminiService } from '../../gemini/gemini.service';
import { PrismaService } from '../../prisma/prisma.service';

const EMBED_MODEL = 'gemini-embedding-001';

export interface SimilarHit {
  id: string;
  text: string;
  source: string;
  sourceId: string | null;
  score: number; // cosine similarity 0..1
  createdAt: string;
}

/**
 * Embeddings con Gemini text-embedding-004 (768 dims).
 * Persiste en Embedding model. Búsqueda por cosine similarity en JS
 * (sin pgvector: simple y suficiente para 100s de embeddings por user).
 */
@Injectable()
export class AiEmbeddingsService {
  private readonly logger = new Logger(AiEmbeddingsService.name);
  private readonly apiKey: string;

  constructor(
    private readonly gemini: GeminiService,
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.apiKey = config.get<string>('GEMINI_API_KEY') ?? '';
  }

  /**
   * Genera el embedding de un texto vía Gemini API v1 (text-embedding-004 = 768 dims).
   * El SDK @google/generative-ai usa v1beta donde el modelo no está disponible,
   * así que llamamos a v1 directamente con fetch.
   */
  async embed(text: string): Promise<number[]> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent?key=${this.apiKey}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: `models/${EMBED_MODEL}`,
        content: { parts: [{ text }] },
      }),
    });
    if (!resp.ok) {
      const errorText = await resp.text();
      throw new Error(`Gemini embed ${resp.status}: ${errorText.slice(0, 200)}`);
    }
    const data = (await resp.json()) as { embedding: { values: number[] } };
    return data.embedding.values;
  }

  /** Genera y persiste — útil para indexar memorias/mensajes. */
  async embedAndStore(userId: string, source: string, text: string, sourceId?: string) {
    if (!text || text.trim().length === 0) return null;
    try {
      const vector = await this.embed(text);
      return this.prisma.embedding.create({
        data: { userId, source, sourceId: sourceId ?? null, text, vector, model: EMBED_MODEL },
      });
    } catch (err) {
      this.logger.warn(`Fallo al embed (no crítico): ${(err as Error).message}`);
      return null;
    }
  }

  /** Busca los N más similares al query, opcionalmente filtrando por source. */
  async findSimilar(userId: string, query: string, opts?: { source?: string; topK?: number }): Promise<SimilarHit[]> {
    const topK = opts?.topK ?? 5;
    let queryVec: number[];
    try {
      queryVec = await this.embed(query);
    } catch (err) {
      this.logger.warn(`Embed del query falló: ${(err as Error).message}`);
      return [];
    }

    const stored = await this.prisma.embedding.findMany({
      where: { userId, ...(opts?.source ? { source: opts.source } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 500, // tope de candidatos
    });

    const scored = stored
      .map((row) => ({
        id: row.id,
        text: row.text,
        source: row.source,
        sourceId: row.sourceId,
        createdAt: row.createdAt.toISOString(),
        score: cosineSimilarity(queryVec, row.vector),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return scored;
  }

  /** Backfill: indexa todas las memorias del usuario que no estén ya embebidas. */
  async backfillMemories(userId: string) {
    const memories = await this.prisma.userMemory.findMany({ where: { userId } });
    const existing = await this.prisma.embedding.findMany({
      where: { userId, source: 'memory' },
      select: { sourceId: true },
    });
    const indexed = new Set(existing.map((e) => e.sourceId));
    let added = 0;
    for (const m of memories) {
      if (indexed.has(m.id)) continue;
      const r = await this.embedAndStore(userId, 'memory', `${m.key}: ${m.value}`, m.id);
      if (r) added++;
    }
    return { totalMemories: memories.length, alreadyIndexed: indexed.size, added };
  }
}

/** Cosine similarity. Asume vectores del mismo modelo (misma dimensión). */
function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}
