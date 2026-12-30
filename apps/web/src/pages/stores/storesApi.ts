import { joinList } from '../../i18n';
import type { Tint } from '../hr-admin/hrApi';
export interface Warehouse { id: string; nameAr: string; location: string | null; isActive: boolean }
export interface StoreItem { id: string; code: string; nameAr: string; unit: string; category: string | null; minQty: number; isActive: boolean; total: number; low: boolean; balances: Record<string, number> }
export interface Overview { warehouses: Warehouse[]; categories: string[]; items: StoreItem[] }
export interface Voucher { id: string; number: number; kind: string; warehouse: string; toWarehouse: string | null; date: string; party: string | null; refNo: string | null; note: string | null; by: string | null; requestNumber: number | null; reverses: number | null; reversedBy: number | null; lines: Array<{ itemId: string; code: string; name: string; unit: string; qty: number; counted: number | null }> }
export interface StoreRequest { id: string; number: number; requester: string; purpose: string; status: string; reply: string | null; decidedBy: string | null; on: string; voucherNumber: number | null; lines: Array<{ itemId: string; name: string; unit: string; qty: number }> }
export interface Line { itemId: string; qty: string }
export const VOUCHER: Record<string, [string, Tint]> = { IN: ['إدخال', 'success'], OUT: ['إخراج', 'warning'], TRANSFER: ['نقل', 'info'], COUNT: ['جرد', 'default'] };
export const REQUEST: Record<string, [string, Tint]> = { PENDING: ['بانتظار الموافقة', 'info'], APPROVED: ['موافق عليه - بانتظار الصرف', 'warning'], ISSUED: ['صُرف', 'success'], REJECTED: ['مرفوض', 'error'], CANCELLED: ['ملغى', 'default'] };
export const linesText = (l: Array<{ name: string; qty: number; unit: string }>) => joinList(l.map((x) => `${x.name}: ${Math.abs(x.qty)} ${x.unit}`));
export const toLines = (l: Line[]) => l.filter((x) => x.itemId || x.qty).map((x) => ({ itemId: x.itemId, qty: x.qty === '' ? null : Number(x.qty) }));
