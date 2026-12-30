import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import compression from 'compression';
import helmet from 'helmet';
import { json, urlencoded } from 'express';

import { AppModule } from './app.module.js';
import { languageMiddleware } from './i18n/language.middleware.js';

async function bootstrap() {
  // في الإنتاج: سر التوقيع قصير أو افتراضي = تزوير توكنات. نوقف التشغيل بدل أن نعمل بإعداد غير آمن.
  if (process.env.NODE_ENV === 'production' && (process.env.JWT_SECRET ?? '').length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }

  const app =
    await NestFactory.create(
      AppModule,
      { bodyParser: false },
    );

  // خلف nginx على الخادم نفسه: نثق بترويسة X-Forwarded-For من وسيط واحد فقط ليظهر عنوان المستخدم الحقيقي (للحدّ من الطلبات).
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  // ترويسات الأمان الافتراضية. الـ API يرجع JSON وملفات فقط، فنمنع تضمينه وتفسير محتواه كصفحة.
  app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: { maxAge: 31536000, includeSubDomains: true },
    referrerPolicy: { policy: 'no-referrer' },
  }));
  // ضغط الردود النصية (JSON) فتصل أسرع؛ الصور والملفات المضغوطة أصلًا تُترك كما هي
  app.use(languageMiddleware);
  app.use(compression());
  app.use(json({ limit: '512kb' }));
  app.use(urlencoded({ limit: '512kb', extended: true }));

  const allowedOrigins = new Set([
    'http://localhost:5173',
    'https://almaali-web.onrender.com',
    'https://uni.novanoai.online',
    ...(process.env.CORS_ORIGINS ?? '').split(','),
  ].map((origin) => origin.trim()).filter(Boolean));

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (
        error: Error | null,
        allow?: boolean,
      ) => void,
    ) => {
      if (
        !origin ||
        allowedOrigins.has(
          origin,
        )
      ) {
        callback(null, true);
        return;
      }

      callback(
        new Error(
          'Origin is not allowed by CORS',
        ),
      );
    },

    credentials: true,
    // المتصفح يستأذن قبل كل طلب لأن الـ API على نطاق آخر. يُحفظ الإذن ساعتين فلا تتضاعف الرحلات.
    maxAge: 7200,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port =
    Number(
      process.env.PORT ??
        3000,
    );

  await app.listen(
    port,
    '0.0.0.0',
  );
}

await bootstrap();
