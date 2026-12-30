import { tr } from './i18n';
import { joinList, locale } from '../../i18n';
import axios from 'axios';
import type { ReferralOutcome, ReferralTarget, RequestChannel, RequestStatus, ServiceChannel, ServiceOutcome } from '../../api/affairs';

// "Assigned" is a new request that already has an owner but has not been reviewed yet.
export const STATUS_LABEL: Record<RequestStatus, string> = {
  NEW: tr('new2'), ASSIGNED: tr('newAssigned'), IN_PROGRESS: tr('underReview'), WAITING_COMPLETION: tr('waitingForCompletion'),
  REFERRED: tr('waitingForAnotherParty'), ACCEPTED: tr('accepted'), COMPLETED: tr('completed3'), REJECTED: tr('rejected2'), CANCELLED: tr('cancelled3'),
};

export const STATUS_COLOR: Record<RequestStatus, 'default' | 'info' | 'primary' | 'warning' | 'secondary' | 'success' | 'error'> = {
  NEW: 'info', ASSIGNED: 'primary', IN_PROGRESS: 'primary', WAITING_COMPLETION: 'warning', REFERRED: 'secondary',
  ACCEPTED: 'success', COMPLETED: 'success', REJECTED: 'error', CANCELLED: 'default',
};

// Statuses that need a written reason before the change is accepted.
export const REASON_REQUIRED: RequestStatus[] = ['REJECTED', 'CANCELLED', 'REFERRED', 'WAITING_COMPLETION'];

export const EVENT_LABEL: Record<string, string> = {
  CREATED: tr('theRequestWasSubmitted'), ASSIGNED: tr('theRequestWasAssignedToAn'), REASSIGNED: tr('theRequestWasReassigned'),
  STATUS_CHANGED: tr('theRequestStatusChanged'), COMMENT: tr('internalNote'),
  REFERRAL_SENT: tr('referralToAParty'), REFERRAL_ANSWERED: tr('thePartysReply'), REFERRAL_CANCELLED: tr('cancelTheReferral'),
  ATTACHMENT_ADDED: tr('anAttachmentWasAdded'), ATTACHMENT_ARCHIVED: tr('anAttachmentWasArchived'),
  DOCUMENT_ISSUED: tr('aDocumentWasIssued'), DOCUMENT_REVOKED: tr('aDocumentWasCancelled'),
};

export const CHANNEL_LABEL: Record<RequestChannel, string> = { ONLINE: tr('online'), IN_PERSON: tr('inPerson') };
export const SERVICE_CHANNEL_LABEL: Record<ServiceChannel, string> = { ONLINE: tr('online2'), IN_PERSON: tr('inPerson2'), BOTH: tr('onlineAndInPerson') };
export const OUTCOME_SERVICE_LABEL: Record<ServiceOutcome, string> = { NONE: tr('notSet'), DOCUMENT: tr('issueADocument2'), ACTION: tr('carryOutAnAction'), BOTH: tr('documentAndAction') };
export const TARGET_LABEL: Record<ReferralTarget, string> = { ACADEMIC_AFFAIRS: tr('academicAffairs'), FINANCIAL_AFFAIRS: tr('financialAffairs'), COLLEGE: tr('college'), OTHER: tr('otherParty') };
export const MODE_LABEL = { OPINION: tr('opinionApprovalRequest'), EXECUTION: tr('referralForExecution') } as const;
export const EVENT_LABEL_EXTRA: Record<string, string> = { DELAY_NOTED: tr('delayReason3') };
export const REFERRAL_STATUS_LABEL = { PENDING: tr('waitingForAReply'), ANSWERED: tr('answered'), CANCELLED: tr('cancelled') } as const;
export const REFERRAL_OUTCOME_LABEL: Record<ReferralOutcome, string> = { APPROVED: tr('approval'), REJECTED: tr('rejection'), NOTES: tr('notes'), DONE: tr('carriedOut'), NOT_DONE: tr('notCarriedOut'), NEEDS_INFO: tr('requestForMoreInformationOrDocuments') };

export const DOCUMENT_STATUS_LABEL = { ACTIVE: tr('active'), REVOKED: tr('cancelled') } as const;

export const ALLOWED_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function errorText(error: unknown, fallback = tr('theOperationCouldNotBeCompleted')) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return joinList(message);
    if (typeof message === 'string' && error.response?.status !== 413) return message;
    if (error.response?.status === 413) return tr('theFileIsLargerThan5');
    if (!error.response) return tr('couldNotConnectToTheServer');
  }
  return fallback;
}

export function formatDate(value?: string | null, withTime = false) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(locale(), withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(new Date(value));
}

export function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// Client-side pre-check (the server checks the real content again).
export function checkUpload(file: File): string | null {
  if (file.size > MAX_UPLOAD_BYTES) return tr('theFileIsLargerThan5');
  if (file.type && !ALLOWED_UPLOAD_TYPES.includes(file.type)) return tr('fileTypeNotAllowedPdfJpg');
  return null;
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
