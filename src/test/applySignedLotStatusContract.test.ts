/**
 * AT.28 - a assinatura eletronica deixou de ser validada no navegador.
 *
 * Antes: `ElectronicSignatureDialog.tsx` conferia a senha com um fetch cru a
 * `/auth/v1/token?grant_type=password`, chamava `onConfirm(reason)` ANTES de
 * qualquer checagem e a pagina fazia `UPDATE` lote a lote pelo client; a
 * auditoria era um segundo request (`security-alert`), fora da transacao.
 * Qualquer texto de senha passava se o fetch fosse interceptado, e um erro no
 * meio da lista deixava lotes alterados sem registro.
 *
 * Depois: a edge `apply-signed-lot-status` confere a senha no Auth e roda a
 * operacao inteira na RPC `apply_signed_lot_status_bulk`, com auditoria na
 * mesma transacao.
 *
 * Teste de texto: as duas pontas (Deno + navegador) nao rodam no vitest; o que
 * este arquivo trava e o desenho voltar atras sem ninguem revisar.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const raiz = path.resolve(__dirname, '../..');
const EDGE = readFileSync(
  path.join(raiz, 'supabase/functions/apply-signed-lot-status/index.ts'),
  'utf8',
);
const DIALOG = readFileSync(
  path.join(raiz, 'src/components/traceability/ElectronicSignatureDialog.tsx'),
  'utf8',
);
const PAGINA = readFileSync(path.join(raiz, 'src/pages/TraceabilityPage.tsx'), 'utf8');
const MIGRATION = readFileSync(
  path.join(raiz, 'supabase/migrations/20261219120000_at28_assinatura_eletronica_no_servidor.sql'),
  'utf8',
);

describe('AT.28 - assinatura eletronica validada no servidor', () => {
  it('a senha e conferida no servidor e a operacao roda na RPC auditada', () => {
    expect(EDGE).toContain('signInWithPassword');
    expect(EDGE).toContain("apply_signed_lot_status_bulk");
    // Nenhuma escrita direta em tabela pela edge: quem altera e a RPC.
    expect(EDGE).not.toMatch(/\.from\('production_lots'\)/);
    expect(EDGE).toContain('electronic_signature_failed');
  });

  it('a RPC so aplica transicao valida e audita na mesma transacao', () => {
    expect(MIGRATION).toContain('SECURITY DEFINER');
    expect(MIGRATION).toContain('SET search_path = public, pg_temp');
    expect(MIGRATION).toContain('FOR UPDATE');
    expect(MIGRATION).toContain('security_events');
    expect(MIGRATION).toContain('GRANT EXECUTE ON FUNCTION');
    expect(MIGRATION).toContain('TO service_role');
  });

  it('o dialog nao confere senha nem audita pelo navegador', () => {
    expect(DIALOG).not.toContain('/auth/v1/token');
    expect(DIALOG).not.toContain("functions.invoke");
    expect(DIALOG).not.toContain("from '@/integrations/supabase/client'");
    expect(DIALOG).toContain('SignatureConfirmParams');
  });

  it('a pagina chama a edge e nao faz UPDATE de lote pelo client', () => {
    expect(PAGINA).toContain("functions.invoke('apply-signed-lot-status'");
    const bloco = PAGINA.slice(PAGINA.indexOf('async function processBulkStatusUpdate'));
    const ateOProximo = bloco.slice(0, bloco.indexOf('\n  }\n') + 5);
    expect(ateOProximo).not.toContain(".update(");
  });
});

describe('AT.28 - nenhuma alteracao de lote escapa da assinatura', () => {
  const pagina = PAGINA;

  it('todo status do lote passa pelo modal de assinatura', () => {
    // Regressao: a versao anterior abria o modal so para blocked/quarantine/active
    // e chamava processBulkStatusUpdate sem params nos demais, quebrando em tempo
    // de execucao (o compilador nao pegava porque o array de status vem do banco).
    expect(pagina).not.toMatch(/processBulkStatusUpdate\(validLots, newStatus\)/);
    const trecho = pagina.slice(pagina.indexOf('const handleBulkStatusChange'));
    expect(trecho.slice(0, 900)).toContain('setSignatureModal({ open: true, status: newStatus, validLots });');
  });

  it('sem senha a operacao e recusada antes de chamar o servidor', () => {
    expect(pagina).toContain('if (!params?.password)');
    expect(pagina).toContain('Assinatura obrigatoria para alterar o status de lotes.');
  });
});
