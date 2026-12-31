import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Church, FileText, DollarSign, Check, ArrowRight, Download, LogIn, LayoutDashboard, Fingerprint, Video, UserPlus, Gift, Send, Phone, Mail,
  MessageSquare, TrendingUp, Shield, Smartphone, X, Crown, Zap, Star, Building2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Logo } from '@/components/Logo';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useAuth } from '@/contexts/AuthContext';

import { APP_NAME } from '@/lib/constants';
import { motion, AnimatePresence } from 'framer-motion';
import { AIAssistant } from '@/components/AIAssistant';
import { InstallPrompt, InstallHeroButton } from '@/components/InstallPrompt';
import { usePromoStatus, PROMO_MAX_CHURCHES, PROMO_MAX_MEMBERS } from '@/hooks/useSubscriptionPlan';

const formatTime = (time: number) => {
  const minutes = Math.floor(time / 60);
  const seconds = time % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

const pillars = [
  {
    icon: Users,
    title: 'Gestão de Membros',
    description: 'Controle total de membros, congregados e visitantes com perfis detalhados e busca inteligente.',
    features: ['Secretaria Digital', 'Emissão de Certificados', 'Carteirinhas Automáticas']
  },
  {
    icon: DollarSign,
    title: 'Finanças e PIX',
    description: 'Gestão transparente de dízimos e ofertas com QR Code PIX integrado e relatórios de caixa.',
    features: ['Caixa Diário', 'Relatórios Financeiros', 'Doações Simplificadas']
  },
  {
    icon: Church,
    title: 'Ministérios e Células',
    description: 'Organize toda a estrutura da sua igreja, acompanhe lideranças e frequências em tempo real.',
    features: ['Escalas de Culto', 'Controle de Células', 'Gestão de Ministérios']
  },
  {
    icon: TrendingUp,
    title: 'Inteligência e Dados',
    description: 'Decisões baseadas em dados com dashboards analíticos e gráficos de crescimento.',
    features: ['Gráficos de Novos Convertidos', 'Estatísticas Gerais', 'Relatórios Exportáveis']
  }
];

const PLAN_FEATURES = [
  'Gestão completa de membros',
  'Controle financeiro',
  'Células e ministérios',
  'Relatórios avançados',
  'Boletins e avisos',
  'Suporte prioritário',
  'Cancele quando quiser',
];

const trialPlan = {
  id: 'trial',
  icon: Gift,
  name: 'Trial',
  memberRange: 'Até 30 membros',
  price: 0,
  description: 'Período de avaliação gratuita para conhecer a plataforma com até 30 membros.',
  color: 'from-teal-500 to-cyan-600',
  textColor: 'text-teal-600',
  borderColor: 'border-teal-200 dark:border-teal-800',
  bgColor: 'bg-teal-50 dark:bg-teal-950/30',
  featured: false,
  features: PLAN_FEATURES,
  href: '/cadastro-igreja-trial',
};

const plans = [
  trialPlan,
  {
    id: 'starter',
    icon: Zap,
    name: 'Starter',
    memberRange: 'Até 100 membros',
    price: 199,
    description: 'Perfeito para igrejas em crescimento que estão dando os primeiros passos na gestão digital.',
    color: 'from-emerald-500 to-teal-600',
    textColor: 'text-emerald-600',
    borderColor: 'border-emerald-200 dark:border-emerald-800',
    bgColor: 'bg-emerald-50 dark:bg-emerald-950/30',
    featured: false,
    features: PLAN_FEATURES
  },
  {
    id: 'growth',
    icon: Star,
    name: 'Growth',
    memberRange: 'Até 500 membros',
    price: 299,
    description: 'Para igrejas em expansão que precisam de mais recursos e controle sobre sua congregação.',
    color: 'from-blue-500 to-indigo-600',
    textColor: 'text-blue-600',
    borderColor: 'border-blue-300 dark:border-blue-700',
    bgColor: 'bg-blue-50 dark:bg-blue-950/30',
    featured: true,
    features: PLAN_FEATURES
  },
  {
    id: 'professional',
    icon: Crown,
    name: 'Professional',
    memberRange: 'Até 2.000 membros',
    price: 499,
    description: 'Solução completa para igrejas consolidadas com gestão avançada e análise de dados.',
    color: 'from-purple-500 to-violet-600',
    textColor: 'text-purple-600',
    borderColor: 'border-purple-200 dark:border-purple-800',
    bgColor: 'bg-purple-50 dark:bg-purple-950/30',
    featured: false,
    features: PLAN_FEATURES
  },
  {
    id: 'enterprise',
    icon: Building2,
    name: 'Enterprise',
    memberRange: 'Até 99.999 membros',
    price: 1200,
    description: 'Para grandes igrejas e redes com múltiplos campus e gestão centralizada.',
    color: 'from-orange-500 to-red-600',
    textColor: 'text-orange-600',
    borderColor: 'border-orange-200 dark:border-orange-800',
    bgColor: 'bg-orange-50 dark:bg-orange-950/30',
    featured: false,
    features: PLAN_FEATURES
  }
];

const SuperOfferBanner = ({ timeLeft, remainingSpots, id }: { timeLeft: number; remainingSpots: number; id?: string }) => (
  <motion.div
    id={id}
    initial={{ opacity: 0, y: 24 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    className="max-w-5xl mx-auto mb-20 p-1.5 rounded-[2.5rem] bg-gradient-to-r from-amber-400 via-orange-500 to-rose-600 shadow-2xl shadow-orange-500/20 scroll-mt-28"
  >
    <div className="bg-slate-950 text-white rounded-[2.2rem] p-6 sm:p-10 md:p-12 relative overflow-hidden">
      {/* Glow decorativo */}
      <div className="absolute -top-24 -right-24 w-72 h-72 bg-amber-500/20 blur-[90px] rounded-full pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-rose-500/20 blur-[90px] rounded-full pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center text-center space-y-6">
        {/* Topo: Badge + Vagas + Cronômetro */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="inline-flex items-center gap-2 bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs sm:text-sm font-black px-4 py-1.5 rounded-full uppercase tracking-wider shadow-lg">
            🔥 Promoção Limitada: {PROMO_MAX_CHURCHES} Igrejas de até {PROMO_MAX_MEMBERS} Membros
          </span>
          <span className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-emerald-500/20 border border-emerald-400/40 rounded-full text-emerald-300 text-xs sm:text-sm font-black">
            🎯 Restam {remainingSpots} de {PROMO_MAX_CHURCHES} vagas
          </span>
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/10 border border-white/15 rounded-full text-amber-300 font-mono text-sm sm:text-base font-bold">
            <span>⏱️ Expira em:</span>
            <span>{formatTime(timeLeft)}</span>
          </div>
        </div>

        <div className="space-y-2 max-w-2xl">
          <h3 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight leading-tight">
            Até {PROMO_MAX_MEMBERS} membros:{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-200 to-orange-400">
              quanto mais tempo fica, menos paga!
            </span>
          </h3>
          <p className="text-slate-300 text-sm sm:text-base font-medium">
            Lote promocional exclusivo para as primeiras <strong>{PROMO_MAX_CHURCHES} igrejas (até {PROMO_MAX_MEMBERS} membros)</strong> no <strong>Cartão de Crédito</strong>:
          </p>
        </div>

        {/* 3 Cards de Progressão Anual */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 w-full pt-2">
          {/* 1º Ano */}
          <div className="rounded-2xl bg-white/5 border border-white/15 p-6 flex flex-col items-center justify-center relative hover:border-amber-400/50 transition-all">
            <span className="text-xs font-black uppercase tracking-widest text-amber-400 bg-amber-400/10 px-3 py-1 rounded-full mb-3">
              1º Ano
            </span>
            <p className="text-xs text-slate-400 font-semibold uppercase">Apenas</p>
            <div className="my-1 flex items-baseline justify-center gap-1">
              <span className="text-lg font-bold text-amber-300">12x de</span>
              <span className="text-4xl sm:text-5xl font-black text-white">R$ 150</span>
            </div>
            <p className="text-xs text-slate-300 mt-1 font-medium">no cartão de crédito</p>
          </div>

          {/* 2º Ano */}
          <div className="rounded-2xl bg-white/10 border-2 border-amber-400/60 p-6 flex flex-col items-center justify-center relative shadow-xl scale-[1.02]">
            <div className="absolute -top-3 bg-amber-400 text-slate-950 text-[10px] font-black px-3 py-0.5 rounded-full uppercase tracking-wider">
              Desconto Fidelidade
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-amber-300 bg-amber-400/15 px-3 py-1 rounded-full mb-3 mt-1">
              2º Ano
            </span>
            <p className="text-xs text-slate-300 font-semibold uppercase">Cai para</p>
            <div className="my-1 flex items-baseline justify-center gap-1">
              <span className="text-lg font-bold text-amber-300">12x de</span>
              <span className="text-4xl sm:text-5xl font-black text-amber-300">R$ 125</span>
            </div>
            <p className="text-xs text-slate-200 mt-1 font-medium">no cartão de crédito</p>
          </div>

          {/* 3º Ano em diante */}
          <div className="rounded-2xl bg-gradient-to-b from-emerald-500/20 to-teal-600/20 border-2 border-emerald-400 p-6 flex flex-col items-center justify-center relative shadow-xl">
            <div className="absolute -top-3 bg-emerald-400 text-slate-950 text-[10px] font-black px-3 py-0.5 rounded-full uppercase tracking-wider">
              Menor Preço Garantido
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-emerald-300 bg-emerald-400/15 px-3 py-1 rounded-full mb-3 mt-1">
              3º Ano em diante
            </span>
            <p className="text-xs text-emerald-200 font-semibold uppercase">Fixo em apenas</p>
            <div className="my-1 flex items-baseline justify-center gap-1">
              <span className="text-lg font-bold text-emerald-300">12x de</span>
              <span className="text-4xl sm:text-5xl font-black text-emerald-400">R$ 100</span>
            </div>
            <p className="text-xs text-emerald-100 mt-1 font-medium">no cartão de crédito</p>
          </div>
        </div>

        {/* Botão de Ação */}
        <div className="pt-4 w-full max-w-md flex flex-col items-center gap-3">
          <Link to="/checkout?plan=super-oferta" className="w-full">
            <Button
              size="lg"
              className="w-full h-auto min-h-[4rem] py-3 px-4 rounded-2xl font-black text-sm min-[380px]:text-base sm:text-xl gap-2 sm:gap-3 whitespace-normal text-center leading-tight bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:opacity-95 text-slate-950 shadow-2xl shadow-orange-500/30 hover:scale-[1.02] transition-all"
            >
              <span>GARANTIR SUPER OFERTA AGORA</span>
              <ArrowRight className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
            </Button>
          </Link>
          <Link to="/cadastro-igreja-trial" className="w-full">
            <Button
              variant="outline"
              size="lg"
              className="w-full h-auto min-h-[3rem] py-2 px-4 rounded-2xl font-bold text-xs min-[380px]:text-sm sm:text-base gap-2 whitespace-normal text-center leading-tight border-white/25 bg-white/5 hover:bg-white/15 text-white"
            >
              <Gift className="h-4 w-4 shrink-0 text-teal-300" />
              <span>Testar no Plano Trial (Até 30 membros)</span>
            </Button>
          </Link>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-bold text-slate-300">
            <span className="flex items-center gap-1.5">
              <Check className="h-4 w-4 text-emerald-400" /> Pagamento seguro no Cartão de Crédito
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-4 w-4 text-emerald-400" /> Todos os recursos liberados
            </span>
          </div>
        </div>
      </div>
    </div>
  </motion.div>
);

export default function Landing() {
  useDocumentTitle(APP_NAME);
  const { isAuthenticated } = useAuth();
  const [timeLeft, setTimeLeft] = useState(900);
  const { isPromoActive, remainingSpots } = usePromoStatus();
  const defaultCheckoutUrl = isPromoActive ? '/checkout?plan=super-oferta' : '/checkout?plan=starter';

  useEffect(() => {
    const timer = setInterval(() => setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/oferta' || window.location.hash === '#super-oferta') {
      setTimeout(() => {
        document.getElementById('super-oferta')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  return (
    <div className="min-h-screen bg-background selection:bg-primary/20" data-theme="ceu-azul">
      {/* Header Premium */}
      <header className="fixed top-0 w-full z-50 border-b bg-background/80 backdrop-blur-md border-primary/10">
        <div className="container max-w-6xl mx-auto h-24 flex items-center justify-center gap-8 px-6">
          <Logo size="sm" showText={false} />
          
          <div className="flex items-center gap-1.5 sm:gap-3">
            <Link to={isAuthenticated ? "/dashboard" : "/login"}>
              <Button variant="outline" size="sm" className="rounded-full px-3 sm:px-6 font-bold text-xs sm:text-sm">
                {isAuthenticated ? "Meu Painel" : "Entrar"}
              </Button>
            </Link>
            <Link to={defaultCheckoutUrl}>
              <Button size="sm" className="rounded-full px-3 sm:px-6 font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-500/20 text-xs sm:text-sm">
                <span className="hidden min-[480px]:inline">ASSINE AGORA</span>
                <span className="min-[480px]:hidden">ASSINAR</span>
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section - Elite */}
      <section className="relative pt-40 pb-20 overflow-hidden">
        <div className="container max-w-5xl mx-auto px-6 text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <Badge variant="outline" className="mb-6 px-4 py-1.5 border-primary/30 text-primary bg-primary/5 rounded-full font-bold tracking-widest text-[10px] uppercase">
              O Futuro da sua Igreja começou
            </Badge>
            <h1 className="text-3xl md:text-5xl font-black mb-8 leading-[1.05] tracking-tight text-foreground">
              Sua Igreja em um <br />
              <span className="text-primary">
                Novo Nível de Excelência.
              </span>
            </h1>
            <p className="text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto mb-12 leading-relaxed">
              O hub definitivo para simplificar a administração e engajar a sua congregação. 
              Tecnologia de ponta a serviço do Reino.
            </p>

            <div className="flex flex-col sm:flex-row gap-6 justify-center items-center">
              <Link to={defaultCheckoutUrl}>
                <Button size="lg" className="h-16 px-10 rounded-2xl font-black text-xl bg-primary shadow-2xl shadow-primary/30 hover:scale-105 transition-transform">
                  {isPromoActive ? 'APROVEITAR SUPER OFERTA' : 'ESCOLHER MEU PLANO'}
                </Button>
              </Link>
              <InstallHeroButton />
            </div>
            <div className="flex -space-x-3 justify-center mt-4 mb-12">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="w-10 h-10 rounded-full border-2 border-background bg-muted overflow-hidden">
                  <img src={`https://i.pravatar.cc/100?img=${i+10}`} alt="User" />
                </div>
              ))}
              <div className="pl-6 text-sm font-bold text-muted-foreground flex items-center">
                Gerencie quantas igrejas e pessoas quiser
              </div>
            </div>

            {/* Super Oferta por Tempo Limitado em Destaque logo na Entrada (apenas enquanto < 20 igrejas) */}
            {isPromoActive && <SuperOfferBanner timeLeft={timeLeft} remainingSpots={remainingSpots} id="super-oferta" />}
          </motion.div>
        </div>
        
        {/* Background Decorative */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1000px] h-[1000px] bg-primary/5 blur-[150px] rounded-full -z-10" />
      </section>

      {/* Pilares de Excelência */}
      <section className="py-24 bg-muted/30">
        <div className="container max-w-6xl mx-auto px-6">
          <div className="text-center mb-20 space-y-4">
            <h2 className="text-3xl md:text-5xl font-black tracking-tight">4 Pilares do Sucesso Ministerial</h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">Tudo o que você precisa, organizado de forma inteligente e intuitiva.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {pillars.map((pillar, idx) => (
              <motion.div
                key={pillar.title}
                initial={{ opacity: 0, x: idx % 2 === 0 ? -20 : 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                className="bg-background p-8 md:p-10 rounded-[2.5rem] border border-primary/10 shadow-xl hover:border-primary/30 transition-all group"
              >
                <div className="flex items-start gap-6">
                  <div className="p-4 bg-primary/10 rounded-2xl group-hover:bg-primary group-hover:text-white transition-colors duration-500">
                    <pillar.icon className="w-8 h-8" />
                  </div>
                  <div className="space-y-4">
                    <h3 className="text-2xl font-black">{pillar.title}</h3>
                    <p className="text-muted-foreground leading-relaxed">{pillar.description}</p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      {pillar.features.map(f => (
                        <span key={f} className="text-xs font-bold px-3 py-1 bg-muted rounded-full text-primary border border-primary/5">{f}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== SEÇÃO DE PLANOS ==================== */}
      <section className="py-32 bg-background" id="planos">
        <div className="container max-w-6xl mx-auto px-6">
          <div className="text-center mb-14 space-y-4">
            <Badge variant="outline" className="mb-4 px-4 py-1.5 border-primary/30 text-primary bg-primary/5 rounded-full font-bold tracking-widest text-[10px] uppercase">
              Planos e Preços
            </Badge>
            <h2 className="text-3xl md:text-5xl font-black tracking-tight">
              Escolha o Plano Ideal para <br />
              <span className="text-primary">Sua Igreja</span>
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              {isPromoActive
                ? `Promoção exclusiva para as primeiras ${PROMO_MAX_CHURCHES} igrejas (até ${PROMO_MAX_MEMBERS} membros) ou comece no Plano Trial (até 30 membros).`
                : 'Escolha o plano ideal conforme o número de membros da sua congregação.'}
            </p>
          </div>

          {isPromoActive && <SuperOfferBanner timeLeft={timeLeft} remainingSpots={remainingSpots} />}

          <div className={`grid grid-cols-1 gap-6 ${isPromoActive ? 'max-w-md mx-auto' : 'md:grid-cols-2 xl:grid-cols-5'}`}>
            {(isPromoActive ? [trialPlan] : plans).map((plan, idx) => {
              const Icon = plan.icon;
              const targetUrl = (plan as any).href || `/checkout?plan=${plan.id}`;
              return (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.1 }}
                  className={`relative flex flex-col rounded-[2rem] border-2 p-7 shadow-xl transition-all hover:-translate-y-1 hover:shadow-2xl ${
                    plan.featured
                      ? 'border-blue-400 bg-gradient-to-br from-blue-600 to-indigo-700 text-white'
                      : `${plan.borderColor} ${plan.bgColor}`
                  }`}
                >
                  {plan.featured && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-yellow-400 text-yellow-900 text-xs font-black px-4 py-1.5 rounded-full shadow-lg uppercase tracking-widest">
                      ⭐ Mais Popular
                    </div>
                  )}

                  <div className={`p-3 w-fit rounded-xl mb-5 ${plan.featured ? 'bg-white/20' : `bg-gradient-to-br ${plan.color} text-white`}`}>
                    <Icon className="w-6 h-6" />
                  </div>

                  <div className="mb-6">
                    <p className={`text-xs font-black uppercase tracking-widest mb-1 ${plan.featured ? 'text-blue-200' : plan.textColor}`}>
                      {plan.name}
                    </p>
                    <p className={`text-sm font-semibold mb-3 ${plan.featured ? 'text-blue-100' : 'text-muted-foreground'}`}>
                      {plan.memberRange}
                    </p>
                    <div className="flex items-baseline gap-1">
                      <span className={`text-4xl font-black ${plan.featured ? 'text-white' : 'text-foreground'}`}>
                        {plan.price === 0 ? 'Grátis' : `R$ ${plan.price.toLocaleString('pt-BR')}`}
                      </span>
                      {plan.price > 0 && (
                        <span className={`text-sm font-medium ${plan.featured ? 'text-blue-200' : 'text-muted-foreground'}`}>/mês</span>
                      )}
                    </div>
                    <p className={`text-xs mt-2 leading-relaxed ${plan.featured ? 'text-blue-100' : 'text-muted-foreground'}`}>
                      {plan.description}
                    </p>
                  </div>

                  <ul className="space-y-2.5 flex-1 mb-7">
                    {plan.features.map(f => (
                      <li key={f} className="flex items-start gap-2.5 text-sm">
                        <Check className={`h-4 w-4 mt-0.5 shrink-0 ${plan.featured ? 'text-blue-200' : plan.textColor}`} />
                        <span className={plan.featured ? 'text-blue-50' : 'text-foreground/80'}>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <Link to={targetUrl} className="mt-auto">
                    <Button
                      className={`w-full font-bold rounded-xl py-5 gap-2 ${
                        plan.featured
                          ? 'bg-white text-blue-700 hover:bg-blue-50 shadow-xl'
                          : `bg-gradient-to-r ${plan.color} text-white hover:opacity-90 shadow-lg`
                      }`}
                    >
                      {plan.id === 'trial' ? 'Começar Plano Trial (Até 30 membros)' : `Assinar Plano ${plan.name}`}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </motion.div>
              );
            })}
          </div>


        </div>
      </section>

      {/* Seção de Vídeo - Imersiva */}
      <section className="py-24 bg-muted/30">
        <div className="container max-w-4xl mx-auto px-6 text-center">
          <div className="mb-12">
            <h2 className="text-3xl md:text-5xl font-black mb-6">Assuma o Controle Total</h2>
            <p className="text-muted-foreground text-lg">Veja como o Gestão Igreja transforma a rotina administrativa em minutos.</p>
          </div>
          <div className="aspect-video rounded-[3rem] overflow-hidden shadow-2xl border-8 border-background bg-black relative group">
             <iframe
                className="absolute inset-0 w-full h-full"
                src={`https://www.youtube.com/embed/${import.meta.env.VITE_LANDING_VIDEO_ID || '447dTJQ2SGY'}?rel=0`}
                title="Apresentação Gestão Igreja"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
          </div>
        </div>
      </section>

      {/* Call to Action Final */}
      <section className="py-32 bg-primary text-white overflow-hidden relative">
        <div className="container max-w-5xl mx-auto px-6 text-center relative z-10">
          <h2 className="text-4xl md:text-6xl font-black mb-10 leading-tight">
            Pronto para transformar a <br /> sua gestão hoje?
          </h2>
          <div className="flex flex-col md:flex-row justify-center items-center gap-6">
             <Link to="/checkout">
                <Button size="lg" className="h-20 px-12 rounded-2xl font-black text-2xl bg-white text-primary hover:bg-slate-50 shadow-2xl hover:scale-105 transition-transform">
                  ASSINE AGORA
                </Button>
              </Link>
          </div>
        </div>
        
        {/* Decorative Blurs */}
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-cyan-400 blur-[150px] opacity-30" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-blue-800 blur-[150px] opacity-30" />
      </section>

      {/* Footer Minimalista */}
      <footer className="py-20 bg-background border-t">
        <div className="container max-w-6xl mx-auto px-6">
          <div className="grid md:grid-cols-4 gap-12 mb-16">
            <div className="col-span-2 space-y-6">
              <Logo size="sm" showText={false} />
              <p className="text-muted-foreground max-w-sm leading-relaxed">
                A plataforma de gestão eclesiástica mais completa e elegante do Brasil. 
                Desenvolvida para pastores que buscam excelência.
              </p>
              <div className="flex gap-4">
                 <a href="tel:+5591993837093" className="p-3 bg-muted rounded-xl hover:text-primary transition-colors"><Phone className="w-5 h-5" /></a>
                 <a href="mailto:gestaoigreja@gmail.com" className="p-3 bg-muted rounded-xl hover:text-primary transition-colors"><Mail className="w-5 h-5" /></a>
              </div>
            </div>
            
            <div className="space-y-4">
              <h4 className="font-black text-lg">Links Úteis</h4>
              <nav className="flex flex-col gap-3 text-muted-foreground font-medium">
                <Link to="/login" className="hover:text-primary transition-colors">Entrar no Painel</Link>
                <a href="#planos" className="hover:text-primary transition-colors">Planos e Preços</a>
                <Link to="/checkout" className="hover:text-primary transition-colors">Assinar Agora</Link>
                <Link to="/cadastro-igreja-trial" className="hover:text-primary transition-colors">Abrir Conta Trial</Link>
              </nav>
            </div>

            <div className="space-y-4 text-right md:text-left">
              <h4 className="font-black text-lg">Suporte</h4>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Segunda a Sexta <br />
                09:00 às 18:00 <br />
                <span className="text-primary font-bold">(91) 99383-7093</span> <br />
                <a href="mailto:gestaoigreja@gmail.com" className="text-primary font-bold hover:underline">gestaoigreja@gmail.com</a>
              </p>
            </div>
          </div>
          
          <div className="pt-8 border-t flex flex-col md:flex-row justify-between items-center gap-6 text-sm text-muted-foreground font-bold">
            <p>© {new Date().getFullYear()} — Todos os direitos reservados.</p>
            <p>gestaoigreja@gmail.com • (91) 99383-7093</p>
          </div>
        </div>
      </footer>

      <AIAssistant />
    </div>
  );
}
