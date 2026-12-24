import { Module } from '@nestjs/common';

import { PassportModule } from '@nestjs/passport';

import { UsersService } from './users.service.js';
import { UserDeletionService } from './user-deletion.service.js';
import { UsersController } from './users.controller.js';

import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';

@Module({
  imports: [
    PrismaModule,
    AccessControlModule,

    PassportModule.register({
      defaultStrategy: 'jwt',
    }),
  ],

  controllers: [
    UsersController,
  ],

  providers: [
    UsersService,
    UserDeletionService,
  ],

  exports: [
    UsersService,
  ],
})
export class UsersModule { }