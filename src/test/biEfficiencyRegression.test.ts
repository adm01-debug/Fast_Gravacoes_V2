import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { EFICIENCIA_NAO_MEDIDA, jobEfficiencyLabel } from '@/features/analytics/lib/biJobEfficiency';

// O BI mostrava "Eficiência" sem medir nada: a lista de OS saía com '95%' fixo
// (BIDashboard) e a tela que roda hoje calculava com denominador
// `produced_quantity || quantity || 1`, que devolve 100% para OS sem nenhuma
// peça registrada. Os dois números iam para a tela e para a exportação sob o
// mesmo rótulo. Agora existe uma definição só, em
// `src/features/analytics/lib/biJobEfficiency.ts`.
//
// O teste de unidade da função não prende as telas a ela: sem este arquivo, o
// número fixo pode voltar amanhã sem nenhum teste vermelho.
const root = path.resolve(__dirname, '../..');

const TELAS_DO_BI = [
  'src/pages/BIDashboard.tsx',
  'src/features/analytics/components/bi/FuturisticBI.tsx',
];

describe('eficiência do BI tem uma definição só', () => {
  it.each(TELAS_DO_BI)('%s usa jobEfficiencyLabel', (arquivo) => {
    const fonte = readFileSync(path.join(root, arquivo), 'utf8');
    expect(fonte).toContain('jobEfficiencyLabel');
  });

  it.each(TELAS_DO_BI)('%s não calcula eficiência por conta própria', (arquivo) => {
    const fonte = readFileSync(path.join(root, arquivo), 'utf8');
    // Numero fixo no lugar de medicao.
    expect(fonte).not.toMatch(/efficiency\s*:\s*['"]\d/);
    expect(fonte).not.toMatch(/avgEfficiency\s*:\s*['"]/);
    // Denominador que inventa base quando nada foi produzido.
    expect(fonte).not.toContain('|| j.quantity || 1');
    expect(fonte).not.toContain('|| quantity || 1');
  });

  it('OS sem produção registrada não vale 100%', () => {
    expect(jobEfficiencyLabel({ produced_quantity: 0, lost_pieces: 0 })).toBe(EFICIENCIA_NAO_MEDIDA);
    expect(jobEfficiencyLabel({ produced_quantity: null, lost_pieces: null })).toBe(EFICIENCIA_NAO_MEDIDA);
  });
});

// Planejada não é produzida. Fora do BI, seis telas ainda somavam
// `produced_quantity || quantity`: OS aberta, sem nenhuma peça apontada,
// entrava no relatório de turno, no histórico rápido, no PDF do turno, no
// painel de KPIs, na comparação de máquinas e nas perdas como se tivesse
// produzido a quantidade planejada.
const TELAS_DE_PRODUCAO = [
  'src/components/operator/ShiftSummaryCard.tsx',
  'src/components/operator/OperatorQuickHistory.tsx',
  'src/lib/shiftReportPdf.ts',
  'src/pages/KPIDashboard.tsx',
  'src/pages/MachineComparisonPage.tsx',
  'src/features/analytics/components/bi/losses/LossesTable.tsx',
];

describe('peça planejada não entra como peça produzida', () => {
  it.each(TELAS_DE_PRODUCAO)('%s não cai para a quantidade planejada', (arquivo) => {
    const fonte = readFileSync(path.join(root, arquivo), 'utf8');
    expect(fonte).not.toMatch(/produced_quantity\s*\?\?\s*0\s*\|\|/);
    expect(fonte).not.toMatch(/produced_quantity\s*\|\|\s*[A-Za-z_.]*quantity/);
  });

  it('o painel de KPIs usa a definição única de eficiência', () => {
    const fonte = readFileSync(path.join(root, 'src/pages/KPIDashboard.tsx'), 'utf8');
    expect(fonte).toContain('jobEfficiencyLabel');
  });
});
