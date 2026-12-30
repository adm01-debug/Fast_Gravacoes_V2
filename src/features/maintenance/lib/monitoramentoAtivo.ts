/**
 * Estado do cartao "Monitoramento Ativo" do painel preditivo.
 *
 * O cartao mostrava "OK / OK / Nominal" literais: dizia que os tres
 * monitores estavam funcionando mesmo sem nenhuma previsao ou metrica no
 * banco. Aqui cada linha vem de um dado real e, sem dado, a linha diz
 * "Sem dados" em vez de fingir saude.
 */

export type StatusMonitor = 'ok' | 'atencao' | 'alerta' | 'sem-dados';

export interface LinhaMonitoramento {
  chave: 'vibracao' | 'termico' | 'energetico';
  rotulo: string;
  status: StatusMonitor;
  detalhe: string;
}

export interface PrevisaoAtiva {
  risk_score: number | null;
  created_at: string | null;
}

export interface MetricaSaude {
  avg_time_between_failures: number | null;
  corrective_maintenance_count: number | null;
  oee_score: number | null;
  calculated_at: string | null;
}

export const ROTULO_STATUS: Record<StatusMonitor, string> = {
  ok: 'OK',
  atencao: 'Atenção',
  alerta: 'Alerta',
  'sem-dados': 'Sem dados',
};

const DIAS_METRICA_VENCIDA = 7;
const MTBF_CURTO_DIAS = 30;
const OEE_MINIMO = 60;

function diasDesde(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return (Date.now() - ms) / 86_400_000;
}

function statusPorRisco(risco: number | null | undefined): StatusMonitor {
  if (risco === null || risco === undefined || Number.isNaN(risco)) return 'sem-dados';
  if (risco >= 75) return 'alerta';
  if (risco >= 50) return 'atencao';
  return 'ok';
}

export function linhasMonitoramento(
  previsao: PrevisaoAtiva | null | undefined,
  metrica: MetricaSaude | null | undefined,
): LinhaMonitoramento[] {
  const risco = previsao?.risk_score ?? null;
  const statusRisco = statusPorRisco(risco);
  const detalheRisco = statusRisco === 'sem-dados'
    ? 'nenhuma previsão ativa'
    : `risco de falha ${Math.round(risco as number)}%`;

  const idadeMetrica = diasDesde(metrica?.calculated_at ?? null);
  const metricaVencida = idadeMetrica === null || idadeMetrica > DIAS_METRICA_VENCIDA;

  const mtbf = metrica?.avg_time_between_failures ?? null;
  const corretivas = metrica?.corrective_maintenance_count ?? null;
  const semMetrica = metricaVencida || mtbf === null;

  const linhas: LinhaMonitoramento[] = [
    { chave: 'vibracao', rotulo: 'Análise Vibracional', status: semMetrica ? 'sem-dados' : statusRisco, detalhe: semMetrica ? 'sem métrica de saúde recente' : detalheRisco },
    {
      chave: 'termico',
      rotulo: 'Perfil Térmico',
      status: semMetrica ? 'sem-dados' : statusRisco,
      detalhe: semMetrica
        ? 'sem métrica de saúde recente'
        : `${(corretivas ?? 0)} corretiva(s), MTBF ${Math.round(mtbf as number)} h`,
    },
  ];

  const oee = metricaVencida ? null : metrica?.oee_score ?? null;
  let statusEnergetico: StatusMonitor = 'sem-dados';
  let detalheEnergetico = 'sem métrica de saúde recente';
  if (!metricaVencida && oee !== null) {
    statusEnergetico = oee >= OEE_MINIMO ? 'ok' : oee >= OEE_MINIMO - 15 ? 'atencao' : 'alerta';
    const mtbfCurto = mtbf !== null && mtbf < MTBF_CURTO_DIAS * 24;
    if (mtbfCurto && statusEnergetico === 'ok') statusEnergetico = 'atencao';
    detalheEnergetico = `OEE ${oee.toFixed(1)}%${mtbfCurto ? ' · MTBF curto' : ''}`;
  }

  linhas.push({
    chave: 'energetico',
    rotulo: 'Consumo Energético',
    status: statusEnergetico,
    detalhe: detalheEnergetico,
  });

  return linhas;
}
