import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { StudyPlanCoursesService } from './study-plan-courses.service.js';

import { CreateStudyPlanCourseDto } from './dto/create-study-plan-course.dto.js';

import { ReorderStudyPlanCoursesDto } from './dto/reorder-study-plan-courses.dto.js';

import { RemoveStudyPlanCourseDto } from './dto/remove-study-plan-course.dto.js';

import { UpdateStudyPlanCourseDto } from './dto/update-study-plan-course.dto.js';

import { AddPlanCoursesDto, PlacePlanCoursesDto } from './dto/plan-pool.dto.js';

import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';

import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

import { ReadOnlyRoles, Roles } from '../auth/decorators/roles.decorator.js';

@Controller('study-plan-courses')
@UseGuards(
  JwtGuard,
  RolesGuard,
)
@ReadOnlyRoles('ACADEMIC_AFFAIRS', 'REGISTRAR')
@Roles(
  'ADVISOR',
  'SYSTEM_ADMIN',
)
export class StudyPlanCoursesController {
  constructor(
    private readonly studyPlanCoursesService: StudyPlanCoursesService,
  ) {}

  @Post()
  create(
    @Body()
    dto: CreateStudyPlanCourseDto,
    @Req() request: Request & { user: { id: string; role: string } },
  ) {
    return this.studyPlanCoursesService.create(
      dto,
      request.user,
    );
  }

  // إضافة مقررات إلى الخطة قبل توزيعها على الفصول
  @Post('pool')
  addToPlan(@Body() dto: AddPlanCoursesDto, @Req() request: Request & { user: { id: string; role: string } }) {
    return this.studyPlanCoursesService.addToPlan(dto, request.user);
  }

  @Post('place')
  place(@Body() dto: PlacePlanCoursesDto, @Req() request: Request & { user: { id: string; role: string } }) {
    return this.studyPlanCoursesService.place(dto, request.user);
  }

  // تعديل خصائص المقرر داخل مسودة الخطة.
  @Patch(':id')
  update(
    @Param('id')
    id: string,
    @Body()
    dto: UpdateStudyPlanCourseDto,
    @Req() request: Request & { user: { id: string; role: string } },
  ) {
    return this.studyPlanCoursesService.update(id, dto, request.user);
  }

  @Get()
  findByPlanAndYear(
    @Query('studyPlanId')
    studyPlanId: string,

    @Query('academicYearId')
    academicYearId: string,

    @Req() request: Request & { user: { id: string; role: string } },

    @Query('semesterId')
    semesterId?: string,
  ) {
    if (semesterId) {
      return this.studyPlanCoursesService.findByPlanYearAndSemester(
        studyPlanId,
        academicYearId,
        semesterId,
        request.user,
      );
    }

    return this.studyPlanCoursesService.findByPlanAndYear(
      studyPlanId,
      academicYearId,
      request.user,
    );
  }

  // إزالة مقرر من الخطة بحالة REMOVED وسبب إلزامي (بدون حذف نهائي)
  @Post(':id/remove')
  remove(
    @Param('id')
    id: string,
    @Body()
    dto: RemoveStudyPlanCourseDto,
    @Req() request: Request & { user: { id: string; role: string } },
  ) {
    return this.studyPlanCoursesService.remove(id, dto, request.user);
  }

  @Post('reorder')
  reorder(
    @Body()
    dto: ReorderStudyPlanCoursesDto,
    @Req() request: Request & { user: { id: string; role: string } },
  ) {
    return this.studyPlanCoursesService.reorder(
      dto,
      request.user,
    );
  }

}
