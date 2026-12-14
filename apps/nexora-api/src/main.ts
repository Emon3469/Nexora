import { NestFactory } from '@nestjs/core';
import { ValidationPipe, type CorsOptionsDelegate } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { Request } from 'express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { ObserveInstrument } from './observe';
import { getDashboardOrigins, isPublicProjectPath } from './common/cors';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  app.enableShutdownHooks();
  app.useWebSocketAdapter(new IoAdapter(app));
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const dashboardOrigins = getDashboardOrigins();
  const corsDelegate: CorsOptionsDelegate<Request> = (req, callback) => {
    if (isPublicProjectPath(req.originalUrl ?? req.url)) {
      callback(null, { origin: true, credentials: false });
      return;
    }
    callback(null, { origin: dashboardOrigins, credentials: true });
  };
  app.enableCors(corsDelegate);

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`API is running on: http://localhost:${port}/api`);
}
void bootstrap();
