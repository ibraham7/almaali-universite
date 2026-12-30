import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { Observable } from 'rxjs';
import { requestLanguage, runWithLanguage } from './index.js';

// يربط لغة الطلب بكل ما يُنفَّذ خلاله، ومنه الحراس وفحص الحقول.
export function languageMiddleware(request: Request, response: Response, next: NextFunction) {
  response.vary('Accept-Language');
  runWithLanguage(requestLanguage(request), next);
}

// رفع الملفات يكمل من حدث خارج سياق الطلب، فيُعاد ربط اللغة قبل تنفيذ المعالج.
@Injectable()
export class LanguageInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const language = requestLanguage(context.switchToHttp().getRequest<Request>());
    return new Observable((subscriber) => runWithLanguage(language, () => next.handle().subscribe(subscriber)));
  }
}
