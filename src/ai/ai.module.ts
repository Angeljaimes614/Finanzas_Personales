import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { GeminiModule } from '../gemini/gemini.module';
import { AiContextBuilder } from './context/ai-context.builder';
import { AiEmbeddingsService } from './embeddings/ai-embeddings.service';

@Module({
  imports: [GeminiModule],
  controllers: [AiController],
  providers: [AiContextBuilder, AiEmbeddingsService],
  exports: [AiContextBuilder, AiEmbeddingsService],
})
export class AiModule {}
