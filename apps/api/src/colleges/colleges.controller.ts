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

import {
  CollegesService,
} from './colleges.service.js';

import {
  JwtGuard,
} from '../auth/guards/jwt/jwt.guard.js';

import {
  RolesGuard,
} from '../auth/guards/roles/roles.guard.js';

import { ReadOnlyRoles, Roles } from '../auth/decorators/roles.decorator.js';

@Controller('colleges')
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
export class CollegesController {
  constructor(
    private readonly collegesService: CollegesService,
  ) { }

  @Post()
  @Roles(
    'REGISTRAR',
    'SYSTEM_ADMIN',
  )
  create(
    @Body()
    body: {
      universityId: string;
      nameAr: string;
      nameEn?: string;
      code?: string;
      type?: string | null;
    },
  ) {
    return this.collegesService.create(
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
      code?: string | null;
      isActive?: boolean;
      type?: string | null;
    },
    @Req() request: Request & { user: { id: string } },
  ) {
    return this.collegesService.update(
      id,
      body,
      request.user.id,
    );
  }


  @Get()
  findAll() {
    return this.collegesService.findAll();
  }

  @Get(
    'university/:universityId',
  )
  findByUniversity(
    @Param('universityId')
    universityId: string,
  ) {
    return this.collegesService.findByUniversity(
      universityId,
    );
  }

  @Get(':id')
  findById(
    @Param('id')
    id: string,
  ) {
    return this.collegesService.findById(
      id,
    );
  }
}
