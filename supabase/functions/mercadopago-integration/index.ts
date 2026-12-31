import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MERCADOPAGO_ACCESS_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN") ?? "";
const MERCADOPAGO_WEBHOOK_SECRET = Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET") ?? "";
const APP_URL = (Deno.env.get("APP_URL") ?? "https://church-gest-oficial.com.br").replace(/\/+$/, "");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const MP_API_BASE = "https://api.mercadopago.com";
const IS_TEST_MODE = MERCADOPAGO_ACCESS_TOKEN.startsWith("TEST-");

const defaultHeaders = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-signature, x-request-id",
};

const FRONTEND_ACTIONS = new Set([
  "init_checkout",
  "create_link",
  "get_status",
  "cancel_subscription",
]);

interface PlanSpec {
  dbPlan: "starter" | "growth" | "professional" | "enterprise";
  billingCycle: "monthly" | "annual";
  chargeAmount: number;
  monthlyEquivalent: number;
  days: number;
  title: string;
}

const PLANS_CATALOG: Record<string, PlanSpec> = {
  "super-oferta": {
    dbPlan: "starter",
    billingCycle: "annual",
    chargeAmount: 1800,
    monthlyEquivalent: 150,
    days: 365,
    title: "Gestão Igreja - Super Oferta Anual (1º Ano)",
  },
  promo: {
    dbPlan: "starter",
    billingCycle: "annual",
    chargeAmount: 1800,
    monthlyEquivalent: 150,
    days: 365,
    title: "Gestão Igreja - Super Oferta Anual (1º Ano)",
  },
  starter: {
    dbPlan: "starter",
    billingCycle: "monthly",
    chargeAmount: 199,
    monthlyEquivalent: 199,
    days: 30,
    title: "Gestão Igreja - Plano Starter (Mensal)",
  },
  growth: {
    dbPlan: "growth",
    billingCycle: "monthly",
    chargeAmount: 299,
    monthlyEquivalent: 299,
    days: 30,
    title: "Gestão Igreja - Plano Growth (Mensal)",
  },
  professional: {
    dbPlan: "professional",
    billingCycle: "monthly",
    chargeAmount: 499,
    monthlyEquivalent: 499,
    days: 30,
    title: "Gestão Igreja - Plano Professional (Mensal)",
  },
  enterprise: {
    dbPlan: "enterprise",
    billingCycle: "monthly",
    chargeAmount: 1200,
    monthlyEquivalent: 1200,
    days: 30,
    title: "Gestão Igreja - Plano Enterprise (Mensal)",
  },
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: defaultHeaders,
  });
}

function buildExternalRef(churchId: string, planKey: string, billingCycle: "monthly" | "annual"): string {
  return `church:${churchId}|plan:${planKey}|cycle:${billingCycle}`;
}

function parseExternalRef(ref?: string | null): {
  churchId?: string;
  planKey?: string;
  billingCycle?: "monthly" | "annual";
} {
  if (!ref) return {};
  const result: { churchId?: string; planKey?: string; billingCycle?: "monthly" | "annual" } = {};
  for (const part of ref.split("|")) {
    const [k, v] = part.split(":");
    if (k === "church" && v) result.churchId = v;
    if (k === "plan" && v) result.planKey = v;
    if (k === "cycle" && (v === "monthly" || v === "annual")) result.billingCycle = v;
  }
  return result;
}

function addDaysIsoDate(days: number): string {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return date.toISOString().split("T")[0];
}

