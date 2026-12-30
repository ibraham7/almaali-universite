import { tr } from '../i18n/index.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CollegesService {
  constructor(
    private readonly prisma: PrismaService,
  ) { }

  // رمز الكلية: رقمان بالضبط (جزء من الرقم الجامعي)
  private async validCode(code: string | null | undefined, universityId: string, excludeId?: string) {
    const value = code?.trim();
    if (!value) return null;
    if (!/^\d{2}$/.test(value)) throw new BadRequestException(tr('academic:collegeCodeEnterExactlyTwoDigitsSuch'));
    const taken = await this.prisma.college.findFirst({
      where: { universityId, code: value, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { nameAr: true },
    });
    if (taken) throw new ConflictException(tr('academic:theCollegeCodeValueIsUsedBy', { value, nameAr: taken.nameAr }));
    return value;
  }

  private validType(type: unknown) {
    if (type === undefined) return undefined;
    if (type === null || type === '') return null;
    if (type !== 'THEORETICAL' && type !== 'APPLIED') throw new BadRequestException(tr('academic:collegeClassificationTheoreticalOrApplied'));
    return type;
  }

  async create(data: {
    universityId: string;
    nameAr: string;
    nameEn?: string;
    code?: string;
    type?: string | null;
  }) {
    const type = this.validType(data.type);
    if (!data.code?.trim()) throw new BadRequestException(tr('academic:collegeCodeRequiredTwoDigitsSuchAs'));
    const code = await this.validCode(data.code, data.universityId);
    return this.prisma.college.create({
      data: {
        code,
        ...(type ? { type } : {}),
        universityId:
          data.universityId,

        nameAr:
          data.nameAr.trim(),

        nameEn:
          data.nameEn?.trim(),
      },
    });
  }

  async update(
    id: string,
    data: {
      nameAr?: string;
      nameEn?: string;
      code?: string | null;
      isActive?: boolean;
      type?: string | null;
    },
    actingUserId?: string,
  ) {
    const college =
      await this.prisma.college.findUnique({
        where: { id },
      });

    if (!college) {
      throw new NotFoundException(
        'College not found',
      );
    }

    const code = data.code !== undefined ? await this.validCode(data.code, college.universityId, id) : undefined;
    const type = this.validType(data.type);

    const updated = await this.prisma.college.update({
      where: { id },

      data: {
        ...(code !== undefined ? { code } : {}),
        ...(type !== undefined ? { type } : {}),
        ...(typeof data.isActive === 'boolean' ? { isActive: data.isActive } : {}),
        ...(data.nameAr !== undefined
          ? {
            nameAr:
              data.nameAr.trim(),
          }
          : {}),

        ...(data.nameEn !== undefined
          ? {
            nameEn:
              data.nameEn.trim() ||
              null,
          }
          : {}),
      },
    });
    if (typeof data.isActive === 'boolean' && data.isActive !== college.isActive) {
      await this.prisma.auditLog.create({ data: { action: data.isActive ? 'COLLEGE_ENABLED' : 'COLLEGE_DISABLED', entity: 'College', entityId: id, userId: actingUserId, details: JSON.stringify({ nameAr: college.nameAr }) } });
    }
    if (type !== undefined && type !== college.type) {
      await this.prisma.auditLog.create({ data: { action: 'COLLEGE_TYPE_SET', entity: 'College', entityId: id, userId: actingUserId, details: JSON.stringify({ nameAr: college.nameAr, from: college.type, to: type }) } });
    }
    return updated;
  }

  async findAll() {
    return this.prisma.college.findMany({
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async findById(id: string) {
    return this.prisma.college.findUnique({
      where: { id },
    });
  }

  async findByUniversity(
    universityId: string,
  ) {
    return this.prisma.college.findMany({
      where: {
        universityId,
      },

      orderBy: {
        createdAt: 'asc',
      },
    });
  }

}
