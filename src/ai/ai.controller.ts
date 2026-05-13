import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { GeminiService } from '../gemini/gemini.service';
import { MemoryService } from '../memory/memory.service';
import { TrackedItemsService } from '../tracked-items/tracked-items.service';
import { TrackedItemSnapshot } from '../gemini/gemini.types';
import { AiContextBuilder } from './context/ai-context.builder';
import { AiEmbeddingsService } from './embeddings/ai-embeddings.service';
import { PROMPT_CATALOG, promptMetadata } from './prompts';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';

class InterpretBody {
  @IsString() @MinLength(1) @MaxLength(1000) text!: string;
  @IsOptional() @IsString() context?: string;
}

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(
    private readonly gemini: GeminiService,
    private readonly memory: MemoryService,
    private readonly trackedItems: TrackedItemsService,
    private readonly contextBuilder: AiContextBuilder,
    private readonly embeddings: AiEmbeddingsService,
  ) {}

  // ---------- catálogo de prompts (admin only) ----------

  @Get('prompts')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Lista los prompts registrados con metadata (solo ADMIN)' })
  listPrompts() {
    return PROMPT_CATALOG.map(promptMetadata);
  }

  // ---------- contexto del user para inspección ----------

  @Get('context')
  @ApiOperation({ summary: 'Devuelve el contexto IA del usuario actual (memorias, items activos, recientes)' })
  async context(@CurrentUser('id') userId: string) {
    return this.contextBuilder.build(userId);
  }

  // ---------- embeddings ----------

  @Get('similar')
  @ApiOperation({ summary: 'Búsqueda semántica en las memorias del usuario (text-embedding-004)' })
  async similar(
    @CurrentUser('id') userId: string,
    @Query('q') q: string,
    @Query('source') source?: string,
    @Query('topK') topK?: string,
  ) {
    const hits = await this.embeddings.findSimilar(userId, q, {
      source: source || 'memory',
      topK: topK ? Math.min(20, parseInt(topK, 10)) : 5,
    });
    return { query: q, hits };
  }

  @Post('embed-memories')
  @ApiOperation({ summary: 'Indexa (backfill) todas las memorias del usuario para búsqueda semántica' })
  async backfillMemories(@CurrentUser('id') userId: string) {
    return this.embeddings.backfillMemories(userId);
  }

  /**
   * Preview: interpreta texto con Gemini sin persistir.
   * Útil para debuggear el prompt o ver qué extrae la IA sin afectar la DB.
   */
  @Post('interpret')
  @ApiOperation({ summary: 'Preview de interpretación IA sin persistir transacción' })
  async interpret(@CurrentUser('id') userId: string, @Body() body: InterpretBody) {
    const [memories, items] = await Promise.all([
      this.memory.list(userId),
      this.trackedItems.activeItems(userId),
    ]);
    const trackedItems: TrackedItemSnapshot[] = items.map((i) => {
      const s = this.trackedItems.serialize(i);
      return {
        id: s.id,
        name: s.name,
        kind: s.kind,
        totalAmount: s.totalAmount,
        paidAmount: s.paidAmount,
        remaining: s.remaining,
        paidInstallments: s.paidInstallments,
        totalInstallments: s.totalInstallments,
      };
    });
    const event = await this.gemini.interpret({ text: body.text, memories, trackedItems });
    return { preview: true, event };
  }

  /**
   * Debug: extrae hechos perdurables del texto.
   * No persiste. Útil para validar lo que la IA recordaría.
   */
  @Post('extract-memory')
  @ApiOperation({ summary: 'Debug — extrae hechos perdurables sin persistir' })
  async extractMemory(@CurrentUser('id') userId: string, @Body() body: InterpretBody) {
    const memories = await this.memory.list(userId);
    const result = await this.gemini.extractMemoryFacts(body.text, memories);
    return { preview: true, ...result };
  }
}