async function mpFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${MP_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${MERCADOPAGO_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.message ||
      data?.error ||
      (Array.isArray(data?.cause) && data.cause[0]?.description) ||
      `Erro Mercado Pago (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyMercadoPagoSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
}): Promise<boolean> {
  const { xSignature, xRequestId, dataId, secret } = params;
  if (!secret) return true;
  if (!xSignature) return false;

  let ts = "";
  let v1 = "";
  for (const part of xSignature.split(",")) {
    const [rawKey, rawVal] = part.split("=");
    const key = rawKey?.trim();
    const val = rawVal?.trim();
    if (key === "ts" && val) ts = val;
    if (key === "v1" && val) v1 = val.toLowerCase();
  }
  if (!ts || !v1) return false;

  const manifestParts: string[] = [];
  if (dataId) manifestParts.push(`id:${dataId.toLowerCase()}`);
  if (xRequestId) manifestParts.push(`request-id:${xRequestId}`);
  manifestParts.push(`ts:${ts}`);
  const manifest = `${manifestParts.join(";")};`;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(manifest));
  const computedHex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toLowerCase();

  return timingSafeEqualHex(computedHex, v1);
}

async function createCheckoutProPreference(params: {
  churchId: string;
  churchName: string;
  planKey: string;
  title: string;
  amount: number;
  billingCycle: "monthly" | "annual";
  payerEmail?: string;
  payerName?: string;
  notificationUrl: string;
}): Promise<{ id: string; init_point: string; sandbox_init_point?: string }> {
  const externalRef = buildExternalRef(params.churchId, params.planKey, params.billingCycle);
  const returnBase = `${APP_URL}/pagamento/retorno?church=${encodeURIComponent(params.churchId)}&type=checkout_pro`;

  return await mpFetch("/checkout/preferences", {
    method: "POST",
    body: JSON.stringify({
      items: [
        {
          id: `${params.planKey}-${params.churchId}`,
          title: `${params.title} - ${params.churchName}`,
          quantity: 1,
          currency_id: "BRL",
          unit_price: Number(params.amount),
        },
      ],
      payer: {
        email: params.payerEmail,
        name: params.payerName,
      },
      payment_methods: {
        installments: 12,
      },
      back_urls: {
        success: `${returnBase}&status=approved`,
        pending: `${returnBase}&status=pending`,
        failure: `${returnBase}&status=failure`,
      },
      auto_return: "approved",
      external_reference: externalRef,
      notification_url: params.notificationUrl,
      statement_descriptor: "GESTAO IGREJA",
    }),
  });
}

async function recordMpPaymentIdempotent(
  supabaseClient: any,
  params: {
    churchId: string;
    subscriptionId?: string | null;
    mpPaymentId: string;
    amount: number;
    mpData: unknown;
    notes: string;
    daysToAdd: number;
    mpStatus: string;
  },
) {
  const { data: existing } = await supabaseClient
    .from("church_subscription_payments")
    .select("id")
    .eq("mp_payment_id", params.mpPaymentId)
    .maybeSingle();

  if (existing) {
    return { duplicated: true };
  }

  const { error: insertError } = await supabaseClient
    .from("church_subscription_payments")
    .insert({
      church_id: params.churchId,
      subscription_id: params.subscriptionId ?? null,
      amount: params.amount,
      source: "mercadopago",
      mp_payment_id: params.mpPaymentId,
      mp_data: params.mpData,
      notes: params.notes,
    });

  if (insertError) {
    // 23505 = unique violation (concurrent duplicate webhook)
    if (insertError.code === "23505") {
      return { duplicated: true };
    }
    throw insertError;
  }

  await supabaseClient
    .from("church_subscriptions")
    .update({
      status: "ativa",
      last_payment_at: new Date().toISOString(),
      next_due_at: addDaysIsoDate(params.daysToAdd),
      mp_status: params.mpStatus,
      mp_data: params.mpData,
      updated_at: new Date().toISOString(),
    })
    .eq("church_id", params.churchId);

  return { duplicated: false };
}

async function resolveChurchIdFromContext(
  supabaseClient: any,
  opts: { externalReference?: string | null; preapprovalId?: string | null },
): Promise<{ churchId: string | null; parsedRef: ReturnType<typeof parseExternalRef> }> {
  const parsedRef = parseExternalRef(opts.externalReference);
  if (parsedRef.churchId) {
    return { churchId: parsedRef.churchId, parsedRef };
  }
  if (opts.preapprovalId) {
    const { data: sub } = await supabaseClient
      .from("church_subscriptions")
      .select("church_id, billing_cycle, subscription_plan")
      .eq("mp_preapproval_id", opts.preapprovalId)
      .maybeSingle();
    if (sub?.church_id) {
      return {
        churchId: sub.church_id,
        parsedRef: {
          churchId: sub.church_id,
          planKey: sub.subscription_plan,
          billingCycle: sub.billing_cycle,
        },
      };
    }
  }
  return { churchId: null, parsedRef };
}

async function handleInitCheckout(supabaseClient: any, body: any) {
  const {
    churchId: existingChurchId,
    churchName,
    churchSlug,
    adminEmail,
    adminName,
    planId,
  } = body;

  const planKey = typeof planId === "string" && PLANS_CATALOG[planId] ? planId : "starter";
  const plan = PLANS_CATALOG[planKey];

  if (!adminEmail || (!existingChurchId && (!churchName || !churchSlug))) {
    return jsonResponse(
      { error: "Dados obrigatórios ausentes: nome da igreja, slug e e-mail do administrador." },
      400,
    );
  }

  let churchId = existingChurchId as string | undefined;
  let resolvedChurchName = String(churchName ?? "").trim();

  if (churchId) {
    const { data: existingChurch, error: fetchErr } = await supabaseClient
      .from("churches")
      .select("id, name")
      .eq("id", churchId)
      .single();
    if (fetchErr || !existingChurch) {
      return jsonResponse({ error: "Igreja não encontrada." }, 404);
    }
    resolvedChurchName = resolvedChurchName || existingChurch.name;
  } else {
    const normalizedSlug = String(churchSlug).trim().toLowerCase();
    const normalizedEmailCheck = String(adminEmail).trim().toLowerCase();
    const { data: newChurch, error: churchError } = await supabaseClient
      .from("churches")
      .insert({ name: resolvedChurchName, slug: normalizedSlug })
      .select()
      .single();

    if (churchError) {
      if (churchError.code === "23505") {
        // Permite retomar checkout abandonado pelo mesmo e-mail se a igreja ainda não foi paga
        const { data: existingBySlug } = await supabaseClient
          .from("churches")
          .select("id, name")
          .eq("slug", normalizedSlug)
          .maybeSingle();

        if (existingBySlug?.id) {
          const { data: existingSub } = await supabaseClient
            .from("church_subscriptions")
            .select("status, last_payment_at, mp_payer_email")
            .eq("church_id", existingBySlug.id)
            .maybeSingle();

          const canResume =
            existingSub &&
            existingSub.status === "inadimplente" &&
            !existingSub.last_payment_at &&
            String(existingSub.mp_payer_email ?? "").trim().toLowerCase() === normalizedEmailCheck;

          if (canResume) {
            churchId = existingBySlug.id;
            resolvedChurchName = resolvedChurchName || existingBySlug.name;
          } else {
            return jsonResponse(
              { error: "Este slug (URL da igreja) já está em uso. Escolha outro identificador." },
              400,
            );
          }
        } else {
          return jsonResponse(
            { error: "Este slug (URL da igreja) já está em uso. Escolha outro identificador." },
            400,
          );
        }
      } else {
        throw churchError;
      }
    } else {
      churchId = newChurch.id;

      // Vincula perfil recém-criado à igreja se ainda não estiver vinculado
      await supabaseClient
        .from("profiles")
        .update({ church_id: churchId })
        .eq("email", normalizedEmailCheck)
        .is("church_id", null);
    }
  }

  const normalizedEmail = String(adminEmail).trim();
  const notificationUrl = `${SUPABASE_URL}/functions/v1/mercadopago-integration?source_news=webhooks`;

  await supabaseClient
    .from("church_subscriptions")
    .update({
      status: "inadimplente",
      subscription_plan: plan.dbPlan,
      plan_amount: plan.monthlyEquivalent,
      billing_cycle: plan.billingCycle,
      mp_payer_email: normalizedEmail,
      mp_status: "pending",
      updated_at: new Date().toISOString(),
    })
    .eq("church_id", churchId);

  if (plan.billingCycle === "annual") {
    const pref = await createCheckoutProPreference({
      churchId: churchId!,
      churchName: resolvedChurchName,
      planKey,
      title: plan.title,
      amount: plan.chargeAmount,
      billingCycle: "annual",
      payerEmail: normalizedEmail,
      payerName: adminName,
      notificationUrl,
    });

    await supabaseClient
      .from("church_subscriptions")
      .update({ mp_preference_id: pref.id, mp_data: pref })
      .eq("church_id", churchId);

    const checkoutUrl = IS_TEST_MODE ? (pref.sandbox_init_point || pref.init_point) : pref.init_point;
    return jsonResponse({
      url: checkoutUrl,
      mode: "checkout_pro",
      churchId,
      preferenceId: pref.id,
    });
  }

  const externalRef = buildExternalRef(churchId!, planKey, "monthly");
  const backUrl = `${APP_URL}/pagamento/retorno?type=subscription&church=${encodeURIComponent(churchId!)}`;

  const preapproval = await mpFetch<{
    id: string;
    init_point: string;
    sandbox_init_point?: string;
    status: string;
  }>("/preapproval", {
    method: "POST",
    body: JSON.stringify({
      reason: `${plan.title} - ${resolvedChurchName}`,
      external_reference: externalRef,
      payer_email: normalizedEmail,
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: plan.chargeAmount,
        currency_id: "BRL",
      },
      back_url: backUrl,
      status: "pending",
    }),
  });

  await supabaseClient
    .from("church_subscriptions")
    .update({
      mp_preapproval_id: preapproval.id,
      mp_status: preapproval.status ?? "pending",
      mp_data: preapproval,
    })
    .eq("church_id", churchId);

  const checkoutUrl = IS_TEST_MODE
    ? (preapproval.sandbox_init_point || preapproval.init_point)
    : preapproval.init_point;

  return jsonResponse({
    url: checkoutUrl,
    mode: "subscription",
    churchId,
    preapprovalId: preapproval.id,
  });
}

async function handleCreateLink(req: Request, supabaseClient: any, body: any) {
  const { churchId } = body;
  if (!churchId) {
    return jsonResponse({ error: "churchId é obrigatório." }, 400);
  }

  // Exige autenticação e vínculo com a igreja (ou superadmin)
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse({ error: "Autenticação necessária." }, 401);
  }
  const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
  if (userError || !userData?.user) {
    return jsonResponse({ error: "Sessão inválida." }, 401);
  }
  const { data: callerProfile } = await supabaseClient
    .from("profiles")
    .select("role, church_id")
    .eq("id", userData.user.id)
    .maybeSingle();

  const canCreateLink =
    callerProfile?.role === "superadmin" || callerProfile?.church_id === churchId;
  if (!canCreateLink) {
    return jsonResponse({ error: "Sem permissão para gerar link desta igreja." }, 403);
  }

  const { data: sub, error: subErr } = await supabaseClient
    .from("church_subscriptions")
    .select("church_id, subscription_plan, plan_amount, billing_cycle, mp_payer_email, churches(name)")
    .eq("church_id", churchId)
    .maybeSingle();

  if (subErr || !sub) {
    return jsonResponse({ error: "Assinatura da igreja não encontrada." }, 404);
  }

  const isAnnual = sub.billing_cycle === "annual" || (sub.plan_amount != null && Number(sub.plan_amount) <= 150);
  const billingCycle: "monthly" | "annual" = isAnnual ? "annual" : "monthly";
  const chargeAmount = isAnnual && Number(sub.plan_amount ?? 150) <= 150
    ? 1800
    : Number(sub.plan_amount || 199);
  const planKey = isAnnual ? "super-oferta" : (sub.subscription_plan || "starter");
  const churchName = (sub.churches as any)?.name ?? "Igreja";
  const notificationUrl = `${SUPABASE_URL}/functions/v1/mercadopago-integration?source_news=webhooks`;

  const pref = await createCheckoutProPreference({
    churchId,
    churchName,
    planKey,
    title: isAnnual ? "Renovação Anual Gestão Igreja" : `Mensalidade Plano ${planKey.toUpperCase()}`,
    amount: chargeAmount,
    billingCycle,
    payerEmail: sub.mp_payer_email ?? undefined,
    notificationUrl,
  });

  await supabaseClient
    .from("church_subscriptions")
    .update({
      mp_preference_id: pref.id,
      updated_at: new Date().toISOString(),
    })
    .eq("church_id", churchId);

  const checkoutUrl = IS_TEST_MODE ? (pref.sandbox_init_point || pref.init_point) : pref.init_point;
  return jsonResponse({ url: checkoutUrl, preferenceId: pref.id });
}

async function handleGetStatus(supabaseClient: any, body: any) {
  const { churchId } = body;
  if (!churchId) {
    return jsonResponse({ error: "churchId é obrigatório." }, 400);
  }

  const { data: sub, error } = await supabaseClient
    .from("church_subscriptions")
    .select("status, subscription_plan, plan_amount, next_due_at, billing_cycle, mp_status, mp_preapproval_id")
    .eq("church_id", churchId)
    .maybeSingle();

  if (error || !sub) {
    return jsonResponse({ error: "Assinatura não encontrada." }, 404);
  }

  let liveMpStatus = sub.mp_status;
  if (sub.mp_preapproval_id) {
    try {
      const mpSub = await mpFetch<{ status?: string }>(`/preapproval/${sub.mp_preapproval_id}`);
      if (mpSub?.status) liveMpStatus = mpSub.status;
    } catch {
      // Ignora erro de consulta ao vivo e retorna estado local do banco
    }
  }

  return jsonResponse({
    ...sub,
    mp_status: liveMpStatus,
  });
}

async function handleCancelSubscription(req: Request, supabaseClient: any, body: any) {
  const { churchId } = body;
  if (!churchId) {
    return jsonResponse({ error: "churchId é obrigatório." }, 400);
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse({ error: "Autenticação necessária." }, 401);
  }

  const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
  if (userError || !userData?.user) {
    return jsonResponse({ error: "Sessão inválida." }, 401);
  }

  const { data: profile } = await supabaseClient
    .from("profiles")
    .select("role, church_id")
    .eq("id", userData.user.id)
    .maybeSingle();

  const isAuthorized =
    profile?.role === "superadmin" ||
    (profile?.church_id === churchId &&
      ["admin", "pastor", "pastor_admin"].includes(profile?.role ?? ""));

  if (!isAuthorized) {
    return jsonResponse({ error: "Sem permissão para cancelar esta assinatura." }, 403);
  }

  const { data: sub } = await supabaseClient
    .from("church_subscriptions")
    .select("mp_preapproval_id")
    .eq("church_id", churchId)
    .maybeSingle();

  if (sub?.mp_preapproval_id) {
    await mpFetch(`/preapproval/${sub.mp_preapproval_id}`, {
      method: "PUT",
      body: JSON.stringify({ status: "cancelled" }),
    });
  }

  await supabaseClient
    .from("church_subscriptions")
    .update({
      status: "cancelada",
      mp_status: "cancelled",
      updated_at: new Date().toISOString(),
    })
    .eq("church_id", churchId);

  return jsonResponse({ success: true, status: "cancelada" });
}

async function handleWebhook(req: Request, supabaseClient: any, body: any) {
  const url = new URL(req.url);
  const dataId =
    url.searchParams.get("data.id") ||
    url.searchParams.get("id") ||
    (body?.data?.id != null ? String(body.data.id) : null) ||
    (body?.id != null ? String(body.id) : null);

  const eventType = String(
    body?.type || url.searchParams.get("topic") || url.searchParams.get("type") || "",
  );
  const mpAction = body?.action ? String(body.action) : null;

  const signatureValid = await verifyMercadoPagoSignature({
    xSignature: req.headers.get("x-signature"),
    xRequestId: req.headers.get("x-request-id"),
    dataId,
    secret: MERCADOPAGO_WEBHOOK_SECRET,
  });

  let webhookLogId: string | null = null;
  try {
    const { data: logRow } = await supabaseClient
      .from("mercadopago_webhooks")
      .insert({
        event_type: eventType,
        action: mpAction,
        data_id: dataId,
        payload: body,
        signature_valid: signatureValid,
        processed: false,
      })
      .select("id")
      .single();
    webhookLogId = logRow?.id ?? null;
  } catch {
    // Tabela de log opcional antes da migração
  }

  if (!signatureValid) {
    return jsonResponse({ error: "Assinatura do webhook inválida." }, 401);
  }

  if (!dataId) {
    return jsonResponse({ received: true, ignored: "Sem data.id" }, 200);
  }

  try {
    if (eventType === "payment") {
      const payment = await mpFetch<any>(`/v1/payments/${dataId}`);
      const { churchId, parsedRef } = await resolveChurchIdFromContext(supabaseClient, {
        externalReference: payment.external_reference,
        preapprovalId: payment.metadata?.preapproval_id ?? null,
      });

      if (churchId && payment.status === "approved") {
        const { data: sub } = await supabaseClient
          .from("church_subscriptions")
          .select("id, billing_cycle")
          .eq("church_id", churchId)
          .maybeSingle();

        const isAnnual =
          parsedRef.billingCycle === "annual" || sub?.billing_cycle === "annual";
        const daysToAdd = isAnnual ? 365 : 30;

        await recordMpPaymentIdempotent(supabaseClient, {
          churchId,
          subscriptionId: sub?.id,
          mpPaymentId: String(payment.id),
          amount: Number(payment.transaction_amount ?? 0),
          mpData: payment,
          notes: `Pagamento aprovado via Mercado Pago (${payment.payment_method_id || "mp"})`,
          daysToAdd,
          mpStatus: payment.status,
        });
      }
    } else if (eventType === "subscription_preapproval") {
      const preapproval = await mpFetch<any>(`/preapproval/${dataId}`);
      const { churchId } = await resolveChurchIdFromContext(supabaseClient, {
        externalReference: preapproval.external_reference,
        preapprovalId: preapproval.id,
      });

      if (churchId) {
        const mpStatus = String(preapproval.status ?? "");
        const updateData: Record<string, unknown> = {
          mp_preapproval_id: preapproval.id,
          mp_status: mpStatus,
          mp_data: preapproval,
          updated_at: new Date().toISOString(),
        };

        if (mpStatus === "authorized") {
          updateData.status = "ativa";
          updateData.next_due_at = addDaysIsoDate(30);
        } else if (mpStatus === "paused") {
          updateData.status = "suspensa";
        } else if (mpStatus === "cancelled") {
          updateData.status = "cancelada";
        }

        await supabaseClient
          .from("church_subscriptions")
          .update(updateData)
          .eq("church_id", churchId);
      }
    } else if (eventType === "subscription_authorized_payment") {
      const authPayment = await mpFetch<any>(`/authorized_payments/${dataId}`);
      const { churchId } = await resolveChurchIdFromContext(supabaseClient, {
        externalReference: authPayment.external_reference,
        preapprovalId: authPayment.preapproval_id,
      });

      const isApproved =
        authPayment.status === "processed" ||
        authPayment.payment?.status === "approved";

      if (churchId && isApproved) {
        const { data: sub } = await supabaseClient
          .from("church_subscriptions")
          .select("id")
          .eq("church_id", churchId)
          .maybeSingle();

        const mpPaymentId = String(authPayment.payment?.id ?? authPayment.id);
        await recordMpPaymentIdempotent(supabaseClient, {
          churchId,
          subscriptionId: sub?.id,
          mpPaymentId,
          amount: Number(authPayment.transaction_amount ?? 0),
          mpData: authPayment,
          notes: "Cobrança recorrente aprovada via Mercado Pago",
          daysToAdd: 30,
          mpStatus: "authorized",
        });
      }
    }

    if (webhookLogId) {
      await supabaseClient
        .from("mercadopago_webhooks")
        .update({ processed: true })
        .eq("id", webhookLogId);
    }

    return jsonResponse({ received: true }, 200);
  } catch (err: any) {
    if (webhookLogId) {
      await supabaseClient
        .from("mercadopago_webhooks")
        .update({ error_message: err?.message ?? String(err) })
        .eq("id", webhookLogId);
    }
    return jsonResponse({ error: err?.message ?? "Erro ao processar webhook." }, 500);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: defaultHeaders });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return jsonResponse(
      { error: "Faltam variáveis de ambiente do Supabase: SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY." },
      500,
    );
  }

  if (!MERCADOPAGO_ACCESS_TOKEN) {
    return jsonResponse(
      { error: "Falta a variável de ambiente MERCADOPAGO_ACCESS_TOKEN nos Secrets do Supabase." },
      500,
    );
  }

  try {
    const supabaseClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const body = await req.json().catch(() => ({}));

    if (typeof body?.action === "string" && FRONTEND_ACTIONS.has(body.action)) {
      switch (body.action) {
        case "init_checkout":
          return await handleInitCheckout(supabaseClient, body);
        case "create_link":
          return await handleCreateLink(req, supabaseClient, body);
        case "get_status":
          return await handleGetStatus(supabaseClient, body);
        case "cancel_subscription":
          return await handleCancelSubscription(req, supabaseClient, body);
      }
    }

    return await handleWebhook(req, supabaseClient, body);
  } catch (error: any) {
    return jsonResponse({ error: error?.message ?? "Erro interno." }, 500);
  }
});
