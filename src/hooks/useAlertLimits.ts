// A.10.30 / A.17.43: os limiares de alerta eram gravados so no localStorage da
// tela de Configuracoes. Aqui eles passam a viver em `business_config`
// (chave `alert_thresholds`), que e a fonte compartilhada entre usuarios e
// dispositivos; o localStorage antigo continua sendo lido como semente para nao
// perder o que ja estava configurado.
import { useCallback, useMemo } from 'react';
import { useBusinessConfig } from '@/features/admin/hooks/useBusinessConfig';
import { lerLimitesDeAlerta } from '@/lib/alertThresholds';
import { BUFFER_CRITICO_PADRAO, BUFFER_PERCENT_KEY } from '@/lib/bufferCritico';

export const ALERT_LIMITS_KEY = 'alert_thresholds';
export const ENTITY_LIMITS_KEY = 'entity_limits';

export const LIMITES_PADRAO: Record<string, number> = {
  lowBuffer: 30,
  criticalBuffer: 10,
  delayedJobMinutes: 60,
  oeeWarning: 70,
  oeeCritical: 50,
  energyPeakKw: 100,
  bottleneckRiskMinutes: 480,
  bottleneckHigh: 480,
  estimatedLoadLimitPercentage: 90,
  // A.9.108: limite de buffer critico em porcentagem de ocupacao, separado do
  // risco de gargalo (minutos). Padrao 100% = so critico quando estourar.
  [BUFFER_PERCENT_KEY]: BUFFER_CRITICO_PADRAO,
};

/** Mantem apenas entradas numericas: config antiga pode ter texto ou nulo. */
export function normalizarLimites(valor: unknown): Record<string, number> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return {};
  const saida: Record<string, number> = {};
  for (const [chave, bruto] of Object.entries(valor as Record<string, unknown>)) {
    // Number(null) e Number('') viram 0 e Number(true) vira 1: nao sao limites.
    if (bruto === null || bruto === undefined || bruto === '' || typeof bruto === 'boolean') continue;
    const numero = Number(bruto);
    if (Number.isFinite(numero)) saida[chave] = numero;
  }
  return saida;
}

export function useAlertLimits() {
  const { getConfig, updateConfig } = useBusinessConfig();

  const limites = useMemo(
    () => ({
      ...LIMITES_PADRAO,
      ...normalizarLimites(lerLimitesDeAlerta()),
      ...normalizarLimites(getConfig<unknown>(ALERT_LIMITS_KEY, null)),
    }),
    [getConfig],
  );

  const entidades = useMemo(
    () => normalizarLimites(getConfig<unknown>(ENTITY_LIMITS_KEY, null)),
    [getConfig],
  );

  /** Mescla um ou mais limites com o que ja esta salvo (nunca sobrescreve o resto). */
  const salvarLimites = useCallback(
    async (patch: Record<string, number>) => {
      const atuais = {
        ...normalizarLimites(lerLimitesDeAlerta()),
        ...normalizarLimites(getConfig<unknown>(ALERT_LIMITS_KEY, null)),
      };
      await updateConfig({ key: ALERT_LIMITS_KEY, value: { ...atuais, ...patch } });
    },
    [getConfig, updateConfig],
  );

  const salvarLimiteDeEntidade = useCallback(
    async (entityId: string, valor: number) => {
      const atuais = normalizarLimites(getConfig<unknown>(ENTITY_LIMITS_KEY, null));
      await updateConfig({ key: ENTITY_LIMITS_KEY, value: { ...atuais, [entityId]: valor } });
    },
    [getConfig, updateConfig],
  );

  const removerLimiteDeEntidade = useCallback(
    async (entityId: string) => {
      const atuais = normalizarLimites(getConfig<unknown>(ENTITY_LIMITS_KEY, null));
      delete atuais[entityId];
      await updateConfig({ key: ENTITY_LIMITS_KEY, value: atuais });
    },
    [getConfig, updateConfig],
  );

  const restaurarPadroes = useCallback(async () => {
    await updateConfig({ key: ALERT_LIMITS_KEY, value: { ...LIMITES_PADRAO } });
    await updateConfig({ key: ENTITY_LIMITS_KEY, value: {} });
  }, [updateConfig]);

  return { limites, entidades, salvarLimites, salvarLimiteDeEntidade, removerLimiteDeEntidade, restaurarPadroes };
}
