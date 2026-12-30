import { Body, CanActivate, Controller, ForbiddenException, Get, Injectable, Module, Post, UploadedFile, UseGuards, UseInterceptors, ValidationPipe, type ExecutionContext, type INestApplication } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { FileInterceptor } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Matches } from 'class-validator';
import { json } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { notifyUsers } from '../notifications/notify.js';
import { currentLanguage, readTexts, renderText, requestLanguage, runWithLanguage, storeTexts, tr, trLater, trTerm, trTermLater } from './index.js';
import { LanguageInterceptor, languageMiddleware } from './language.middleware.js';

class CodeDto { @Matches(/^[A-Z]+$/, { message: () => tr('students:serviceCodeUppercaseEnglishLettersDigitsAnd') }) code!: string }

@Injectable()
class DenyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.switchToHttp().getRequest().body?.deny) throw new ForbiddenException(tr('students:theNotificationDoesNotExist'));
    return true;
  }
}

@Controller()
class ProbeController {
  @Get('now') now() { return { language: currentLanguage(), text: tr('common:listSeparator') }; }
  @Post('body') @UseGuards(DenyGuard) async body(@Body() dto: CodeDto) { await new Promise((done) => setTimeout(done, 5)); return { language: currentLanguage(), dto }; }
  @Post('file') @UseInterceptors(FileInterceptor('file')) async file(@UploadedFile() file: { size: number }) { await Promise.resolve(); return { language: currentLanguage(), size: file.size }; }
}
@Module({ controllers: [ProbeController], providers: [DenyGuard, { provide: APP_INTERCEPTOR, useClass: LanguageInterceptor }] })
class ProbeModule {}
import { translateResponse } from './display.js';

describe('request language', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  beforeAll(async () => {
    app = (await Test.createTestingModule({ imports: [ProbeModule] }).compile()).createNestApplication({ bodyParser: false });
    app.use(languageMiddleware); app.use(json()); app.useGlobalPipes(new ValidationPipe());
    await app.listen(0); // منفذ واحد مفتوح طوال الاختبار، وإلا يُغلق مع أول رد فتنقطع بقية الطلبات المتزامنة.
  });
  afterAll(() => app.close());

  it('follows the app language and ignores the browser default', async () => {
    expect((await http().get('/now').set('Accept-Language', 'en')).body).toEqual({ language: 'en', text: ', ' });
    expect((await http().get('/now').set('Accept-Language', 'ar')).body.language).toBe('ar');
    expect((await http().get('/now').set('Accept-Language', 'en-US,en;q=0.9')).body.language).toBe('ar');
    const plain = await http().get('/now');
    expect(plain.body.language).toBe('ar');
    expect(plain.headers.vary).toContain('Accept-Language');
    expect(requestLanguage(undefined)).toBe('ar');
  });

  it('keeps the language after reading a JSON body, in guards, validation and handlers', async () => {
    const ok = await http().post('/body').set('Accept-Language', 'en').send({ code: 'ABC' });
    expect(ok.body.language).toBe('en');
    const invalid = await http().post('/body').set('Accept-Language', 'en').send({ code: 'x' });
    expect(invalid.body.message[0]).toMatch(/^[\x20-\x7e]+$/);
    expect((await http().post('/body').send({ code: 'x' })).body.message[0]).toContain('رمز الخدمة');
    const denied = await http().post('/body').set('Accept-Language', 'en').send({ deny: true });
    expect(denied.status).toBe(403);
    expect(denied.body.message).toMatch(/^[\x20-\x7e]+$/);
  });

  it('keeps the language during file uploads, also for large files', async () => {
    const send = (language: string) => http().post('/file').set('Accept-Language', language).attach('file', Buffer.alloc(3_000_000, 1), 'a.bin');
    expect((await send('en')).body).toEqual({ language: 'en', size: 3_000_000 });
    expect((await send('ar')).body.language).toBe('ar');
  });

  it('does not mix the languages of simultaneous requests', async () => {
    const wanted = Array.from({ length: 20 }, (_, i) => (i % 2 ? 'en' : 'ar'));
    const got = await Promise.all(wanted.map((language) => http().post('/body').set('Accept-Language', language).send({ code: 'ABC' })));
    expect(got.map((r) => r.body.language)).toEqual(wanted);
  });
});

describe('texts', () => {
  it('fills only the known slots and never re-reads user values', () => {
    const text = trLater('common:namedText', { name: '{{text}}', text: '$& {{name}}' });
    expect(renderText(text, 'ar')).toBe('{{text}}: $& {{name}}');
  });

  it('translates fixed labels and leaves user data as is', () => {
    expect(runWithLanguage('en', () => trTerm('المتطلب'))).toBe('Requirement');
    expect(runWithLanguage('en', () => trTerm('كلية الهندسة التجريبية'))).toBe('كلية الهندسة التجريبية');
    expect(trTerm('المتطلب')).toBe('المتطلب');
  });

  it('keeps values the page sends back when saving, and translates composed labels', () => {
    const slots = { slots: [{ id: 'a', label: 'الرقم الجامعي' }], fields: { a: { source: 'student', label: 'الرقم الجامعي' } } };
    runWithLanguage('en', () => {
      expect(translateResponse(slots, '/affairs/documents/templates/t1')).toEqual(slots);
      expect(translateResponse([{ steps: [{ label: 'المدير المباشر (سامر)' }] }], '/hr/leaves')).toEqual([{ steps: [{ label: 'Direct manager (سامر)' }] }]);
      expect(translateResponse([{ text: 'تمت إضافة مؤهل: شهادة' }], '/hr/me/updates')).toEqual([{ text: 'Qualification added: شهادة' }]);
    });
  });

  it('stores notifications in Arabic whatever the sender language, and shows them in the reader language', async () => {
    const tx = { affairsNotification: { createMany: vi.fn() }, $executeRawUnsafe: vi.fn() };
    await runWithLanguage('en', () => notifyUsers(tx, ['u1'], { kind: 'QUALITY', title: trLater('quality:titleWithReminder', { title: 'تقرير 2026', reminder: trLater('quality:dueToday') }), body: trLater('system:deadlineOfRequest', { level: trTermLater('المتطلب'), number: 'R-1' }) }));
    const row = tx.affairsNotification.createMany.mock.calls[0][0].data[0];
    expect(row.title).toBe('تقرير 2026 — الموعد اليوم');
    expect(row.body).toBe('المتطلب الطلب R-1');
    // يُحفظ JSON في القاعدة ثم يُقرأ
    const saved = JSON.parse(JSON.stringify(row));
    expect(readTexts(saved, 'ar')).toMatchObject({ title: 'تقرير 2026 — الموعد اليوم' });
    const english = readTexts(saved, 'en');
    expect(english).toMatchObject({ title: 'تقرير 2026 — due today', body: 'Requirement request R-1' });
    expect(english).not.toHaveProperty('i18n');
  });

  it('leaves plain and old notifications unchanged', () => {
    expect(storeTexts('عنوان كتبه مستخدم', null)).toEqual({ title: 'عنوان كتبه مستخدم', body: null });
    expect(readTexts({ title: 'قديم', body: 'نص', i18n: null }, 'en')).toEqual({ title: 'قديم', body: 'نص' });
  });
});
