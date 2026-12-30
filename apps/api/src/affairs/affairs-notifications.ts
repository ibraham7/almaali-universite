// In-system notifications. The helpers write rows inside the same transaction as the action, so a notification
// exists exactly when the action happened. Recipients read them through AffairsNotificationsService.
// The writer is shared by every module (notifications/notify.ts); it is re-exported here for the affairs code.
import { trLater, type Text } from '../i18n/index.js';
import type { NotificationInput } from '../notifications/notify.js';
import { withRoles } from '../access-control/account-types.js';
export { notifyUsers, type NotificationInput } from '../notifications/notify.js';

// Active unit managers; when none has been named yet, the system admins, so a request never waits unseen.
export async function managerRecipients(tx: any): Promise<string[]> {
  const managers = await tx.affairsStaff.findMany({ where: { isManager: true, isActive: true, user: { status: 'ACTIVE' } }, select: { userId: true } });
  if (managers.length > 0) return managers.map((m: { userId: string }) => m.userId);
  const admins = await tx.user.findMany({ where: { ...withRoles(['SYSTEM_ADMIN']), status: 'ACTIVE' }, select: { id: true } });
  return admins.map((a: { id: string }) => a.id);
}

const STATUS_TITLE: Record<string, Text> = {
  IN_PROGRESS: trLater('students:theReviewOfYourRequestHasStarted'),
  WAITING_COMPLETION: trLater('students:yourRequestNeedsToBeCompleted'),
  REFERRED: trLater('students:yourRequestHasBeenReferredToAnother'),
  ACCEPTED: trLater('students:yourRequestHasBeenApproved'),
  COMPLETED: trLater('students:yourRequestIsComplete'),
  REJECTED: trLater('students:yourRequestWasRejected'),
  CANCELLED: trLater('students:yourRequestHasBeenCancelled'),
};

// Message to the student when the status of their request changes. `note` is the reason the staff member wrote.
export function studentStatusMessage(number: string, to: string, note?: string | null, fromReferral = false): NotificationInput {
  const title = fromReferral && to === 'IN_PROGRESS' ? trLater('students:yourRequestIsBackWithTheResponsible') : STATUS_TITLE[to] ?? trLater('students:theStatusOfYourRequestHasChanged');
  const showNote = ['WAITING_COMPLETION', 'REJECTED', 'CANCELLED'].includes(to) && note?.trim();
  return { kind: 'REQUEST_STATUS', title, body: trLater('students:requestNumberV1', { number, v1: showNote ? ` — ${note!.trim()}` : '' }) };
}
