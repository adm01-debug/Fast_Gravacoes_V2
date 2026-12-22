import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = process.cwd();
const ler = (p: string) => readFileSync(join(raiz, p), 'utf8');

describe('A.8.60 — leitura do crachá vai para o banco', () => {
  it('usa sentinela de job válido e fora da faixa gerada (FK não derruba o insert)', async () => {
    const { BADGE_SCAN_JOB_ID } = await import('./QRScanner');
    expect(BADGE_SCAN_JOB_ID).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(BADGE_SCAN_JOB_ID).not.toBe('00000000-0000-0000-0000-000000000000');
  });

  it('grava a leitura pelo caminho online/offline existente com a ação badge_checkin', () => {
    const qr = ler('src/components/qrcode/QRScanner.tsx');
    expect(qr).toContain('recordScan(BADGE_SCAN_JOB_ID, "badge_checkin")');
    // grava antes de exibir o operador, para a tela poder afirmar o resultado
    expect(qr.indexOf('recordScan(BADGE_SCAN_JOB_ID')).toBeLessThan(qr.indexOf('setScannedOperator({'));
    expect(qr).toContain('leituraGravada');
    expect(qr).not.toContain('Leitura registrada às {format(new Date(scannedOperator.scannedAt)');
  });

  it('a fila offline reenvia a leitura de crachá para qr_scan_history', () => {
    const replay = ler('src/lib/offline/replayPendingAction.ts');
    expect(replay).toContain("from('qr_scan_history')");
  });

  it('o histórico mostra, sonoriza e filtra a leitura de crachá', () => {
    for (const arquivo of [
      'src/components/qrcode/ScanHistory.tsx',
      'src/components/qrcode/ScanHistoryItem.tsx',
      'src/components/qrcode/ScanHistoryFilters.tsx',
      'src/components/qrcode/ScanHistoryCharts.tsx',
    ]) {
      const conteudo = ler(arquivo);
      expect(conteudo, arquivo).toContain('badge_checkin');
      expect(conteudo, arquivo).toContain('Crachá lido');
    }
    expect(ler('src/components/qrcode/scanHistorySounds.ts')).toContain('badge_checkin:');
    expect(ler('src/components/qrcode/ScanHistoryOperatorCounters.tsx')).toContain('badge_checkin:');
  });
});
