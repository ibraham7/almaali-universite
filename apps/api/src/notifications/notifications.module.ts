import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsHubService } from './notifications-hub.service.js';
import { DeadlineEscalationService } from './deadline-escalation.service.js';

// عام: أي وحدة تبث إشعارات لحظية تستعمل NotificationsHubService بلا استيراد صريح.
@Global()
@Module({
  imports: [PrismaModule],
  providers: [NotificationsService, NotificationsHubService, DeadlineEscalationService],
  controllers: [NotificationsController],
  exports: [NotificationsHubService],
})
export class NotificationsModule {}
