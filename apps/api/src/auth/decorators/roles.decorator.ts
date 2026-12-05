import {
  SetMetadata,
} from '@nestjs/common';

export const ROLES_KEY =
  'roles';

export const Roles = (
  ...roles: string[]
) =>
  SetMetadata(
    ROLES_KEY,
    roles,
  );

// أدوار اطلاع فقط على مستوى الكنترولر: تُقبل لطلبات القراءة (GET) فقط، وتُهمَل عند وجود @Roles صريح على الدالة نفسها.
export const READ_ONLY_ROLES_KEY = 'readOnlyRoles';

export const ReadOnlyRoles = (...roles: string[]) => SetMetadata(READ_ONLY_ROLES_KEY, roles);
