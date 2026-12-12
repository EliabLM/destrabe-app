import {
  MercadoPagoConfig,
  Preference,
  WebhookSignatureValidator,
} from 'mercadopago';
import type { PrismaClient } from '@prisma/client';
import type { PaymentGateway, WebhookHeaders } from './paymentGateway';

export interface MpGatewayConfig {
  accessToken: string;
  webhookSecret: string;
  sandbox: boolean;
  webhookUrl?: string;
}

export class MercadoPagoGateway implements PaymentGateway {
  private prisma: PrismaClient;
  private config: MpGatewayConfig;

  constructor(prisma: PrismaClient, config: MpGatewayConfig) {
    this.prisma = prisma;
    this.config = config;
  }

  async initPayment(payment: {
    id: string;
    amount: number;
    commission: number;
    operatorAmount: number;
  }): Promise<{ gatewayPaymentId: string; redirectUrl?: string }> {
    const mpConfig = new MercadoPagoConfig({
      accessToken: this.config.accessToken,
    });
    const preferenceClient = new Preference(mpConfig);

    const preference = await preferenceClient.create({
      body: {
        items: [
          {
            id: payment.id,
            title: `Payment ${payment.id}`,
            quantity: 1,
            unit_price: payment.amount,
          },
        ],
        external_reference: payment.id,
        notification_url: this.config.webhookUrl,
      },
    });

    return {
      gatewayPaymentId: preference.id!,
      redirectUrl: this.config.sandbox
        ? preference.sandbox_init_point
        : preference.init_point,
    };
  }

  async processWebhook(
    payload: unknown,
    headers?: WebhookHeaders,
  ): Promise<{
    paymentId: string;
    status: 'CONFIRMED' | 'FAILED' | 'ignored';
    gatewayReference?: string;
  }> {
    const body = payload as Record<string, unknown>;
    const dataId =
      (body?.data as Record<string, unknown> | undefined)?.id ??
      (body?.id as string | undefined);

    const dataIdStr = dataId as string | undefined;

    try {
      WebhookSignatureValidator.validate({
        xSignature: headers?.['x-signature'],
        xRequestId: headers?.['x-request-id'],
        dataId: dataIdStr,
        secret: this.config.webhookSecret,
        toleranceSeconds: 300,
      });
    } catch (err) {
      throw Object.assign(
        new Error(
          `Webhook signature validation failed: ${(err as Error).message}`,
        ),
        { status: 401, code: 'INVALID_SIGNATURE' },
      );
    }

    if (!dataIdStr) {
      throw Object.assign(new Error('Missing data.id in webhook payload'), {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }

    const payment = await this.prisma.payment.findUnique({
      where: { mpPaymentId: dataIdStr },
    });

    if (!payment) {
      throw Object.assign(
        new Error(`Payment not found for mpPaymentId: ${dataIdStr}`),
        {
          status: 404,
          code: 'NOT_FOUND',
        },
      );
    }

    const mpStatus =
      (body?.action as string)?.replace(/^payment\./, '') ??
      (body?.status as string) ??
      '';

    if (['pending', 'in_process', 'in_mediation'].includes(mpStatus)) {
      return { paymentId: payment.id, status: 'ignored' };
    }

    if (mpStatus === 'approved') {
      return {
        paymentId: payment.id,
        status: 'CONFIRMED',
        gatewayReference: dataIdStr,
      };
    }

    if (['rejected', 'cancelled', 'refunded'].includes(mpStatus)) {
      return {
        paymentId: payment.id,
        status: 'FAILED',
        gatewayReference: dataIdStr,
      };
    }

    return { paymentId: payment.id, status: 'ignored' };
  }
}
