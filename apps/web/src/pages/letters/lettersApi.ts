import type { Tint } from '../hr-admin/hrApi';
export interface LetterRow { id: string; number: string; direction: string; date: string; party: string; subject: string; category: string | null; priority: string; confidential: boolean; status: string; dueOn: string | null; externalNo: string | null; archiveRef: string | null; waiting: string[]; late: boolean }
interface LinkTo { id: string; number: string; subject: string }
export interface Referral { id: string; to: string; from: string | null; instruction: string; dueOn: string | null; status: string; response: string | null; on: string; respondedOn: string | null; mine: boolean }
export interface LetterFull extends LetterRow { summary: string | null; externalDate: string | null; by: string | null; closedOn: string | null; canEdit: boolean; canReopen: boolean; canSecret: boolean; files: Array<{ id: string; fileName: string; sizeBytes: number }>; replyTo: LinkTo | null; replies: LinkTo[]; referrals: Referral[] }
export interface MineLetters { rights: { view: boolean; create: boolean; secret: boolean }; rows: Array<{ id: string; letterId: string; number: string; subject: string; party: string; instruction: string; from: string | null; on: string; dueOn: string | null; status: string; late: boolean }> }
export const DIRECTION: Record<string, [string, Tint]> = { IN: ['وارد', 'info'], OUT: ['صادر', 'success'], INTERNAL: ['داخلي', 'default'] };
export const PRIORITY: Record<string, [string, Tint]> = { NORMAL: ['عادي', 'default'], URGENT: ['عاجل', 'warning'], IMMEDIATE: ['عاجل جداً', 'error'] };
export const STATUS: Record<string, [string, Tint]> = { OPEN: ['مفتوح', 'info'], ARCHIVED: ['مؤرشف', 'default'] };
export const REFERRAL: Record<string, [string, Tint]> = { PENDING: ['بانتظار الردّ', 'warning'], DONE: ['تم الردّ', 'success'] };
