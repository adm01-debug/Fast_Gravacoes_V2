import { useContext, useEffect, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { AuthContext } from '@/features/auth/types/auth.types';
import { Check, ChevronLeft, ChevronRight, Lightbulb, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * A.18.139: dicas contextuais por fluxo.
 *
 * O tour global (SystemOnboarding) roda uma vez por usuário; estas dicas
 * aparecem no primeiro acesso a cada fluxo operacional (Kanban, nova OS,
 * quiosque) e ficam registradas por usuário + fluxo, então cada pessoa vê
 * cada dica uma vez e "Refazer tour" nas configurações traz todas de volta.
 */
export type FlowOnboardingKey = 'kanban' | 'new-job' | 'kiosk';

export const FLOW_ONBOARDING_STORAGE_PREFIX = 'onboarding_flow_v1';

export const FLOW_ONBOARDING_STEPS: Record<FlowOnboardingKey, number> = {
  kanban: 3,
  'new-job': 3,
  kiosk: 3,
};

const chave = (flow: FlowOnboardingKey, userId?: string | null) =>
  `${FLOW_ONBOARDING_STORAGE_PREFIX}:${userId ?? 'anon'}:${flow}`;

export const isFlowOnboardingDone = (flow: FlowOnboardingKey, userId?: string | null): boolean => {
  try {
    return localStorage.getItem(chave(flow, userId)) === 'true';
  } catch {
    return true;
  }
};

export const completeFlowOnboarding = (flow: FlowOnboardingKey, userId?: string | null) => {
  try {
    localStorage.setItem(chave(flow, userId), 'true');
  } catch {
    /* ignore */
  }
};

/**
 * Remove a marca de um fluxo (ou de todos os fluxos do usuário; ou de todos os
 * usuários quando `userId` não é informado — o botão "Refazer tour" é da máquina).
 */
export const resetFlowOnboarding = (flow?: FlowOnboardingKey, userId?: string | null) => {
  try {
    const prefixo = `${FLOW_ONBOARDING_STORAGE_PREFIX}:`;
    const remover: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefixo)) continue;
      const sufixo = k.slice(prefixo.length);
      const separador = sufixo.lastIndexOf(':');
      if (separador < 0) continue;
      const dono = sufixo.slice(0, separador);
      const fluxo = sufixo.slice(separador + 1);
      if (flow && fluxo !== flow) continue;
      if (userId !== undefined && dono !== (userId ?? 'anon')) continue;
      remover.push(k);
    }
    remover.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
};

export interface DicaDeFluxo {
  title: string;
  content: string;
}

/**
 * Texto de uma dica: tradução do locale ativo (`onboarding.flow.<fluxo>.s<n>`)
 * com queda para o pt-BR embutido, para nunca exibir chave crua.
 */
export const dicaDoFluxo = (
  t: TFunction,
  flow: FlowOnboardingKey,
  step: number,
): DicaDeFluxo => {
  const base = `onboarding.flow.${flow}.s${step}`;
  return {
    title: t(`${base}.title`, { defaultValue: FLOW_ONBOARDING_FALLBACK[flow][step - 1].title }),
    content: t(`${base}.content`, { defaultValue: FLOW_ONBOARDING_FALLBACK[flow][step - 1].content }),
  };
};

const FLOW_ONBOARDING_FALLBACK: Record<FlowOnboardingKey, DicaDeFluxo[]> = {
  kanban: [
    {
      title: 'Arraste para mover a OS',
      content:
        'Arraste o cartão de uma coluna para outra para mudar a etapa da ordem: Na Fila, No Jeito, Agendado, Em Produção e Finalizado.',
    },
    {
      title: 'Ache a OS em segundos',
      content:
        'Use a busca (ou Ctrl+K) e os filtros para localizar ordens por cliente, técnica, máquina, prioridade ou atraso.',
    },
    {
      title: 'Detalhes sem sair do quadro',
      content:
        'Clique no cartão para abrir os detalhes, ver o histórico e ajustar responsável, máquina ou prazo.',
    },
  ],
  'new-job': [
    {
      title: 'Passo 1: identificação',
      content:
        'Informe cliente, produto, técnica e quantidade. Os campos obrigatórios são validados antes de avançar.',
    },
    {
      title: 'Passo 2: agendamento',
      content:
        'Escolha máquina, data e horário. O painel de sugestão indica a máquina mais adequada pela técnica e pela carga.',
    },
    {
      title: 'Passo 3: revisão',
      content:
        'Confira o resumo e clique em criar. A OS entra no Kanban como Na Fila e já pode ser agendada.',
    },
  ],
  kiosk: [
    {
      title: 'Toque para apontar a produção',
      content:
        'Selecione a máquina no topo, escolha a OS e toque em Iniciar. Pausar e Finalizar registram o tempo real da produção.',
    },
    {
      title: 'Checklist antes de começar',
      content:
        'Ao iniciar uma OS, confirme o checklist pré-produção exibido na tela antes do apontamento.',
    },
    {
      title: 'Sair do modo quiosque',
      content:
        'Toque em "Sair do Kiosk" no canto superior esquerdo e confirme. Após 3 minutos sem toque a tela bloqueia e pede para retomar.',
    },
  ],
};

