export interface ChargeParams {
  amount: number;
  currency: string;
  orderId: string;
  metadata?: Record<string, unknown>;
}

export interface PaymentResult {
  success: boolean;
  gatewayRef?: string;
  gatewayResponse?: Record<string, unknown>;
  failureReason?: string;
}

export interface RefundParams {
  gatewayRef: string;
  amount: number;
  currency: string;
}

export interface RefundResult {
  success: boolean;
  gatewayRef?: string;
  failureReason?: string;
}

export interface PaymentGatewayAdapter {
  readonly name: string;
  charge(params: ChargeParams): Promise<PaymentResult>;
  refund(params: RefundParams): Promise<RefundResult>;
}

export const PAYMENT_GATEWAYS = Symbol('PAYMENT_GATEWAYS');
