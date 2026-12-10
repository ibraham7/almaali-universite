import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlController } from './access-control.controller.js';
import { AccessControlService } from './access-control.service.js';
import { PermissionGuard } from './require-permission.js';

@Module({ imports: [PrismaModule], controllers: [AccessControlController], providers: [AccessControlService, PermissionGuard], exports: [AccessControlService, PermissionGuard] })
export class AccessControlModule {}
