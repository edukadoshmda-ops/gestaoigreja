-- ============================================================================
-- SECURITY_HARDENING_2026.sql
-- Blindagem de segurança multi-tenant, privilégios, RPCs e plano 'promo'.
-- Execute no SQL Editor do projeto amgpwwdhqtoaxkrvakzg (Supabase).
-- Idempotente: pode ser executado mais de uma vez com segurança.
-- ============================================================================

-- 1. Endurecer trigger handle_new_user() para impedir escalação de privilégio
--    (nunca aceitar 'superadmin', 'admin', 'pastor_admin', 'tesoureiro', etc. via signup)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_full_name TEXT;
  v_role TEXT;
BEGIN
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    NEW.email,
    'Usuário'
  );
  v_role := LOWER(COALESCE(NEW.raw_user_meta_data->>'role', 'membro'));

  IF v_role NOT IN ('membro', 'congregado', 'aluno', 'pastor') THEN
    v_role := 'membro';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, church_id)
  VALUES (NEW.id, NEW.email, v_full_name, v_role, NULL)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  BEGIN
    INSERT INTO public.profiles (id, full_name, role, church_id)
    VALUES (NEW.id, v_full_name, v_role, NULL)
    ON CONFLICT (id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$fn$;

-- 2. Trigger BEFORE UPDATE em profiles para bloquear auto-promoção e troca de igreja
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_caller_role TEXT;
  v_caller_church_id UUID;
  v_jwt_role TEXT;
BEGIN
  -- Permite execuções privilegiadas (SQL Editor, triggers internos, service_role)
  v_jwt_role := current_setting('request.jwt.claim.role', true);
  IF auth.uid() IS NULL OR v_jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT role, church_id INTO v_caller_role, v_caller_church_id
  FROM public.profiles
  WHERE id = auth.uid();

  -- SuperAdmin pode gerenciar qualquer perfil
  IF v_caller_role = 'superadmin' THEN
    RETURN NEW;
  END IF;

  -- Nunca permitir que não-superadmin atribua role = 'superadmin'
  IF NEW.role = 'superadmin' AND NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Acesso negado: não é permitido atribuir o cargo superadmin.';
  END IF;

  -- Bloqueia usuário comum de alterar o próprio role
  IF NEW.id = auth.uid() AND NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Acesso negado: não é permitido alterar o próprio cargo.';
  END IF;

  -- Bloqueia troca de igreja após já estar vinculado
  IF OLD.church_id IS NOT NULL AND NEW.church_id IS DISTINCT FROM OLD.church_id THEN
    RAISE EXCEPTION 'Acesso negado: não é permitido alterar a igreja vinculada ao perfil.';
  END IF;

  -- Alterar role de outro usuário exige liderança na mesma igreja
  IF NEW.id IS DISTINCT FROM auth.uid() AND NEW.role IS DISTINCT FROM OLD.role THEN
    IF v_caller_role NOT IN ('admin', 'pastor', 'pastor_admin')
       OR OLD.church_id IS DISTINCT FROM v_caller_church_id THEN
      RAISE EXCEPTION 'Acesso negado: apenas liderança da mesma igreja pode alterar cargos.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE PROCEDURE public.protect_profile_privileged_fields();

-- 3. Suporte ao plano 'promo' (20 primeiras igrejas / até 300 membros)
ALTER TABLE public.church_subscriptions
  DROP CONSTRAINT IF EXISTS church_subscriptions_subscription_plan_check;

ALTER TABLE public.church_subscriptions
  ADD CONSTRAINT church_subscriptions_subscription_plan_check
  CHECK (subscription_plan IN ('promo', 'starter', 'growth', 'professional', 'enterprise', 'trial'));

CREATE OR REPLACE FUNCTION public.get_member_limit_for_plan(p_plan TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN CASE p_plan
    WHEN 'trial'        THEN 30
    WHEN 'promo'        THEN 300
    WHEN 'starter'      THEN 100
    WHEN 'growth'       THEN 500
    WHEN 'professional' THEN 2000
    WHEN 'enterprise'   THEN 999999
    ELSE 100
  END;
END;
$$;

-- 4. Blindar todas as 5 RPCs SECURITY DEFINER de assinatura (apenas superadmin)
CREATE OR REPLACE FUNCTION public.register_payment_church(p_church_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_sub_id UUID;
  v_amount NUMERIC;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin'
  ) THEN
    RAISE EXCEPTION 'Acesso negado: apenas superadmin';
  END IF;

  SELECT id, plan_amount INTO v_sub_id, v_amount
  FROM church_subscriptions WHERE church_id = p_church_id LIMIT 1;

  INSERT INTO church_subscription_payments (church_id, subscription_id, amount, registered_by, source)
  VALUES (p_church_id, v_sub_id, COALESCE(v_amount, 150), auth.uid(), 'manual');

  UPDATE church_subscriptions
  SET status = 'ativa',
      last_payment_at = NOW(),
      next_due_at = (CURRENT_DATE + INTERVAL '30 days')::date,
      updated_at = NOW()
  WHERE church_id = p_church_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.suspend_church_subscription(p_church_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin'
  ) THEN
    RAISE EXCEPTION 'Acesso negado: apenas superadmin';
  END IF;

  UPDATE church_subscriptions
  SET status = 'suspensa', updated_at = NOW()
  WHERE church_id = p_church_id AND status IN ('ativa', 'inadimplente', 'trial');
END;
$$;

CREATE OR REPLACE FUNCTION public.resume_church_subscription(p_church_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin'
  ) THEN
    RAISE EXCEPTION 'Acesso negado: apenas superadmin';
  END IF;

  UPDATE church_subscriptions
  SET status = 'ativa', updated_at = NOW()
  WHERE church_id = p_church_id AND status IN ('suspensa', 'inadimplente');
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_church_subscription(p_church_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin'
  ) THEN
    RAISE EXCEPTION 'Acesso negado: apenas superadmin';
  END IF;

  UPDATE church_subscriptions
  SET status = 'cancelada', updated_at = NOW()
  WHERE church_id = p_church_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_church_subscription_payments(p_church_id UUID)
RETURNS TABLE (
  id UUID,
  paid_at TIMESTAMPTZ,
  amount NUMERIC,
  registered_by UUID,
  registered_by_name TEXT,
  source TEXT,
  hotmart_transaction_id TEXT,
  notes TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin'
  ) THEN
    RAISE EXCEPTION 'Acesso negado: apenas superadmin';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.paid_at,
    p.amount,
    p.registered_by,
    COALESCE(pr.full_name, pr.name, pr.email, 'Sistema')::TEXT AS registered_by_name,
    p.source,
    p.hotmart_transaction_id,
    p.notes
  FROM church_subscription_payments p
  LEFT JOIN profiles pr ON pr.id = p.registered_by
  WHERE p.church_id = p_church_id
  ORDER BY p.paid_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_payment_church(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.suspend_church_subscription(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.resume_church_subscription(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.cancel_church_subscription(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_church_subscription_payments(UUID) FROM anon;

GRANT EXECUTE ON FUNCTION public.register_payment_church(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.suspend_church_subscription(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resume_church_subscription(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_church_subscription(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_church_subscription_payments(UUID) TO authenticated, service_role;

-- 5. RLS por cargo (role) na tabela financial_transactions
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'financial_transactions'
  ) THEN
    ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "tenant_isolation_financial_transactions" ON public.financial_transactions;
    DROP POLICY IF EXISTS "financial_transactions_role_isolation" ON public.financial_transactions;
    CREATE POLICY "financial_transactions_role_isolation"
      ON public.financial_transactions
      FOR ALL
      USING (
        get_my_role() = 'superadmin'
        OR (
          church_id = get_my_church_id()
          AND get_my_role() IN ('admin', 'pastor', 'pastor_admin', 'tesoureiro', 'secretario')
        )
      )
      WITH CHECK (
        get_my_role() = 'superadmin'
        OR (
          church_id = get_my_church_id()
          AND get_my_role() IN ('admin', 'pastor', 'pastor_admin', 'tesoureiro', 'secretario')
        )
      );
  END IF;
END $$;

SELECT 'Blindagem de segurança 2026 aplicada com sucesso!' AS resultado;
