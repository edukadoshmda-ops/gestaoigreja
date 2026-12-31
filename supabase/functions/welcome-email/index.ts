import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-webhook-secret",
};

function escapeHtml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function jsonResponse(body: object, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // Exige segredo (WEBHOOK_SECRET ou CRON_SECRET) para impedir abuso da cota do Resend
  const EXPECTED_SECRET = Deno.env.get("WEBHOOK_SECRET") || Deno.env.get("CRON_SECRET");
  if (!EXPECTED_SECRET) {
    return jsonResponse({ error: "WEBHOOK_SECRET não configurado no servidor." }, 500);
  }
  const headerSecret = req.headers.get("x-webhook-secret")?.trim() ?? "";
  const authHeader = req.headers.get("authorization") ?? "";
  const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (headerSecret !== EXPECTED_SECRET && bearerToken !== EXPECTED_SECRET) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  try {
    const { record } = await req.json();

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    const APP_URL = (Deno.env.get("APP_URL") || "https://church-gest-oficial.com.br").replace(/\/+$/, "");

    if (!RESEND_API_KEY) {
      return jsonResponse({ error: "RESEND_API_KEY not configured" }, 500);
    }

    if (!record || !record.email || typeof record.email !== "string") {
      return jsonResponse({ ok: true, message: "No email to send" });
    }

    const safeName = escapeHtml(record.full_name || record.name || "Membro");

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          .container { font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; color: #334155; }
          .header { text-align: center; margin-bottom: 30px; }
          .welcome-box { background-color: #f8fafc; padding: 30px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center; }
          .btn { background-color: #2563eb; color: white !important; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; margin: 20px 0; }
          .footer { text-align: center; margin-top: 40px; font-size: 12px; color: #94a3b8; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="color: #0f172a; margin: 0;">Boas-vindas! 🎉</h1>
          </div>

          <div class="welcome-box">
            <p style="font-size: 18px; margin-top: 0;">Olá, <strong>${safeName}</strong>!</p>
            <p>Seu acesso ao sistema da <strong>Gestão Igreja</strong> foi criado com sucesso. Estamos felizes em ter você conosco!</p>

            <a href="${APP_URL}" class="btn">Acessar Meu Painel</a>

            <p style="font-size: 14px; color: #64748b;">Dica: Salve o aplicativo na tela inicial do seu celular para facilitar o acesso às escalas e eventos.</p>
          </div>

          <div class="footer">
            <p>Gestão Igreja — Tecnologia a serviço do Reino</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Gestão Igreja <onboarding@resend.dev>",
        to: record.email.trim(),
        subject: "Bem-vindo(a) à Igreja! 👋",
        html,
      }),
    });

    const result = await res.json();
    return jsonResponse({ ok: res.ok, result });
  } catch (err: any) {
    return jsonResponse({ error: err?.message ?? "Erro interno" }, 500);
  }
});
