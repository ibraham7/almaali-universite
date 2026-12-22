import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TimetableController } from './timetable.controller.js';
import { TimetableService } from './timetable.service.js';

@Module({ imports: [PrismaModule], controllers: [TimetableController], providers: [TimetableService], exports: [TimetableService] })
export class TimetableModule {}
