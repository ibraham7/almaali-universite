import { currentLanguage, readTexts, tr } from '../i18n/index.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AffairsUser } from './affairs.service.js';

const PAGE_SIZE = 20;

// مجموعات الأنواع في سجل الإشعارات (بادئة kind).
const KIND_GROUPS: Record<string, string[]> = {
  registration: ['REGISTRATION_'],
  messages: ['ENROLLMENT_MESSAGE'],
  tickets: ['TICKET_'],
  decisions: ['DECISION_'],
  requests: ['REQUEST_', 'REFERRAL', 'DOCUMENT_', 'ATTACHMENT_', 'UNASSIGNED', 'OVERDUE', 'WAITING'],
  deadlines: ['DEADLINE_'],
  hr: ['HR_'],
};

export interface NotificationFilters { read?: string; group?: string; from?: string; to?: string; pageSize?: number }

// A person reads only their own notifications. Rows are marked read, never deleted.
@Injectable()
export class AffairsNotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  // قائمة الجرس والسجل الكامل. الفلاتر اختيارية؛ بدونها السلوك كما كان (20 في الصفحة، الأحدث أولًا).
  async list(user: AffairsUser, unreadOnly: boolean, page = 1, filters: NotificationFilters = {}) {
    const size = filters.pageSize ?? PAGE_SIZE;
    const where: Record<string, unknown> = { userId: user.id };
    if (unreadOnly) where.isRead = false;
    else if (filters.read) where.isRead = true;
    if (filters.group) where.OR = KIND_GROUPS[filters.group].map((k) => ({ kind: { startsWith: k } }));
    const range: Record<string, Date> = {};
    if (filters.from) range.gte = new Date(`${filters.from}T00:00:00.000Z`);
    if (filters.to) range.lt = new Date(new Date(`${filters.to}T00:00:00.000Z`).getTime() + 86_400_000);
    if (range.gte || range.lt) where.createdAt = range;
    const [rows, unread, total] = await Promise.all([
      this.prisma.affairsNotification.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * size, take: size + 1 }),
      this.prisma.affairsNotification.count({ where: { userId: user.id, isRead: false } }),
      this.prisma.affairsNotification.count({ where }),
    ]);
    return { items: rows.slice(0, size).map((row) => readTexts(row, currentLanguage())), hasMore: rows.length > size, page, pageSize: size, total, unread };
  }

  async unreadCount(user: AffairsUser) {
    return { unread: await this.prisma.affairsNotification.count({ where: { userId: user.id, isRead: false } }) };
  }

  async markRead(id: string, user: AffairsUser) {
    const result = await this.prisma.affairsNotification.updateMany({ where: { id, userId: user.id, isRead: false }, data: { isRead: true, readAt: new Date() } });
    if (result.count === 0) {
      const exists = await this.prisma.affairsNotification.count({ where: { id, userId: user.id } });
      if (!exists) throw new NotFoundException(tr('students:theNotificationDoesNotExist'));
    }
    return this.unreadCount(user);
  }

  async markAllRead(user: AffairsUser) {
    await this.prisma.affairsNotification.updateMany({ where: { userId: user.id, isRead: false }, data: { isRead: true, readAt: new Date() } });
    return { unread: 0 };
  }
}
