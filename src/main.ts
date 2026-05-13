import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Logger as PinoLogger } from 'nestjs-pino';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });

  // Sustituye el Logger por defecto por pino — JSON estructurado y request IDs.
  app.useLogger(app.get(PinoLogger));

  // Headers seguros. CSP desactivado porque cargamos JS inline en las páginas estáticas
  // de pruebas; en producción habría que ajustarlo.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Sirve el chat / dashboard / advisor / admin desde backend/public/
  app.useStaticAssets(join(__dirname, '..', 'public'));

  // OpenAPI / Swagger en /api/docs
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Finanzas IA API')
    .setDescription(
      'Asistente financiero inteligente vía WhatsApp + app. ' +
      'Auth: usa POST /auth/dev-login para obtener un access token (entorno dev), o /auth/login con email/password.',
    )
    .setVersion('0.1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', name: 'Authorization' }, 'bearer')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true, docExpansion: 'none' },
  });

  // Graceful shutdown: NestJS dispara onModuleDestroy en services al recibir SIGTERM/SIGINT.
  app.enableShutdownHooks();

  const config = app.get(ConfigService);
  const port = config.get<number>('PORT', 3001);

  await app.listen(port);
  Logger.log(`Finanzas IA backend escuchando en http://localhost:${port}`, 'Bootstrap');
  Logger.log(`Chat de pruebas en http://localhost:${port}/`, 'Bootstrap');
  Logger.log(`Panel admin en http://localhost:${port}/admin.html`, 'Bootstrap');
  Logger.log(`API docs (Swagger) en http://localhost:${port}/api/docs`, 'Bootstrap');
}

bootstrap();