interface FlowOnboardingProps {
  flow: FlowOnboardingKey;
  userId?: string | null;
  className?: string;
}

export function FlowOnboarding({ flow, userId, className }: FlowOnboardingProps) {
  const { t } = useTranslation();
  // Fora do AuthProvider (ex.: testes de pagina sem provider) cai na marca
  // compartilhada em vez de lancar.
  const auth = useContext(AuthContext);
  const idUsuario = userId !== undefined ? userId : auth?.user?.id ?? null;
  const [step, setStep] = useState(1);
  const [dispensado, setDispensado] = useState(false);
  const [, forcarReleitura] = useReducer((n: number) => n + 1, 0);

  // "Refazer tour" (SystemOnboarding.restartOnboarding) limpa a marca no
  // localStorage e dispara este evento; o proximo render le a marca de novo.
  useEffect(() => {
    const aoReiniciar = () => {
      setStep(1);
      setDispensado(false);
      // Se a dica ja estava oculta por marca no localStorage, o estado nao
      // muda; o reducer garante o novo render que relê a marca ja apagada.
      forcarReleitura();
    };
    window.addEventListener('onboarding:restart', aoReiniciar);
    return () => window.removeEventListener('onboarding:restart', aoReiniciar);
  }, []);

  // Navegador automatizado (Playwright/e2e): o tour nunca atrapalha o teste.
  const automatizado = typeof navigator !== 'undefined' && navigator.webdriver === true;
  const total = FLOW_ONBOARDING_STEPS[flow];
  const visivel = !automatizado && !dispensado && !isFlowOnboardingDone(flow, idUsuario);

  if (!visivel) return null;

  const passoAtual = Math.min(Math.max(step, 1), total);
  const dica = dicaDoFluxo(t, flow, passoAtual);
  const ultimo = passoAtual === total;

  const encerrar = () => {
    completeFlowOnboarding(flow, idUsuario);
    setDispensado(true);
  };

  return (
    <section
      aria-label={t('onboarding.flow.regiao', { defaultValue: 'Dica deste fluxo' })}
      data-testid={`flow-onboarding-${flow}`}
      className={cn('animate-fade-in-up', className)}
    >
      <Card className="border-primary/30 bg-primary/5 shadow-sm">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Lightbulb className="h-5 w-5" aria-hidden />
          </div>

          <div className="min-w-0 flex-1 space-y-1" aria-live="polite">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">{dica.title}</h2>
              <span className="text-xs text-muted-foreground">
                {t('onboarding.flow.progresso', {
                  defaultValue: 'Dica {{atual}} de {{total}}',
                  atual: passoAtual,
                  total,
                })}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">{dica.content}</p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {passoAtual > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStep(passoAtual - 1)}
                  className="gap-1"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                  {t('onboarding.flow.anterior', { defaultValue: 'Dica anterior' })}
                </Button>
              )}
              <Button size="sm" onClick={() => (ultimo ? encerrar() : setStep(passoAtual + 1))} className="gap-1">
                {ultimo ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden />
                    {t('onboarding.flow.entendi', { defaultValue: 'Entendi' })}
                  </>
                ) : (
                  <>
                    {t('onboarding.flow.proxima', { defaultValue: 'Próxima dica' })}
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </>
                )}
              </Button>
              <span className="flex items-center gap-1.5" aria-hidden>
                {Array.from({ length: total }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      'h-1.5 rounded-full transition-all',
                      i + 1 === passoAtual ? 'w-5 bg-primary' : 'w-1.5 bg-muted-foreground/30',
                    )}
                  />
                ))}
              </span>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={encerrar}
            aria-label={t('onboarding.flow.pular', { defaultValue: 'Dispensar dica' })}
            className="h-11 w-11 shrink-0 self-start text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}
