import { tr } from '../i18n/index.js';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { AccessControlService, isAdmin, isSuperAdmin, type Actor } from '../access-control/access-control.service.js';

// الإدارة المركزية لمدير النظام الأعلى، ولمن مُنح صلاحيتها صراحةً (كمكتب الجودة). مدير النظام التشغيلي لا يدخلها تلقائياً.
@Injectable()
export class CentralGate {
  constructor(private readonly access: AccessControlService) {}
  async can(actor: Actor, key: string) { return isSuperAdmin(actor) || (!isAdmin(actor) && (await this.access.has(actor, [key]))); }
  async need(actor: Actor, key: string) { if (!(await this.can(actor, key))) throw new ForbiddenException(tr('system:youDoNotHavePermissionToView')); }
}
