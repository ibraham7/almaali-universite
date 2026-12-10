import {
    CanActivate,
    ExecutionContext,
    Injectable,
} from '@nestjs/common';

import {
    Reflector,
} from '@nestjs/core';

import { PERMISSION_KEY } from '../../../access-control/permission.constants.js';

import {
    READ_ONLY_ROLES_KEY,
    ROLES_KEY,
} from '../../decorators/roles.decorator.js';

interface AuthenticatedUser {
    id: string;
    email: string;
    role: string;
}

@Injectable()
export class RolesGuard
    implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
    ) { }

    canActivate(
        context: ExecutionContext,
    ): boolean {
        // مسار مُرحَّل لنظام الصلاحيات: يقرّر PermissionGuard بدل @Roles.
        if (this.reflector.get<string[] | undefined>(PERMISSION_KEY, context.getHandler())?.length) return true;

        const requiredRoles =
            this.reflector.getAllAndOverride<
                string[]
            >(
                ROLES_KEY,
                [
                    context.getHandler(),
                    context.getClass(),
                ],
            );

        if (
            !requiredRoles ||
            requiredRoles.length === 0
        ) {
            return true;
        }

        const request =
            context
                .switchToHttp()
                .getRequest<{
                    user?: AuthenticatedUser;
                    method?: string;
                }>();

        const user =
            request.user;

        if (!user) {
            return false;
        }

        if (requiredRoles.includes(user.role)) return true;

        // دور اطلاع فقط: للقراءة (GET) فقط وعلى الدوال التي لا تحدد @Roles خاصاً بها.
        const handlerHasOwnRoles = this.reflector.get<string[]>(ROLES_KEY, context.getHandler());
        if (!handlerHasOwnRoles && request.method === 'GET') {
            const readOnly = this.reflector.get<string[]>(READ_ONLY_ROLES_KEY, context.getClass()) ?? [];
            return readOnly.includes(user.role);
        }

        return false;
    }
}