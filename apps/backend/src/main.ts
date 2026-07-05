import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { raw } from 'express';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { JsonLogger } from './common/logging/json-logger.service.js';
import { RequestLoggingInterceptor } from './common/logging/request-logging.interceptor.js';

const MAX_CHUNK_UPLOAD_BYTES = 20 * 1024 * 1024;

async function bootstrap(): Promise<void> {
  const logger = new JsonLogger();
  const app = await NestFactory.create(AppModule, { cors: false, logger });
  app.use(helmet());
  app.use(
    '/videos/:id/chunks/:index',
    raw({ type: '*/*', limit: MAX_CHUNK_UPLOAD_BYTES }),
  );
  const frontendUrl = process.env['FRONTEND_URL'];
  app.enableCors({
    origin: frontendUrl === undefined ? false : frontendUrl,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new RequestLoggingInterceptor());

  const port = Number(process.env['PORT'] ?? '4000');

  if (process.env['NODE_ENV'] !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('FrameCut API')
      .setDescription('FrameCut backend API')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('/api/docs', app, document);
  }

  await app.listen(port);
}

bootstrap().catch((error: Error) => {
  console.error(error);
  process.exitCode = 1;
});