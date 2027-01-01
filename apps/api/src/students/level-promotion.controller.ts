import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsOptional, IsString } from 'class-validator';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { LevelPromotionService } from './level-promotion.service.js';

class PromoteStudentsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5000) @IsString({ each: true })
  studentIds!: string[];

  @IsOptional() @IsIn([1, 2])
  semesterNumber?: number;
}

class CorrectLevelsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5000) @IsString({ each: true })
  studentIds!: string[];

  @IsString()
  reason!: string;
}

type Authenticated = Request & { user: { id: string } };

@Controller('student-levels')
@UseGuards(JwtGuard, RolesGuard)
@Roles('REGISTRAR', 'SYSTEM_ADMIN')
export class LevelPromotionController {
  constructor(private readonly service: LevelPromotionService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Post('promote')
  promote(@Body() body: PromoteStudentsDto, @Req() request: Authenticated) {
    return this.service.promote(body.studentIds, body.semesterNumber ?? 1, request.user.id);
  }

  @Post('correct')
  correct(@Body() body: CorrectLevelsDto, @Req() request: Authenticated) {
    return this.service.correct(body.studentIds, body.reason, request.user.id);
  }
}
