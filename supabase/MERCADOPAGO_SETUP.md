# Guia de Configuração — Mercado Pago no Gestão Igreja

Este guia configura o recebimento de pagamentos híbrido via **Mercado Pago** no projeto Supabase **`amgpwwdhqtoaxkrvakzg`** (`gestao.igreja.2026`):
- **Super Oferta (Anual):** Checkout Pro (`R$ 1.800` à vista no Pix ou em até 12x no cartão).
- **Starter / Growth / Professional / Enterprise:** Assinatura mensal recorrente (`/preapproval`).

---

## Passo 1 — Aplicar a migração SQL no Supabase

1. Acesse o **SQL Editor** do projeto:  
   https://supabase.com/dashboard/project/amgpwwdhqtoaxkrvakzg/sql/new
2. Abra o arquivo `supabase/mercadopago_integration.sql`, copie todo o conteúdo, cole no editor e clique em **Run**.
3. Confirme que apareceu a mensagem: `Migração Mercado Pago aplicada com sucesso!`.

---

## Passo 2 — Criar a aplicação no Mercado Pago Developers

1. Acesse https://www.mercadopago.com.br/developers e clique em **Integrações** → **Criar aplicação**.
2. Dê um nome (ex.: `Gestao Igreja SaaS`), selecione **Pagamentos online** e finalize.
3. No menu da aplicação, entre em **Credenciais de produção** (ou **Credenciais de teste** se for validar no sandbox primeiro) e copie o **Access Token**.

---

## Passo 3 — Configurar os Secrets e fazer Deploy da Edge Function

No terminal, na pasta do projeto (`gestaoigreja`), faça login na CLI do Supabase (se ainda não estiver autenticado) e configure os segredos:

```bash
npx supabase login

npx supabase secrets set MERCADOPAGO_ACCESS_TOKEN="SEU_ACCESS_TOKEN_AQUI" --project-ref amgpwwdhqtoaxkrvakzg
npx supabase secrets set MERCADOPAGO_WEBHOOK_SECRET="SUA_ASSINATURA_SECRETA_AQUI" --project-ref amgpwwdhqtoaxkrvakzg
npx supabase secrets set APP_URL="https://church-gest-oficial.com.br" --project-ref amgpwwdhqtoaxkrvakzg
```

> **Dica:** você também pode cadastrar esses 3 segredos pela interface web em:  
> https://supabase.com/dashboard/project/amgpwwdhqtoaxkrvakzg/settings/functions

Em seguida, faça o deploy da Edge Function:

```bash
npx supabase functions deploy mercadopago-integration --project-ref amgpwwdhqtoaxkrvakzg --no-verify-jwt
```

*(A flag `--no-verify-jwt` é necessária para que os webhooks do Mercado Pago e a página pública `/checkout` consigam chamar a função sem erro `401`.)*

---

## Passo 4 — Configurar o Webhook no Mercado Pago Developers

1. No painel da sua aplicação no Mercado Pago Developers, abra **Webhooks** → **Configurar notificações**.
2. Em **URL de produção** (e/ou URL de teste), informe exatamente:

```text
https://amgpwwdhqtoaxkrvakzg.supabase.co/functions/v1/mercadopago-integration?source_news=webhooks
```

3. Marque os seguintes eventos:
   - **`Pagamentos`** (`payment`)
   - **`Planos e assinaturas`** (`subscription_preapproval` e `subscription_authorized_payment`)
4. Clique em **Salvar** e copie a **Assinatura secreta** gerada pelo Mercado Pago.
5. Se você ainda não tinha configurado `MERCADOPAGO_WEBHOOK_SECRET` no Passo 3, configure agora com essa chave:

```bash
npx supabase secrets set MERCADOPAGO_WEBHOOK_SECRET="SUA_ASSINATURA_SECRETA_AQUI" --project-ref amgpwwdhqtoaxkrvakzg
```

---

## Passo 5 — Como testar com segurança antes de ir para Produção

1. No Mercado Pago Developers, em **Contas de teste**, crie **2 contas fictícias**:
   - **Conta Vendedora** (use o `Access Token` de teste começando com `TEST-...` nos Secrets).
   - **Conta Compradora** (use o e-mail e cartões de teste dela ao preencher `/checkout`).
2. Nunca teste comprando com a mesma conta que gerou o `Access Token` — o Mercado Pago bloqueia pagamentos para si mesmo.
3. Acompanhe os webhooks recebidos no Supabase em:
   - **Edge Functions → `mercadopago-integration` → Logs**
   - Tabela `mercadopago_webhooks` no **Table Editor**
   - Tabela `church_subscription_payments` para confirmar o registro do pagamento (`source = 'mercadopago'`).
4. Quando estiver tudo validado, troque `MERCADOPAGO_ACCESS_TOKEN` pelo **Access Token de Produção** (`APP_USR-...`) e faça o deploy do frontend (`git push` para atualizar a hospedagem).
