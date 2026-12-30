import { tr } from '../i18n/index.js';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

type CreateClassroomInput = {
  name: string;
  capacity?: number | null;
};

type UpdateClassroomInput = Partial<CreateClassroomInput>;

@Injectable()
export class ClassroomsService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeName(value: string) {
    const normalized = value.trim();

    if (!normalized) {
      throw new BadRequestException(
        tr('academic:theRoomNameIsRequired'),
      );
    }

    return normalized;
  }

  private validateCapacity(
    capacity?: number | null,
  ) {
    if (
      capacity !== undefined &&
      capacity !== null &&
      (!Number.isInteger(capacity) || capacity < 1)
    ) {
      throw new BadRequestException(
        tr('academic:theRoomCapacityMustBeAWhole'),
      );
    }
  }

  async create(input: CreateClassroomInput) {
    this.validateCapacity(input.capacity);

    const classroom =
      await this.prisma.classroom.create({
        data: {
          name: this.normalizeName(input.name),
          capacity: input.capacity ?? null,
        },
      });

    return {
      success: true,
      classroom,
    };
  }

  async findAll() {
    const classrooms =
      await this.prisma.classroom.findMany({
        include: {
          _count: {
            select: {
              sections: true,
            },
          },
        },
        orderBy: {
          name: 'asc',
        },
      });

    return {
      success: true,
      count: classrooms.length,
      classrooms,
    };
  }

  async findOne(id: string) {
    const classroom =
      await this.prisma.classroom.findUnique({
        where: { id },
        include: {
          sections: {
            include: {
              course: true,
              teacher: true,
              schedules: {
                orderBy: [
                  { day: 'asc' },
                  { startTime: 'asc' },
                ],
              },
            },
            orderBy: {
              createdAt: 'desc',
            },
          },
        },
      });

    if (!classroom) {
      throw new NotFoundException(tr('common:theRoomDoesNotExist'));
    }

    return {
      success: true,
      classroom,
    };
  }

  async update(
    id: string,
    input: UpdateClassroomInput,
  ) {
    const existing =
      await this.prisma.classroom.findUnique({
        where: { id },
        include: {
          sections: {
            select: {
              id: true,
              maxCapacity: true,
            },
          },
        },
      });

    if (!existing) {
      throw new NotFoundException(tr('common:theRoomDoesNotExist'));
    }

    if (input.capacity !== undefined) {
      this.validateCapacity(input.capacity);

      if (input.capacity !== null) {
        const oversizedSection =
          existing.sections.find(
            (section) =>
              section.maxCapacity > input.capacity!,
          );

        if (oversizedSection) {
          throw new BadRequestException(
            tr('academic:theRoomCapacityCannotBeLowerThan'),
          );
        }
      }
    }

    const classroom =
      await this.prisma.classroom.update({
        where: { id },
        data: {
          ...(input.name !== undefined
            ? {
                name: this.normalizeName(
                  input.name,
                ),
              }
            : {}),
          ...(input.capacity !== undefined
            ? {
                capacity: input.capacity,
              }
            : {}),
        },
      });

    return {
      success: true,
      classroom,
    };
  }

}
