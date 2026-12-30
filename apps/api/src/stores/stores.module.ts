import { tr } from '../i18n/index.js';
import { Body, Controller, Delete, ForbiddenException, Get, Module, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { StoresService } from './stores.service.js';

type R = { user: Actor }; type B = Record<string, unknown>;
const VIEW = 'stores.stock.view'; const ITEMS = 'stores.items.manage'; const VOUCH = 'stores.vouchers.create'; const APPROVE = 'stores.requests.approve';

@Controller('stores')
@UseGuards(JwtGuard, PermissionGuard)
export class StoresController {
  constructor(private readonly stores: StoresService) {}
  // طلبات الموظف نفسه: لكل الموظفين دون الطلاب.
  private staff(r: R) { if (r.user.role === 'STUDENT') throw new ForbiddenException(tr('stores:thisServiceIsForEmployees')); return r.user; }
  @Get('mine/catalog') catalog(@Req() r: R) { this.staff(r); return this.stores.catalog(); }
  @Get('mine/requests') mine(@Req() r: R) { return this.stores.myRequests(this.staff(r)); }
  @Post('mine/requests') ask(@Req() r: R, @Body() b: B) { return this.stores.ask(this.staff(r), b ?? {}); }
  @Delete('mine/requests/:id') cancel(@Req() r: R, @Param('id') id: string) { return this.stores.cancel(this.staff(r), id); }

  @Get() @RequirePermission(VIEW, ITEMS, VOUCH, APPROVE) overview() { return this.stores.overview(); }
  @Post('warehouses') @RequirePermission(ITEMS) addWarehouse(@Body() b: B) { return this.stores.saveWarehouse(b ?? {}); }
  @Put('warehouses/:id') @RequirePermission(ITEMS) editWarehouse(@Param('id') id: string, @Body() b: B) { return this.stores.saveWarehouse(b ?? {}, id); }
  @Post('items') @RequirePermission(ITEMS) addItem(@Body() b: B) { return this.stores.saveItem(b ?? {}); }
  @Put('items/:id') @RequirePermission(ITEMS) editItem(@Param('id') id: string, @Body() b: B) { return this.stores.saveItem(b ?? {}, id); }
  @Get('vouchers') @RequirePermission(VIEW, VOUCH) vouchers(@Query() q: Record<string, string>) { return this.stores.vouchers(q); }
  @Post('vouchers') @RequirePermission(VOUCH) create(@Req() r: R, @Body() b: B) { return this.stores.create(r.user, b ?? {}); }
  @Post('vouchers/:id/reverse') @RequirePermission(VOUCH) reverse(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.stores.reverse(r.user, id, b ?? {}); }
  @Get('requests') @RequirePermission(VIEW, VOUCH, APPROVE) requests(@Query() q: Record<string, string>) { return this.stores.requests(q); }
  @Post('requests/:id/decide') @RequirePermission(APPROVE) decide(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.stores.decide(r.user, id, b ?? {}); }
  @Post('requests/:id/issue') @RequirePermission(VOUCH) issue(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.stores.issue(r.user, id, b ?? {}); }
}

@Module({ imports: [PrismaModule, AccessControlModule], controllers: [StoresController], providers: [StoresService] })
export class StoresModule {}
