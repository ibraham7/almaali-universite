import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { DepartmentsService } from './departments.service.js';

import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { ReadOnlyRoles, Roles } from '../auth/decorators/roles.decorator.js';

@Controller('departments')
@UseGuards(
  JwtGuard,
  RolesGuard,
)
@ReadOnlyRoles('ACADEMIC_AFFAIRS')
@Roles(
  'ADVISOR',
  'REGISTRAR',
  'SYSTEM_ADMIN',
)
export class DepartmentsController {
  constructor(
    private readonly departmentsService: DepartmentsService,
  ) {}

  @Post()
  @Roles(
    'REGISTRAR',
    'SYSTEM_ADMIN',
  )
  create(
    @Body()
    body: {
      collegeId: string;
      nameAr: string;
      nameEn?: string;
    },
  ) {
    return this.departmentsService.create(
      body,
    );
  }

  @Patch(':id')
  @Roles(
    'REGISTRAR',
    'SYSTEM_ADMIN',
  )
  update(
    @Param('id')
    id: string,

    @Body()
    body: {
      nameAr?: string;
      nameEn?: string;
      isActive?: boolean;
    },
    @Req() request: Request & { user: { id: string } },
  ) {
    return this.departmentsService.update(
      id,
      body,
      request.user.id,
    );
  }

  @Get()
  findAll() {
    return this.departmentsService.findAll();
  }

  @Get('college/:collegeId')
  findByCollege(
    @Param('collegeId')
    collegeId: string,
  ) {
    return this.departmentsService.findByCollege(
      collegeId,
    );
  }

  @Get(':id')
  findById(
    @Param('id')
    id: string,
  ) {
    return this.departmentsService.findById(
      id,
    );
  }
}