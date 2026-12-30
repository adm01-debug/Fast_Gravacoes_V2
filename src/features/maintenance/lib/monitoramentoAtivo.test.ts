import { describe, it, expect } from 'vitest';
import { linhasMonitoramento, ROTULO_STATUS } from './monitoramentoAtivo';

const agora = new Date().toISOString();
const antigo = new Date(Date.now() - 30 * 86_400_000).toISOString();

const metrica = (over: Partial<{ avg_time_between_failures: number | null; corrective_maintenance_count: number | null; oee_score: number | null; calculated_at: string | null }> = {}) => ({
  avg_time_between_failures: 800,
  corrective_maintenance_count: 1,
  oee_score: 82,
  calculated_at: agora,
  ...over,
});

describe('linhasMonitoramento', () => {
  it('sem previsao e sem metrica todas as linhas dizem sem dados', () => {
    const linhas = linhasMonitoramento(null, null);
    expect(linhas).toHaveLength(3);
    expect(linhas.every((l) => l.status === 'sem-dados')).toBe(true);
    expect(ROTULO_STATUS['sem-dados']).toBe('Sem dados');
  });

  it('risco alto vira alerta nas linhas de vibracao e termica', () => {
    const linhas = linhasMonitoramento({ risk_score: 88, created_at: agora }, metrica());
    expect(linhas[0].status).toBe('alerta');
    expect(linhas[1].status).toBe('alerta');
    expect(linhas[0].detalhe).toContain('88%');
  });

  it('OEE baixo deixa o monitor energetico em alerta', () => {
    const linhas = linhasMonitoramento(null, metrica({ oee_score: 41 }));
    expect(linhas[2].status).toBe('alerta');
    expect(linhas[2].detalhe).toContain('41.0%');
  });

  it('metrica vencida nao finge saude', () => {
    const linhas = linhasMonitoramento({ risk_score: 0, created_at: agora }, metrica({ calculated_at: antigo }));
    expect(linhas.every((l) => l.status === 'sem-dados')).toBe(true);
  });

  it('MTBF curto rebaixa o monitor energetico de ok para atencao', () => {
    const linhas = linhasMonitoramento(null, metrica({ avg_time_between_failures: 100 }));
    expect(linhas[2].status).toBe('atencao');
    expect(linhas[2].detalhe).toContain('MTBF curto');
  });
});
