import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { AcademicSettingsModule } from '../academic-settings/academic-settings.module.js';
import { CalendarController } from './calendar.controller.js';
import { CalendarService } from './calendar.service.js';
import { CalendarAlertsService } from './calendar-alerts.service.js';

@Module({ imports: [PrismaModule, AccessControlModule, AcademicSettingsModule], controllers: [CalendarController], providers: [CalendarService, CalendarAlertsService], exports: [CalendarService] })
export class AcademicCalendarModule {}
