import { Body, Controller, Delete, Get, Module, Param, Post, Put, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { EDIT, HelpService, MAX_IMAGE, PUBLISH, REQUESTS } from './help.service.js';

type R = { user: Actor }; type B = Record<string, unknown>;

// لكل مستخدم مسجَّل: الأدلة المنشورة التي تناسب دوره فقط، وطلب تحديثها.
@Controller('help')
@UseGuards(JwtGuard)
export class HelpController {
  constructor(private readonly help: HelpService) {}
  @Get('mine') mine(@Req() r: R) { return this.help.mine(r.user); }
  @Get('requests/mine') asked(@Req() r: R) { return this.help.asked(r.user); }
  @Post('requests') ask(@Req() r: R, @Body() b: B) { return this.help.ask(r.user, b ?? {}); }
  @Get('media/:id') async media(@Req() r: R, @Param('id') id: string, @Res() res: Response) {
    const m = await this.help.media(r.user, id);
    res.setHeader('Content-Type', m.mimeType); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'private, max-age=3600'); res.send(Buffer.from(m.data));
  }
}

@Controller('help-center')
@UseGuards(JwtGuard, PermissionGuard)
export class HelpCenterController {
  constructor(private readonly help: HelpService) {}
  @Get('overview') @RequirePermission(EDIT, PUBLISH, REQUESTS) overview() { return this.help.overview(); }
  @Get('panels') @RequirePermission(EDIT) panels() { return this.help.panels(); }
  @Post('panels/:key') @RequirePermission(EDIT) panel(@Req() r: R, @Param('key') key: string, @Body() b: B) { return this.help.setPanel(r.user, key, b ?? {}); }
  @Get('options') @RequirePermission(EDIT) options() { return this.help.options(); }
  @Get('guides') @RequirePermission(EDIT) guides() { return this.help.guides(); }
  @Post('guides') @RequirePermission(EDIT) create(@Req() r: R, @Body() b: B) { return this.help.createGuide(r.user, b ?? {}); }
  @Get('guides/:id') @RequirePermission(EDIT) guide(@Param('id') id: string) { return this.help.guide(id); }
  @Put('guides/:id') @RequirePermission(EDIT) update(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.help.updateGuide(r.user, id, b ?? {}); }
  @Delete('guides/:id') @RequirePermission(EDIT) remove(@Req() r: R, @Param('id') id: string) { return this.help.removeGuide(r.user, id); }
  @Post('guides/:id/topics') @RequirePermission(EDIT) addTopic(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.help.saveTopic(r.user, id, null, b ?? {}); }
  @Put('guides/:id/topics/:tid') @RequirePermission(EDIT) editTopic(@Req() r: R, @Param('id') id: string, @Param('tid') tid: string, @Body() b: B) { return this.help.saveTopic(r.user, id, tid, b ?? {}); }
  @Delete('guides/:id/topics/:tid') @RequirePermission(EDIT) delTopic(@Req() r: R, @Param('id') id: string, @Param('tid') tid: string) { return this.help.removeTopic(r.user, id, tid); }
  @Post('guides/:id/order') @RequirePermission(EDIT) order(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.help.orderTopics(r.user, id, b ?? {}); }
  @Post('guides/:id/publish') @RequirePermission(PUBLISH) publish(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.help.publish(r.user, id, b ?? {}); }
  @Post('guides/:id/archive') @RequirePermission(PUBLISH) archive(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.help.archive(r.user, id, b?.on !== false); }
  @Get('versions') @RequirePermission(EDIT, PUBLISH) versions() { return this.help.versions(); }
  @Get('versions/:id') @RequirePermission(EDIT, PUBLISH) version(@Param('id') id: string) { return this.help.version(id); }
  @Post('versions/:id/restore') @RequirePermission(PUBLISH) restore(@Req() r: R, @Param('id') id: string) { return this.help.restore(r.user, id); }
  @Post('categories') @RequirePermission(EDIT) addCategory(@Req() r: R, @Body() b: B) { return this.help.saveCategory(r.user, null, b ?? {}); }
  @Put('categories/:id') @RequirePermission(EDIT) editCategory(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.help.saveCategory(r.user, id, b ?? {}); }
  @Delete('categories/:id') @RequirePermission(EDIT) delCategory(@Req() r: R, @Param('id') id: string) { return this.help.removeCategory(r.user, id); }
  @Get('media') @RequirePermission(EDIT) media() { return this.help.mediaList(); }
  @Post('media') @RequirePermission(EDIT) @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE + 1, files: 1 } })) upload(@Req() r: R, @UploadedFile() f: UploadedBinary | undefined) { return this.help.upload(r.user, f); }
  @Delete('media/:id') @RequirePermission(EDIT) delMedia(@Req() r: R, @Param('id') id: string) { return this.help.removeMedia(r.user, id); }
  @Get('requests') @RequirePermission(REQUESTS) requests() { return this.help.requests(); }
  @Post('requests/:id') @RequirePermission(REQUESTS) handle(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.help.handle(r.user, id, b ?? {}); }
}

@Module({ imports: [PrismaModule, AccessControlModule], controllers: [HelpController, HelpCenterController], providers: [HelpService] })
export class HelpModule {}
