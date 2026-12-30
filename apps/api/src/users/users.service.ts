import { tr } from '../i18n/index.js';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';

import { PrismaService } from '../prisma/prisma.service.js';
import { ACCOUNT_TYPES, isAccountType, withRoles } from '../access-control/account-types.js';
import { CreateStaffUserDto } from './dto/create-staff-user.dto.js';

type UserStatusValue =
  | 'PENDING_VERIFICATION'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'LOCKED'
  | 'DISABLED';

type RoleCodeValue =
  | 'SUPER_ADMIN'
  | 'SYSTEM_SUPERVISOR'
  | 'EMPLOYEE'
  | 'STUDENT'
  | 'ADVISOR'
  | 'REGISTRAR'
  | 'SYSTEM_ADMIN'
  | 'SITE_EDITOR'
  | 'AFFAIRS_STAFF'
  | 'ACADEMIC_AFFAIRS'
  | 'FINANCE_STAFF'
  | 'HR_STAFF'
  | 'LIBRARY_STAFF'
  | 'QUALITY_OFFICE'
  | 'SECRETARIAT'
  | 'FACULTY_STAFF';

interface FindUsersOptions {
  search?: string;
  status?: string;
  role?: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async findByEmail(
    email: string,
  ) {
    return this.prisma.user.findUnique({
      where: {
        email,
      },

      select: {
        id: true,
        email: true,
        username: true,
        passwordHash: true,
        failedLoginCount: true,
        lockedUntil: true,
        mfaEnabledAt: true,
        status: true,
        role: {
          select: {
            code: true,
          },
        },
      },
    });
  }

