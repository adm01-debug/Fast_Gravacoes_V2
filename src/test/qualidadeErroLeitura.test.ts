import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// QA.295: quando a leitura das inspecoes falha, a tela dizia "nenhuma inspecao".
const raiz = path.resolve(__dirname, '../..');
const ler = (p: string) => readFileSync(path.join(raiz, p), 'utf8');

describe('QA.295 ? estado de erro de qualidade e inspecoes do lote', () => {
  const modal = ler('src/components/traceability/LotDetailsModal.tsx');
  const aba = ler('src/components/traceability/LotInspectionsTab.tsx');

  it('o modal le o erro e a recarga do hook de inspecoes', () => {
    expect(modal).toMatch(/isError: inspectionsFailed, refetch: refetchInspections \} = useLotInspections/);
  });

  it('o dashboard de qualidade so aparece quando a leitura deu certo', () => {
    expect(modal).toMatch(/\{!inspectionsFailed && inspections && inspections\.length > 0 && <QualityDashboardCards/);
  });

  // O bloco de erro saiu do modal para a aba em 368c22b3 (#1033), junto da acao de tentar de novo.
  it('o bloco de erro com nova tentativa aparece na aba de inspecoes', () => {
    expect(aba).toMatch(/erroLeitura \? \(\s*\n\s*<EmptyState\s*\n\s*variant="error"/);
    expect(modal).toMatch(/refetchInspections\(\)/);
  });

  it('a aba de inspecoes recebe o erro e mostra bloco em vez de lista vazia', () => {
    expect(modal).toMatch(/erroLeitura=\{inspectionsFailed\}/);
    expect(aba).toMatch(/erroLeitura\?: boolean;/);
    expect(aba).toMatch(/\{erroLeitura \? \(\s*\n\s*<EmptyState/);
  });

  it('o hook de inspecoes lanca o erro em vez de devolver lista vazia', () => {
    expect(ler('src/features/inventory/hooks/useTraceability.ts')).toMatch(/lot_quality_inspections[\s\S]*?if \(error\) throw error;/);
  });
});
