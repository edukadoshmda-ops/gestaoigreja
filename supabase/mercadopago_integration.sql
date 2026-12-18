-- ============================================================
-- INTEGRAÇÃO MERCADO PAGO - GESTÃO IGREJA (SaaS)
-- Execute este script no SQL Editor do projeto amgpwwdhqtoaxkrvakzg
-- Idempotente: pode ser executado mais de uma vez com segurança.
-- ============================================================

-- 1. Novas colunas em church_subscriptions para Mercado Pago
ALTER TABLE church_subscriptions
  ADD COLUMN IF NOT EXISTS asaas_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS mp_preapproval_id TEXT,
  ADD COLUMN IF NOT EXISTS mp_preference_id TEXT,
  ADD COLUMN IF NOT EXISTS mp_payer_email TEXT,
  ADD COLUMN IF NOT EXISTS mp_status TEXT,
  ADD COLUMN IF NOT EXISTS mp_data JSONB,
  ADD COLUMN IF NOT EXISTS billing_cycle TEXT DEFAULT 'monthly';

ALTER TABLE church_subscriptions
  DROP CONSTRAINT IF EXISTS church_subscriptions_billing_cycle_check;

ALTER TABLE church_subscriptions
  ADD CONSTRAINT church_subscriptions_billing_cycle_check
  CHECK (billing_cycle IN ('monthly', 'annual'));

CREATE INDEX IF NOT EXISTS idx_church_subscriptions_mp_preapproval
  ON church_subscriptions(mp_preapproval_id);

CREATE INDEX IF NOT EXISTS idx_church_subscriptions_mp_preference
  ON church_subscriptions(mp_preference_id);

-- 2. Atualizar histórico de pagamentos (church_subscription_payments)
ALTER TABLE church_subscription_payments
  DROP CONSTRAINT IF EXISTS church_subscription_payments_source_check;

ALTER TABLE church_subscription_payments
  ADD CONSTRAINT church_subscription_payments_source_check
  CHECK (source IN ('manual', 'hotmart', 'asaas', 'mercadopago', 'pix', 'boleto', 'transferencia'));

ALTER TABLE church_subscription_payments
  ADD COLUMN IF NOT EXISTS mp_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS mp_data JSONB;

-- Garante idempotência para webhooks repetidos do Mercado Pago
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_payments_mp_payment_id
  ON church_subscription_payments(mp_payment_id)
  WHERE mp_payment_id IS NOT NULL;

-- 3. Tabela de auditoria de webhooks do Mercado Pago
CREATE TABLE IF NOT EXISTS mercadopago_webhooks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_type TEXT,
  action TEXT,
  data_id TEXT,
  payload JSONB,
  signature_valid BOOLEAN,
  processed BOOLEAN DEFAULT FALSE,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mercadopago_webhooks_data_id
  ON mercadopago_webhooks(data_id);

CREATE INDEX IF NOT EXISTS idx_mercadopago_webhooks_created_at
  ON mercadopago_webhooks(created_at DESC);

ALTER TABLE mercadopago_webhooks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "SuperAdmin full access" ON mercadopago_webhooks;
CREATE POLICY "SuperAdmin full access" ON mercadopago_webhooks
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin')
  );

-- 4. Atualizar RPC get_my_church_subscription_status() mantendo compatibilidade
DROP FUNCTION IF EXISTS get_my_church_subscription_status();
CREATE OR REPLACE FUNCTION get_my_church_subscription_status()
RETURNS TABLE(
  status text,
  blocked boolean,
  asaas_customer_id text,
  mp_preapproval_id text,
  billing_cycle text
)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  my_church_id uuid;
  sub_status text;
  v_asaas_customer_id text;
  v_mp_preapproval_id text;
  v_billing_cycle text;
BEGIN
  SELECT church_id INTO my_church_id FROM profiles WHERE id = auth.uid();
  IF my_church_id IS NULL THEN
    RETURN QUERY SELECT 'ativa'::text, false, null::text, null::text, null::text;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin') THEN
    RETURN QUERY SELECT 'ativa'::text, false, null::text, null::text, null::text;
    RETURN;
  END IF;

  SELECT
    cs.status,
    cs.asaas_customer_id,
    cs.mp_preapproval_id,
    cs.billing_cycle
  INTO
    sub_status,
    v_asaas_customer_id,
    v_mp_preapproval_id,
    v_billing_cycle
  FROM church_subscriptions cs
  WHERE cs.church_id = my_church_id
  LIMIT 1;

  IF sub_status IS NULL THEN
    RETURN QUERY SELECT 'ativa'::text, false, null::text, null::text, null::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT
    sub_status,
    (sub_status IN ('suspensa', 'SUSPENSA', 'inadimplente', 'INADIMPLENTE', 'cancelada', 'CANCELADA')),
    v_asaas_customer_id,
    v_mp_preapproval_id,
    v_billing_cycle;
END;
$$;

SELECT 'Migração Mercado Pago aplicada com sucesso!' AS resultado;
