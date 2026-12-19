import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSION_KEY } from '../access-control/permission.constants.js';

// الشؤون المالية لموظفي المالية فقط (ولا حتى مدير النظام): كل مسار مالي موسوم بصلاحية يتطلب دور «موظف مالية»،
// ثم يفحص PermissionGuard الصلاحية التفصيلية. مسارات الطالب الخاصة (دفعاته وحسابه) غير موسومة فلا تتأثر.
export const FINANCE_ROLE = 'FINANCE_STAFF';

@Injectable()
export class FinanceStaffGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const keys = this.reflector.get<string[] | undefined>(PERMISSION_KEY, context.getHandler());
    if (!keys?.length) return true;
    const user = context.switchToHttp().getRequest<{ user?: { role?: string; roles?: string[] } }>().user;
    const roles = user?.roles?.length ? user.roles : [user?.role ?? ''];
    if (roles.includes(FINANCE_ROLE)) return true;
    throw new ForbiddenException('الشؤون المالية متاحة لموظفي المالية فقط.');
  }
}
