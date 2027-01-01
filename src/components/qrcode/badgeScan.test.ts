import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = process.cwd();
const ler = (p: string) => readFileSync(join(raiz, p), 'utf8');

describe('A.8.60 — leitura do crachá vai para o banco', () => {
  it('migration libera job_id nulo apenas para o crachá (FK qr_scan_history_job_id_fkey)', () => {
    const sql = ler('supabase/pendentes/20261222130000_a8_60_qr_scan_cracha_sem_os.sql');
    expect(sql).toContain('ALTER TABLE public.qr_scan_history ALTER COLUMN job_id DROP NOT NULL');
    expect(sql).toContain("WHERE action = 'badge_checkin'");
    // DDL idempotente e sem perda: só solta a obrigatoriedade, não apaga coluna nem histórico
    expect(sql).toContain("is_nullable = 'NO'");
    expect(sql).not.toMatch(/DROP COLUMN|DROP TABLE|DELETE FROM/);
  });

  it('o leitor grava o crachá sem inventar OS', () => {
    const qr = ler('src/components/qrcode/QRScanner.tsx');
    expect(qr).toContain('const BADGE_SCAN_JOB_ID: string | null = null;');
    expect(qr).not.toContain("'ffffffff-ffff-ffff-ffff-ffffffffffff'");
    expect(qr).not.toContain("BADGE_SCAN_JOB_ID = '00000000");
  });

  it('grava a leitura pelo caminho online/offline existente com a ação badge_checkin', () => {
    const qr = ler('src/components/qrcode/QRScanner.tsx');
    expect(qr).toContain('recordScan(BADGE_SCAN_JOB_ID, "badge_checkin")');
    // grava antes de exibir o operador, para a tela poder afirmar o resultado
    expect(qr.indexOf('recordScan(BADGE_SCAN_JOB_ID')).toBeLessThan(qr.indexOf('setScannedOperator({'));
  });

  it('cada leitura de cracha e cada transicao gera carimbo proprio, sem chave fixa sem-os', () => {
    const qr = ler('src/components/qrcode/QRScanner.tsx');
    expect(qr).not.toContain('sem-os:');
    expect(qr).not.toContain('carimbosRef');
    expect(qr).toContain('crypto.randomUUID()');
    expect(qr).toContain('recordQRScanOffline(jobId, user.id, action, deviceInfo, undefined, scanId)');
    // so o argumento opcional carimbo permite reenvio do MESMO evento
    expect(qr).toContain('const recordScan = async (jobId: string | null, action: string, carimbo?: string)');
    expect(qr).toContain('leituraGravada');
    expect(qr).not.toContain('Leitura registrada às ${format(new Date(scannedOperator.scannedAt)');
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
