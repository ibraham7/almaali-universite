import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AcademicSettingsController } from './academic-settings.controller.js';
import { AcademicSettingsService } from './academic-settings.service.js';

@Module({ imports: [PrismaModule], controllers: [AcademicSettingsController], providers: [AcademicSettingsService], exports: [AcademicSettingsService] })
export class AcademicSettingsModule {}
