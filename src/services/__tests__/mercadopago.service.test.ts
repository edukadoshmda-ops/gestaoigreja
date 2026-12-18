import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mercadoPagoService } from '../mercadopago.service';
import { supabase } from '@/lib/supabaseClient';

vi.mock('@/lib/supabaseClient', () => ({
  supabase: {
    functions: {
      invoke: vi.fn(),
    },
  },
}));

describe('mercadoPagoService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('initCheckout', () => {
    it('deve iniciar Checkout Pro para super-oferta e retornar URL', async () => {
      const mockResponse = {
        url: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123',
        mode: 'checkout_pro',
        churchId: 'church-1',
        preferenceId: 'pref-123',
      };

      (supabase.functions.invoke as any).mockResolvedValue({
        data: mockResponse,
        error: null,
      });

      const result = await mercadoPagoService.initCheckout({
        churchName: 'Igreja Teste',
        churchSlug: 'igreja-teste',
        adminName: 'Pastor Teste',
        adminEmail: 'pastor@igreja.com',
        planId: 'super-oferta',
      });

      expect(supabase.functions.invoke).toHaveBeenCalledWith('mercadopago-integration', {
        body: {
          action: 'init_checkout',
          churchName: 'Igreja Teste',
          churchSlug: 'igreja-teste',
          adminName: 'Pastor Teste',
          adminEmail: 'pastor@igreja.com',
          planId: 'super-oferta',
        },
      });
      expect(result).toEqual(mockResponse);
    });

    it('deve extrair mensagem de erro do context quando a Edge Function falhar', async () => {
      (supabase.functions.invoke as any).mockResolvedValue({
        data: null,
        error: {
          message: 'Edge Function returned a non-2xx status code',
          context: {
            json: async () => ({ error: 'Este slug já está em uso.' }),
          },
        },
      });

      await expect(
        mercadoPagoService.initCheckout({
          churchName: 'Igreja Teste',
          churchSlug: 'igreja-teste',
          adminName: 'Pastor Teste',
          adminEmail: 'pastor@igreja.com',
          planId: 'starter',
        }),
      ).rejects.toThrow('Este slug já está em uso.');
    });

    it('deve lançar erro quando a URL não for retornada', async () => {
      (supabase.functions.invoke as any).mockResolvedValue({
        data: {},
        error: null,
      });

      await expect(
        mercadoPagoService.initCheckout({
          churchName: 'Igreja Teste',
          churchSlug: 'igreja-teste',
          adminName: 'Pastor Teste',
          adminEmail: 'pastor@igreja.com',
          planId: 'growth',
        }),
      ).rejects.toThrow('Falha ao gerar link de pagamento no Mercado Pago.');
    });
  });

  describe('createPaymentLink', () => {
    it('deve retornar a URL gerada para regularização de pagamento', async () => {
      (supabase.functions.invoke as any).mockResolvedValue({
        data: { url: 'https://mpago.la/12345' },
        error: null,
      });

      const url = await mercadoPagoService.createPaymentLink('church-99');

      expect(supabase.functions.invoke).toHaveBeenCalledWith('mercadopago-integration', {
        body: { action: 'create_link', churchId: 'church-99' },
      });
      expect(url).toBe('https://mpago.la/12345');
    });

    it('deve retornar null quando houver erro na chamada', async () => {
      (supabase.functions.invoke as any).mockResolvedValue({
        data: null,
        error: new Error('Falha de rede'),
      });

      const url = await mercadoPagoService.createPaymentLink('church-99');
      expect(url).toBeNull();
    });
  });

  describe('getSubscriptionStatus', () => {
    it('deve retornar o status da assinatura da igreja', async () => {
      const mockStatus = {
        status: 'ativa',
        subscription_plan: 'starter',
        plan_amount: 199,
        next_due_at: '2027-01-17',
        billing_cycle: 'monthly',
        mp_status: 'authorized',
        mp_preapproval_id: 'pre-123',
      };

      (supabase.functions.invoke as any).mockResolvedValue({
        data: mockStatus,
        error: null,
      });

      const status = await mercadoPagoService.getSubscriptionStatus('church-1');
      expect(status).toEqual(mockStatus);
    });
  });

  describe('cancelSubscription', () => {
    it('deve retornar true quando o cancelamento for confirmado', async () => {
      (supabase.functions.invoke as any).mockResolvedValue({
        data: { success: true, status: 'cancelada' },
        error: null,
      });

      const cancelled = await mercadoPagoService.cancelSubscription('church-1');

      expect(supabase.functions.invoke).toHaveBeenCalledWith('mercadopago-integration', {
        body: { action: 'cancel_subscription', churchId: 'church-1' },
      });
      expect(cancelled).toBe(true);
    });
  });
});
