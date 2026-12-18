import { supabase } from '@/lib/supabaseClient';

export interface MercadoPagoInitCheckoutPayload {
  churchId?: string;
  churchName: string;
  churchSlug: string;
  adminName: string;
  adminEmail: string;
  cpfCnpj?: string;
  mobilePhone?: string;
  planId: string;
}

export interface MercadoPagoInitCheckoutResponse {
  url: string;
  mode: 'checkout_pro' | 'subscription';
  churchId: string;
  preferenceId?: string;
  preapprovalId?: string;
}

export interface MercadoPagoSubscriptionStatus {
  status: string;
  subscription_plan: string | null;
  plan_amount: number | null;
  next_due_at: string | null;
  billing_cycle: 'monthly' | 'annual' | null;
  mp_status: string | null;
  mp_preapproval_id: string | null;
}

async function extractFunctionError(error: any): Promise<string> {
  let message = error?.message || 'Erro ao comunicar com o Mercado Pago.';
  if (error?.context) {
    try {
      const ctx = error.context.clone ? error.context.clone() : error.context;
      const body = await ctx.json();
      if (body?.error) {
        message = body.error;
      }
    } catch {
      // ignora falha ao ler body do context
    }
  }
  return message;
}

/**
 * Serviço para gerenciar a integração com o Mercado Pago via Supabase Edge Function.
 * As chaves de API (MERCADOPAGO_ACCESS_TOKEN) ficam protegidas nos Secrets do Supabase.
 */
export const mercadoPagoService = {
  /**
   * Inicia checkout híbrido no Mercado Pago:
   * - super-oferta -> Checkout Pro anual (Pix ou até 12x no cartão)
   * - demais planos -> Assinatura mensal recorrente (/preapproval)
   */
  async initCheckout(payload: MercadoPagoInitCheckoutPayload): Promise<MercadoPagoInitCheckoutResponse> {
    const { data, error } = await supabase.functions.invoke('mercadopago-integration', {
      body: {
        action: 'init_checkout',
        ...payload,
      },
    });

    if (error) {
      throw new Error(await extractFunctionError(error));
    }

    if (!data?.url) {
      throw new Error(data?.error || 'Falha ao gerar link de pagamento no Mercado Pago.');
    }

    return data as MercadoPagoInitCheckoutResponse;
  },

  /**
   * Gera um novo link de pagamento avulso via Checkout Pro para regularizar fatura/mensalidade.
   */
  async createPaymentLink(churchId: string): Promise<string | null> {
    try {
      const { data, error } = await supabase.functions.invoke('mercadopago-integration', {
        body: { action: 'create_link', churchId },
      });

      if (error) throw error;
      return data?.url ?? null;
    } catch (error) {
      console.error('Erro ao gerar link de pagamento no Mercado Pago:', error);
      return null;
    }
  },

  /**
   * Consulta o status atual da assinatura da igreja.
   */
  async getSubscriptionStatus(churchId: string): Promise<MercadoPagoSubscriptionStatus | null> {
    try {
      const { data, error } = await supabase.functions.invoke('mercadopago-integration', {
        body: { action: 'get_status', churchId },
      });

      if (error) throw error;
      return data as MercadoPagoSubscriptionStatus;
    } catch (error) {
      console.error('Erro ao buscar status no Mercado Pago:', error);
      return null;
    }
  },

  /**
   * Cancela a assinatura recorrente no Mercado Pago e atualiza o status no banco.
   */
  async cancelSubscription(churchId: string): Promise<boolean> {
    const { data, error } = await supabase.functions.invoke('mercadopago-integration', {
      body: { action: 'cancel_subscription', churchId },
    });

    if (error) {
      throw new Error(await extractFunctionError(error));
    }

    return Boolean(data?.success);
  },
};
