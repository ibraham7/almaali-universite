// واجهة الدفع الإلكتروني (مستقبلاً). لا بوابة مفعّلة الآن؛ كل دفعة اليوم مباشرة (DIRECT) يسجّلها موظف المالية.
// لإضافة بوابة: نفّذ الواجهة وسجّلها في GATEWAYS، ثم يُنشئ webhook الخاص بها دفعة بقناة ONLINE ومعرّف مرجعي externalRef.
export interface PaymentGateway {
  code: string;
  createCheckout(input: { studentId: string; semesterId: string; amount: number; returnUrl: string }): Promise<{ url: string; externalRef: string }>;
  verifyCallback(payload: unknown, signature: string | undefined): Promise<{ externalRef: string; amount: number; paid: boolean } | null>;
}
export const GATEWAYS = new Map<string, PaymentGateway>();
