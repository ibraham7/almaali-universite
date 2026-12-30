import { tr } from '../i18n/index.js';
import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSION_KEY } from '../access-control/permission.constants.js';
import { AccessControlService } from '../access-control/access-control.service.js';
import { isAdminAccount } from '../access-control/account-types.js';

// قاعدة الوصول للشؤون المالية:
// - موظف المالية (بالإسناد أو بتفويض الدور): يعمل بحسب صلاحياته المالية.
// - غيره (ومنهم مدير النظام): بالمنح الصريح فقط — دور مسند أو تفويض أو منح مباشر. صلاحيات مدير النظام الشاملة
//   لا تفتح المالية، عدا «المؤشرات المالية العامة» (لوحة متابعة الوحدة للاطلاع فقط).
export const FINANCE_ROLE = 'FINANCE_STAFF';
export const FINANCE_INDICATORS = 'finance.indicators.view';

type FinanceUser = { id: string; role?: string; roles?: string[] };

export async function financeAccess(access: AccessControlService, user: FinanceUser) {
  const staff = (user.roles?.length ? user.roles : [user.role ?? '']).includes(FINANCE_ROLE);
  const eff = await access.effective(user.id);
  const admin = isAdminAccount(eff.user.legacyRole);
  const keys = new Set<string>();
  for (const item of eff.items) {
    if (!item.key.startsWith('finance.') || item.denied || !item.sources.length) continue;
    const explicit = item.sources.some((s) => s.type !== 'BASE' || !admin);
    if (explicit || (admin && (staff || item.key === FINANCE_INDICATORS))) keys.add(item.key);
  }
  return { staff, keys };
}

@Injectable()
export class FinanceStaffGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly access: AccessControlService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.get<string[] | undefined>(PERMISSION_KEY, context.getHandler());
    // مسارات الطالب الخاصة (دفعاته وحسابه) ومسار معرفة الوصول غير موسومة فلا تتأثر.
    if (!required?.length) return true;
    const user = context.switchToHttp().getRequest<{ user?: FinanceUser }>().user;
    if (!user) throw new ForbiddenException(tr('common:notAuthorized'));
    const { keys } = await financeAccess(this.access, user);
    if (required.some((k) => keys.has(k))) return true;
    throw new ForbiddenException(tr('finance:financialAffairsIsAvailableOnlyToFinance'));
  }
}
