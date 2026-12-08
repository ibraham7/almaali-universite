import { Global, Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsHubService } from './notifications-hub.service.js';

// عام: أي وحدة تبث إشعارات لحظية تستعمل NotificationsHubService بلا استيراد صريح.
@Global()
@Module({
  providers: [NotificationsService, NotificationsHubService],
  controllers: [NotificationsController],
  exports: [NotificationsHubService],
})
export class NotificationsModule {}
