import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

// إرسال البريد عبر SMTP. إن لم تُضبط متغيرات SMTP يبقى النظام يعمل لكن لا يُرسل شيئاً (يُسجَّل تحذير فقط).
// المتغيرات: SMTP_HOST, SMTP_PORT (587 افتراضياً), SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE=true للمنفذ 465.
@Injectable()
export class MailService {
  private readonly log = new Logger(MailService.name);
  private transporter: Transporter | null | undefined;

  get configured() { return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM); }

  private getTransporter() {
    if (this.transporter !== undefined) return this.transporter;
    if (!this.configured) { this.transporter = null; return null; }
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? '' } : undefined,
    });
    return this.transporter;
  }

  /** يرجع true عند نجاح التسليم لخادم SMTP، وfalse إن لم يُضبط الإرسال أو فشل (دون رمي استثناء). */
  async send(to: string, subject: string, html: string, text: string): Promise<boolean> {
    const t = this.getTransporter();
    if (!t) { this.log.warn('SMTP غير مُعدّ: لم يُرسَل البريد.'); return false; }
    try {
      await t.sendMail({ from: process.env.SMTP_FROM, to, subject, html, text });
      return true;
    } catch (error) {
      this.log.error(`فشل إرسال البريد: ${error instanceof Error ? error.message : 'unknown'}`);
      return false;
    }
  }
}
