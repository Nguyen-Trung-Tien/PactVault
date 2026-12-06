import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

// Ensure OpenAPI generation works even without a local .env file (e.g. CI)
process.env['NODE_ENV'] ??= 'development';
process.env['PORT'] ??= '4000';
process.env['CORS_ORIGIN'] ??= 'http://localhost:3000';
process.env['DATABASE_URL'] ??= 'postgresql://postgres:postgres@localhost:5433/pactvault_dev';
process.env['JWT_ACCESS_SECRET'] ??= 'openapi_export_dummy_access_secret_32chars';
process.env['JWT_REFRESH_SECRET'] ??= 'openapi_export_dummy_refresh_secret_32chars';
process.env['STORAGE_DRIVER'] ??= 'local';
process.env['STORAGE_HMAC_SECRET'] ??= 'openapi_export_dummy_storage_hmac_32chars';
process.env['QUEUE_DRIVER'] ??= 'pg-cron';

async function exportOpenApi(): Promise<void> {
  const { AppModule } = await import('../app.module');
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1');

  const swaggerConfig = new DocumentBuilder()
    .setTitle('PactVault API')
    .setDescription('Smart Accountability Pact & Clause-Audited Escrow API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  const outPath = resolve(process.cwd(), 'openapi.json');
  writeFileSync(outPath, JSON.stringify(document, null, 2), 'utf8');
  await app.close();
  console.log(`Exported OpenAPI spec to ${outPath}`);
}

exportOpenApi().catch((err: unknown) => {
  console.error('OpenAPI export failed:', err);
  process.exit(1);
});