  async findByUsername(username: string) {
    return this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        email: true,
        username: true,
        passwordHash: true,
        failedLoginCount: true,
        lockedUntil: true,
        mfaEnabledAt: true,
        status: true,
        role: { select: { code: true } },
      },
    });
  }

  async updateName(id: string, value: unknown, actingUserId: string) {
    const displayName = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    if (displayName.length < 2 || displayName.length > 100) throw new BadRequestException(tr('system:enterTheFullNameAtLeastTwo'));
    const user = await this.prisma.user.findUnique({ where: { id }, select: { displayName: true, student: { select: { id: true } } } });
    if (!user) throw new NotFoundException(tr('common:theAccountDoesNotExist'));
    if (user.student) throw new BadRequestException(tr('system:aStudentsNameIsEditedFromTheir'));
    if (user.displayName === displayName) return { id, displayName };
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { displayName } }),
      this.prisma.auditLog.create({ data: { action: 'USER_NAME_UPDATED', entity: 'User', entityId: id, userId: actingUserId, details: JSON.stringify({ from: user.displayName, to: displayName }) } }),
    ]);
    return { id, displayName };
  }

  async createStaffUser(input: CreateStaffUserDto, actingUserId: string) {
    const username = input.username.trim().toLowerCase();
    const displayName = input.displayName.trim();
    const studentWithUsername = await this.prisma.student.findUnique({ where: { universityId: username }, select: { id: true } });
    if (studentWithUsername) throw new BadRequestException(tr('system:thisUsernameIsUsedAsAUniversity'));
    const role = await this.prisma.role.findUnique({ where: { code: input.roleCode } });
    if (!role?.isActive) throw new BadRequestException(tr('system:theSelectedRoleIsNotAvailable'));

    try {
      const user = await this.prisma.user.create({
        data: {
          email: `${username}@staff.local`,
          username,
          displayName,
          passwordHash: await argon2.hash(input.password),
          status: 'ACTIVE',
          roleId: role.id,
        },
        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          status: true,
          role: { select: { id: true, code: true, name: true } },
          createdAt: true,
          updatedAt: true,
        },
      });
      await this.prisma.auditLog.create({
        data: {
          action: 'STAFF_USER_CREATED',
          entity: 'User',
          entityId: user.id,
          userId: actingUserId,
          details: JSON.stringify({ username, role: role.code }),
        },
      });
      return user;
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        throw new BadRequestException(tr('system:thisUsernameIsAlreadyTakenChooseAnother'));
      }
      throw error;
    }
  }

  async findAll(
    options: FindUsersOptions = {},
  ) {
    const search =
      options.search?.trim();

    const status =
      options.status?.trim();

    const role =
      options.role?.trim();

    const rows = await this.prisma.user.findMany({
      where: {
        ...(status
          ? {
              status:
                status as UserStatusValue,
            }
          : {}),

        // نوع حساب أو دور وظيفي مسند (مثلاً «مرشد أكاديمي»).
        ...(role ? withRoles([role]) : {}),

        ...(search
          ? {
              OR: [
                {
                  email: {
                    contains:
                      search,

                    mode:
                      'insensitive',
                  },
                },
                {
                  username: {
                    contains: search,
                    mode: 'insensitive',
                  },
                },
                {
                  displayName: {
                    contains: search,
                    mode: 'insensitive',
                  },
                },

                {
                  student: {
                    is: {
                      OR: [
                        {
                          universityId:
                            {
                              contains:
                                search,

                              mode:
                                'insensitive',
                            },
                        },

                        {
                          firstName:
                            {
                              contains:
                                search,

                              mode:
                                'insensitive',
                            },
                        },

                        {
                          middleName:
                            {
                              contains:
                                search,

                              mode:
                                'insensitive',
                            },
                        },

                        {
                          familyName:
                            {
                              contains:
                                search,

                              mode:
                                'insensitive',
                            },
                        },
                      ],
                    },
                  },
                },
              ],
            }
          : {}),
      },

      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
            status: true,
            lastLoginAt: true,
        avatarMime: true,

        roleId: true,

        role: {
          select: {
            id: true,
            code: true,
            name: true,
            description: true,
            isActive: true,
          },
        },

        student: {
          select: {
            id: true,
            universityId: true,
            firstName: true,
            middleName: true,
            familyName: true,
            universityEmail: true,
          },
        },

        // الأدوار الوظيفية السارية المسندة (تظهر بجانب نوع الحساب).
        roleAssignments: {
          where: { isActive: true, startsAt: { lte: new Date() }, OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }], jobRole: { isActive: true } },
          select: { jobRole: { select: { nameAr: true, legacyRole: true } } },
        },

        createdAt: true,
        updatedAt: true,
      },

      orderBy: {
        createdAt: 'desc',
      },
    });

    return rows.map(({ avatarMime, roleAssignments, ...row }) => ({
      ...row,
      hasAvatar: Boolean(avatarMime),
      jobRoles: [...new Map(roleAssignments.map((a) => [a.jobRole.nameAr, { nameAr: a.jobRole.nameAr, legacyRole: a.jobRole.legacyRole }])).values()],
    }));
  }

  async avatarOf(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { avatarMime: true, avatarData: true } });
    if (!u?.avatarMime || !u.avatarData) throw new NotFoundException(tr('system:thereIsNoPhoto'));
    return { mime: u.avatarMime, data: Buffer.from(u.avatarData) };
  }

  async findById(id: string) {
    const user =
      await this.prisma.user.findUnique({
        where: {
          id,
        },

        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          status: true,
          lastLoginAt: true,

          roleId: true,

          role: true,

          student: {
            include: {
              enrollments: {
                orderBy: {
                  createdAt:
                    'desc',
                },

                take: 5,
              },
            },
          },

          createdAt: true,
          updatedAt: true,
        },
      });

    if (!user) {
      throw new NotFoundException(
        'User not found',
      );
    }

    return user;
  }

  // أنواع الحسابات الأساسية فقط (لا الأدوار الوظيفية القديمة).
  async findRoles() {
    return this.prisma.role.findMany({
      where: {
        isActive: true,
        code: { in: [...ACCOUNT_TYPES] },
      },

      orderBy: {
        code: 'asc',
      },
    });
  }

  async findSignupAttempts() {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [failedCount, attempts] = await Promise.all([
      this.prisma.signupAttempt.count({ where: { succeeded: false, createdAt: { gte: since } } }),
      this.prisma.signupAttempt.findMany({
        where: { createdAt: { gte: since } },
        select: { id: true, succeeded: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    return { failedCount, attempts };
  }

  async resetStudentSignup(id: string, actingUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { role: true, student: true },
    });
    if (!user || user.role.code !== 'STUDENT' || user.status !== 'PENDING_VERIFICATION' || !user.student) {
      throw new BadRequestException('Only pending student signup accounts can be reset');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.student.update({ where: { id: user.student!.id }, data: { userId: null } });
      // The account is disabled and its login identifiers are freed (never deleted), so the student can sign up again.
      await tx.user.update({
        where: { id },
        data: { status: 'DISABLED', email: `reset-${id}@reset.invalid`, username: null },
      });
      await tx.auditLog.create({ data: {
        action: 'STUDENT_SIGNUP_RESET', entity: 'User', entityId: id,
        userId: actingUserId, details: JSON.stringify({ studentId: user.student!.id }),
      } });
    });
    return { reset: true };
  }

  async updateStatus(
    id: string,
    status: UserStatusValue,
    actingUserId: string,
  ) {
    const allowedStatuses:
      UserStatusValue[] = [
      'ACTIVE',
      'PENDING_VERIFICATION',
      'SUSPENDED',
      'LOCKED',
      'DISABLED',
    ];

    if (
      !allowedStatuses.includes(
        status,
      )
    ) {
      throw new BadRequestException(
        'Invalid user status',
      );
    }

    const user =
      await this.prisma.user.findUnique({
        where: {
          id,
        },

        include: {
          role: true,
        },
      });

    if (!user) {
      throw new NotFoundException(
        'User not found',
      );
    }

    if (
      id === actingUserId &&
      status !== 'ACTIVE'
    ) {
      throw new BadRequestException(
        'You cannot disable, suspend or lock your own account',
      );
    }

    const updatedUser =
      await this.prisma.user.update({
        where: {
          id,
        },

        data: {
          status,
        },

        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          status: true,

          role: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },

          createdAt: true,
          updatedAt: true,
        },
      });

    await this.prisma.auditLog.create({
      data: {
        action:
          'USER_STATUS_UPDATED',

        entity:
          'User',

        entityId:
          id,

        userId:
          actingUserId,

        details: JSON.stringify({
          previousStatus:
            user.status,

          newStatus:
            status,
        }),
      },
    });

    return updatedUser;
  }

  async updateRole(
    id: string,
    roleCode: RoleCodeValue,
    actingUserId: string,
  ) {
    // نوع الحساب الأساسي فقط (الأدوار الوظيفية تُسند من «إدارة الأدوار»).
    if (!isAccountType(roleCode)) {
      throw new BadRequestException(tr('system:chooseAValidAccountType'));
    }

    const user =
      await this.prisma.user.findUnique({
        where: {
          id,
        },

        include: {
          role: true,
          student: true,
        },
      });

    if (!user) {
      throw new NotFoundException(
        'User not found',
      );
    }

    const role =
      await this.prisma.role.findUnique({
        where: {
          code:
            roleCode as never,
        },
      });

    if (!role) {
      throw new NotFoundException(
        'Role not found',
      );
    }

    if (!role.isActive) {
      throw new BadRequestException(
        'Role is inactive',
      );
    }

    if (
      id === actingUserId &&
      roleCode !== user.role.code
    ) {
      throw new BadRequestException(
        tr('system:youCannotChangeYourOwnAccountType'),
      );
    }

    if (
      roleCode === 'STUDENT' &&
      !user.student
    ) {
      throw new BadRequestException(
        'This account has no student profile linked to it',
      );
    }

    const updatedUser =
      await this.prisma.user.update({
        where: {
          id,
        },

        data: {
          roleId:
            role.id,
        },

        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          status: true,

          role: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },

          student: {
            select: {
              id: true,
              universityId: true,
              firstName: true,
              middleName: true,
              familyName: true,
            },
          },

          createdAt: true,
          updatedAt: true,
        },
      });

    await this.prisma.auditLog.create({
      data: {
        action:
          'USER_ROLE_UPDATED',

        entity:
          'User',

        entityId:
          id,

        userId:
          actingUserId,

        details: JSON.stringify({
          previousRole:
            user.role.code,

          newRole:
            role.code,
        }),
      },
    });

    return updatedUser;
  }
}
