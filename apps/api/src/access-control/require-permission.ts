import { tr } from '../i18n/index.js';
import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccessControlService } from './access-control.service.js';
import { PERMISSION_KEY } from './permission.constants.js';

// يُمنح الوصول إن امتلك المستخدم أيّاً من هذه الصلاحيات فعلياً (دور أساسي، دور مُسند، تفويض، أو منح مباشر، مع مراعاة السحب).
// مدير النظام يملك كل الصلاحيات دائماً. على المسار الموسوم يحلّ هذا الحارس محلّ @Roles (RolesGuard يتجاوزه)؛
// وغير الموسوم يبقى محكوماً بـ @Roles القديم.
export const RequirePermission = (...keys: string[]) => SetMetadata(PERMISSION_KEY, keys);

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly access: AccessControlService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const keys = this.reflector.get<string[] | undefined>(PERMISSION_KEY, context.getHandler());
    if (!keys || keys.length === 0) return true;
    const user = context.switchToHttp().getRequest<{ user?: { id: string; role: string } }>().user;
    if (!user) throw new ForbiddenException(tr('common:notAuthorized'));
    if (await this.access.has(user, keys)) return true;
    throw new ForbiddenException(tr('common:youDoNotHaveThePermissionRequired'));
  }
}
