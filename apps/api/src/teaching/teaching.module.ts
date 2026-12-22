import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { TimetableModule } from '../timetable/timetable.module.js';
import { SchedulingModule } from '../scheduling/scheduling.module.js';
import { TeachingController } from './teaching.controller.js';
import { TeachingService } from './teaching.service.js';

@Module({ imports: [PrismaModule, AccessControlModule, TimetableModule, SchedulingModule], controllers: [TeachingController], providers: [TeachingService], exports: [TeachingService] })
export class TeachingModule {}
