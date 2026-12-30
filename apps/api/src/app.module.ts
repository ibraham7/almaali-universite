import { LanguageInterceptor } from './i18n/language.middleware.js';
import { Module } from '@nestjs/common';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CollegesModule } from './colleges/colleges.module.js';
import { UniversityModule } from './university/university.module.js';
import { DepartmentsModule } from './departments/departments.module.js';
import { ProgramsModule } from './programs/programs.module.js';
import { AcademicYearsModule } from './academic-years/academic-years.module.js';
import { SemestersModule } from './semesters/semesters.module.js';
import { TimetableModule } from './timetable/timetable.module.js';
import { SchedulingModule } from './scheduling/scheduling.module.js';
import { FinanceModule } from './finance/finance.module.js';
import { AcademicCalendarModule } from './academic-calendar/calendar.module.js';
import { RequestsModule } from './requests/requests.module.js';
import { HrModule } from './hr/hr.module.js';
import { HrRequestsModule } from './hr-requests/hr-requests.module.js';
import { CoursesModule } from './courses/courses.module.js';
import { TeachingModule } from './teaching/teaching.module.js';
import { LettersModule } from './letters/letters.module.js';
import { SurveysModule } from './surveys/surveys.module.js';
import { RemindersModule } from './reminders/reminders.module.js';
import { HelpModule } from './help/help.module.js';
import { LibraryModule } from './library/library.module.js';
import { StoresModule } from './stores/stores.module.js';
import { InsightsModule } from './insights/insights.module.js';
import { QualityModule } from './quality/quality.module.js';
import { CentralModule } from './central/central.module.js';
import { TeachersModule } from './teachers/teachers.module.js';
import { StudentsModule } from './students/students.module.js';
import { AdvisorsModule } from './advisors/advisors.module.js';
import { ClassroomsModule } from './classrooms/classrooms.module.js';
import { CourseSectionsModule } from './course-sections/course-sections.module.js';
import { SectionSchedulesModule } from './section-schedules/section-schedules.module.js';
import { RegistrationPeriodsModule } from './registration-periods/registration-periods.module.js';
import { StudentEnrollmentsModule } from './student-enrollments/student-enrollments.module.js';
import { AdvisorApprovalsModule } from './advisor-approvals/advisor-approvals.module.js';
import { AuditLogsModule } from './audit-logs/audit-logs.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { StudyPlansModule } from './study-plans/study-plans.module.js';
import { StudyPlanCoursesModule } from './study-plan-courses/study-plan-courses.module.js';
import { GradeScalesModule } from './grade-scales/grade-scales.module.js';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AcademicSettingsModule } from './academic-settings/academic-settings.module.js';
import { CourseResultsModule } from './course-results/course-results.module.js';
import { EnrollmentMessagesModule } from './enrollment-messages/enrollment-messages.module.js';
import { SupportTicketsModule } from './support-tickets/support-tickets.module.js';
import { AffairsModule } from './affairs/affairs.module.js';
import { SiteModule } from './site/site.module.js';
import { AccessControlModule } from './access-control/access-control.module.js';
import { ExamsModule } from './exams/exams.module.js';
import { AccountModule } from './account/account.module.js';

@Module({
  imports: [
    // حد عام للطلبات من العنوان الواحد (سخي لأن شبكة الجامعة قد تشترك بعنوان واحد)، وحدود أشد على الدخول والتسجيل.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 600 }]),
    PrismaModule,
    UsersModule,
    AuthModule,
    CollegesModule,
    UniversityModule,
    DepartmentsModule,
    ProgramsModule,
    AcademicYearsModule,
    SemestersModule,
    CoursesModule,
    TimetableModule,
    SchedulingModule,
    FinanceModule,
    AcademicCalendarModule,
    RequestsModule,
    HrRequestsModule,
    HrModule,
    TeachersModule,
    TeachingModule,
    LettersModule,
    SurveysModule,
    RemindersModule,
    HelpModule,
    LibraryModule,
    StoresModule,
    InsightsModule,
    CentralModule,
    QualityModule,
    StudentsModule,
    AdvisorsModule,
    ClassroomsModule,
    CourseSectionsModule,
    SectionSchedulesModule,
    RegistrationPeriodsModule,
    StudentEnrollmentsModule,
    AdvisorApprovalsModule,
    AuditLogsModule,
    NotificationsModule,
    StudyPlansModule,
    StudyPlanCoursesModule,
    GradeScalesModule,
    AcademicSettingsModule,
    CourseResultsModule,
    EnrollmentMessagesModule,
    SupportTicketsModule,
    AffairsModule,
    SiteModule,
    AccessControlModule,
    ExamsModule,
    AccountModule,
  ],

  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }, { provide: APP_INTERCEPTOR, useClass: LanguageInterceptor }],
})
export class AppModule {}
