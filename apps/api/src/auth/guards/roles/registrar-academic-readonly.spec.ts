import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { RolesGuard } from './roles.guard.js';
import { ClassroomsController } from '../../../classrooms/classrooms.controller.js';
import { CollegesController } from '../../../colleges/colleges.controller.js';
import { DepartmentsController } from '../../../departments/departments.controller.js';
import { ProgramsController } from '../../../programs/programs.controller.js';
import { TeachersController } from '../../../teachers/teachers.controller.js';
import { AcademicYearsController } from '../../../academic-years/academic-years.controller.js';
import { CourseImportsController } from '../../../courses/course-imports.controller.js';
import { CoursesController } from '../../../courses/courses.controller.js';
import { CourseSectionsController } from '../../../course-sections/course-sections.controller.js';
import { RegistrationPeriodsController } from '../../../registration-periods/registration-periods.controller.js';
import { SectionSchedulesController } from '../../../section-schedules/section-schedules.controller.js';
import { SemestersController } from '../../../semesters/semesters.controller.js';
import { StudyPlanCoursesController } from '../../../study-plan-courses/study-plan-courses.controller.js';
import { StudyPlansController } from '../../../study-plans/study-plans.controller.js';

// المسجّل اطلاع فقط على الإدارة الأكاديمية: كل مسار كتابة يُرفض (403) والقراءة (GET) مسموحة، ومدير النظام لا يتأثر.
const METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
const controllers = [
  AcademicYearsController,
  CourseImportsController,
  CoursesController,
  CourseSectionsController,
  RegistrationPeriodsController,
  SectionSchedulesController,
  SemestersController,
  StudyPlanCoursesController,
  StudyPlansController,
  CollegesController,
  DepartmentsController,
  ProgramsController,
  ClassroomsController,
  TeachersController,
];

function routesOf(controller: new (...args: never[]) => unknown) {
  const proto = controller.prototype as Record<string, unknown>;
  return Object.getOwnPropertyNames(proto)
    .filter((name) => name !== 'constructor' && typeof proto[name] === 'function')
    .map((name) => ({ name, handler: proto[name] as () => unknown, method: METHODS[Reflect.getMetadata('method', proto[name] as object) as number] }))
    .filter((route) => route.method);
}

function allowed(controller: new (...args: never[]) => unknown, handler: () => unknown, role: string, method: string) {
  const guard = new RolesGuard(new Reflector());
  return guard.canActivate({
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u', email: 'e', role }, method }) }),
  } as never);
}

describe('REGISTRAR is read-only on academic administration', () => {
  for (const controller of controllers) {
    const routes = routesOf(controller);
    it(`${controller.name}: discovers routes`, () => expect(routes.length).toBeGreaterThan(0));
    for (const route of routes) {
      const label = `${controller.name}.${route.name} (${route.method})`;
      if (route.method === 'GET') {
        it(`${label}: REGISTRAR can read`, () => expect(allowed(controller, route.handler, 'REGISTRAR', 'GET')).toBe(true));
      } else {
        it(`${label}: REGISTRAR is rejected`, () => expect(allowed(controller, route.handler, 'REGISTRAR', route.method)).toBe(false));
      }
      it(`${label}: SYSTEM_ADMIN unaffected`, () => expect(allowed(controller, route.handler, 'SYSTEM_ADMIN', route.method)).toBe(true));
    }
  }

  it('does not affect other roles: ADVISOR still writes courses/plans, STUDENT still blocked', () => {
    const create = routesOf(CoursesController).find((r) => r.name === 'create')!;
    expect(allowed(CoursesController, create.handler, 'ADVISOR', 'POST')).toBe(true);
    expect(allowed(CoursesController, create.handler, 'ACADEMIC_AFFAIRS', 'POST')).toBe(true);
    expect(allowed(CoursesController, create.handler, 'STUDENT', 'POST')).toBe(false);
    const read = routesOf(StudyPlansController).find((r) => r.name === 'findAll')!;
    expect(allowed(StudyPlansController, read.handler, 'STUDENT', 'GET')).toBe(false);
    expect(allowed(StudyPlansController, read.handler, 'ACADEMIC_AFFAIRS', 'GET')).toBe(true);
  });
});
