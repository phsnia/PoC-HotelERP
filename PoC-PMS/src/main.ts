import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  app.setGlobalPrefix('api/v1', { exclude: ['/health'] });

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('PMS API')
    .setDescription('Property Management System — Long Hậu')
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);

  // Expose raw OpenAPI JSON for Scalar to consume
  SwaggerModule.setup('api/docs-json', app, document, { jsonDocumentUrl: 'api/docs-json' });

  app.use('/api/docs', apiReference({ spec: { content: document } }));

  await app.listen(process.env.PORT ?? 3000);
  console.log(`Server running on http://localhost:${process.env.PORT ?? 3000}`);
  console.log(`API docs: http://localhost:${process.env.PORT ?? 3000}/api/docs`);
}
await bootstrap();
