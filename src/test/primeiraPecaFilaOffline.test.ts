import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * FAST[17]: o banco recusa `status = 'finished'` sem a primeira peca aprovada.
 * O registro de producao feito sem rede nao pode pedir o fechamento nesse
 * estado — antes ele gravava `status: 'finished'` na fila e o replay era
 * recusado pela trava, perdendo o registro.
 */
describe('primeira peca (FAST[17]) e registro de producao offline', () => {
  const root = process.cwd();
  const ler = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

  it('o registro offline aceita nao finalizar e o replay respeita a marca', () => {
    const hook = ler('src/hooks/useOfflineSync.ts');
    expect(hook).toContain('opcoes?: { finalizar?: boolean }');
    expect(hook).toContain('...(finalizar');

    const replay = ler('src/lib/offline/replayPendingAction.ts');
    // Acao antiga na fila (sem a marca) continua fechando como sempre.
    expect(replay).toContain('const deveFinalizar = finalizar !== false;');
    expect(replay).toContain('...(deveFinalizar');
  });

  it('a tela de producao pede o fechamento so com a peca aprovada', () => {
    const modal = ler('src/components/operator/ProductionRegistrationModal.tsx');
    expect(modal).toContain('{ finalizar: pecaAprovada },');
    expect(modal).toContain("A OS so fecha online, com a primeira peca aprovada.");
    // O botao continua bloqueado enquanto a peca nao esta aprovada.
    expect(modal).toContain('disabled={isSaving || (!carregandoPeca && !pecaAprovada)}');
  });

  it('a trava existe na migration e libera a OS quando ha aprovacao', () => {
    const migracao = ler('supabase/migrations/20261216133000_fast17_primeira_peca_e_eventos.sql');
    expect(migracao).toContain('fp_exigir_aprovacao_para_concluir');
    expect(migracao).toContain("status = 'aprovada'");
  });
});
