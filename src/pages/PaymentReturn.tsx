import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { CheckCircle2, Clock, XCircle, Loader2, RefreshCw, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Logo } from '@/components/Logo';
import { mercadoPagoService, MercadoPagoSubscriptionStatus } from '@/services/mercadopago.service';

type ReturnState = 'approved' | 'pending' | 'failure';

function resolveInitialState(params: URLSearchParams): ReturnState {
  const status = (params.get('status') || params.get('collection_status') || '').toLowerCase();
  if (status === 'approved' || status === 'authorized') return 'approved';
  if (status === 'failure' || status === 'rejected' || status === 'cancelled') return 'failure';
  if (status === 'pending' || status === 'in_process') return 'pending';
  // Quando volta do fluxo /preapproval com preapproval_id, pode ainda estar aguardando webhook
  if (params.get('preapproval_id') || params.get('type') === 'subscription') return 'pending';
  return 'pending';
}

export default function PaymentReturn() {
  const [searchParams] = useSearchParams();
  const churchId = searchParams.get('church');
  const [state, setState] = useState<ReturnState>(() => resolveInitialState(searchParams));
  const [checking, setChecking] = useState(false);
  const [subInfo, setSubInfo] = useState<MercadoPagoSubscriptionStatus | null>(null);

  const checkStatus = useCallback(async () => {
    if (!churchId) return;
    setChecking(true);
    try {
      const info = await mercadoPagoService.getSubscriptionStatus(churchId);
      if (info) {
        setSubInfo(info);
        if (info.status === 'ativa' || info.mp_status === 'authorized' || info.mp_status === 'approved') {
          setState('approved');
        } else if (info.status === 'cancelada' || info.mp_status === 'cancelled' || info.mp_status === 'rejected') {
          setState('failure');
        }
      }
    } finally {
      setChecking(false);
    }
  }, [churchId]);

  useEffect(() => {
    if (churchId && state !== 'failure') {
      checkStatus();
    }
  }, [churchId, state, checkStatus]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="mb-8 scale-90">
        <Logo size="lg" />
      </div>

      <Card className="max-w-lg w-full shadow-2xl border">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto w-16 h-16 rounded-full flex items-center justify-center bg-muted">
            {state === 'approved' && <CheckCircle2 className="h-10 w-10 text-emerald-500" />}
            {state === 'pending' && <Clock className="h-10 w-10 text-amber-500" />}
            {state === 'failure' && <XCircle className="h-10 w-10 text-destructive" />}
          </div>

          <CardTitle className="text-2xl font-black">
            {state === 'approved' && 'Pagamento Confirmado!'}
            {state === 'pending' && 'Aguardando Confirmação'}
            {state === 'failure' && 'Pagamento Não Concluído'}
          </CardTitle>

          <CardDescription className="text-sm">
            {state === 'approved' &&
              'Sua assinatura no Mercado Pago foi aprovada e o acesso da sua igreja já está liberado.'}
            {state === 'pending' &&
              'Recebemos o retorno do Mercado Pago. Caso tenha pago via Pix ou boleto, ou concluído a assinatura agora, a confirmação automática leva alguns segundos.'}
            {state === 'failure' &&
              'O pagamento foi cancelado ou não pôde ser processado. Você pode tentar novamente escolhendo outro meio de pagamento.'}
          </CardDescription>
        </CardHeader>

        {subInfo && (
          <CardContent>
            <div className="rounded-xl bg-muted/60 p-4 text-sm space-y-1">
              <p>
                <strong>Status no sistema:</strong>{' '}
                <span className="uppercase font-semibold">{subInfo.status}</span>
              </p>
              {subInfo.subscription_plan && (
                <p>
                  <strong>Plano:</strong>{' '}
                  <span className="uppercase">{subInfo.subscription_plan}</span>
                </p>
              )}
              {subInfo.next_due_at && (
                <p>
                  <strong>Próximo vencimento:</strong> {subInfo.next_due_at}
                </p>
              )}
            </div>
          </CardContent>
        )}

        <CardFooter className="flex flex-col sm:flex-row gap-3 justify-center">
          {state === 'approved' && (
            <Link to="/login" className="w-full sm:w-auto">
              <Button className="w-full gap-2 font-bold">
                Acessar Painel
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}

          {state === 'pending' && (
            <>
              {churchId && (
                <Button
                  variant="outline"
                  onClick={checkStatus}
                  disabled={checking}
                  className="w-full sm:w-auto gap-2"
                >
                  {checking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Verificar status novamente
                </Button>
              )}
              <Link to="/login" className="w-full sm:w-auto">
                <Button className="w-full gap-2 font-bold">
                  Ir para o Login
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </>
          )}

          {state === 'failure' && (
            <Link to="/checkout" className="w-full sm:w-auto">
              <Button className="w-full gap-2 font-bold">
                Voltar para o Checkout
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
