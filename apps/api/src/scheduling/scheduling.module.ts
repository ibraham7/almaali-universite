import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SchedulingController } from './scheduling.controller.js';
import { SchedulingService } from './scheduling.service.js';

@Module({ imports: [PrismaModule], controllers: [SchedulingController], providers: [SchedulingService] })
export class SchedulingModule {}
