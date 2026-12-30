import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

/**
 * Etapa 298 (EST-01) — assinatura de tempo real sem publicação morre em silêncio.
 *
 * Já aconteceu: uma recriação da publicação zerou 26 de 27 assinaturas e
 * nenhuma tela avisou — o dado só aparecia depois de recarregar a página.
 *
 * A verdade do banco não está no repositório, então este teste trava a regra
 * que se pode provar aqui: (1) toda tabela que o código assina tem uma
 * migration que a publica, e (2) a migration nova de publicação é do tipo que
 * a CI aplica (`ADD TABLE public.<tabela>`). A conferência contra produção é a
 * sonda do `scripts/rls-regression.mjs`, que fala com o banco de verdade.
 */
const root = path.resolve(__dirname, '../..');
const srcDir = path.join(root, 'src');
const migrationsDir = path.join(root, 'supabase/migrations');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) return [];
    return [full];
  });
}

function tabelasAssinadas(): string[] {
  const assinadas = sourceFiles(srcDir).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/table:\s*'([a-z_]+)'/g)].map((m) => m[1]),
  );
  return [...new Set(assinadas)].sort();
}

function migrations(): string[] {
  return readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

function sqlTexto(): string {
  return migrations().map((f) => readFileSync(path.join(migrationsDir, f), 'utf8')).join('\n');
}

// Tabelas que o aplicativo assina mas que a etapa 042 decidiu NÃO religar
// (assinatura trocada por refetchInterval). Hoje a lista está vazia de
// propósito: toda assinatura viva tem publicação.
const NAO_PUBLICADAS_DE_PROPOSITO: Record<string, string> = {};

/**
 * Duas formas de publicar, as duas legítimas:
 *   1. `ALTER PUBLICATION supabase_realtime ADD TABLE public.<tabela>` direto;
 *   2. lista dentro de um `FOREACH ... IN ARRAY ARRAY['a','b']` que executa o
 *      ALTER por `format(...)`. Foi o padrão adotado em
 *      20261129190000_realtime_seguranca_e_crons_por_url_derivada.sql e é o
 *      que sobrevive a `ADD TABLE IF NOT EXISTS` inexistente no Postgres.
 */
function publicadaPorMigration(tabela: string, sql: string): boolean {
  const direto = new RegExp(`supabase_realtime\\s+ADD\\s+TABLE\\s+(public\\.)?${tabela}\\b`, 'i');
  const emLista = new RegExp(`FOREACH[\\s\\S]{0,900}?['"]${tabela}['"][\\s\\S]{0,400}?ADD TABLE`, 'i');
  return direto.test(sql) || emLista.test(sql);
}

describe('publicação de tempo real (etapa 298)', () => {
  it('toda tabela assinada pelo código tem migration que a publica', () => {
    const sql = sqlTexto();
    const semPublicacao = tabelasAssinadas()
      .filter((t) => !(t in NAO_PUBLICADAS_DE_PROPOSITO))
      .filter((t) => !publicadaPorMigration(t, sql));

    expect(semPublicacao).toEqual([]);
  });

  it('a migration da etapa 298 publica password_reset_requests e as 6 feitas pela UI', () => {
    const arquivo = migrations().find((f) => f.includes('publicar_password_reset_requests'));
    expect(arquivo).toBeDefined();
    const sql = readFileSync(path.join(migrationsDir, arquivo as string), 'utf8');
    for (const tabela of [
      'password_reset_requests',
      'maintenance_records',
      'maintenance_schedules',
      'operator_goals',
      'technical_conversations',
      'technical_sheets',
      'tpm_parameter_alerts',
    ]) {
      expect(sql).toContain(`'${tabela}'`);
    }
    // idempotente: confere a publicação antes de adicionar
    expect(sql).toMatch(/IF NOT EXISTS \(\s*SELECT 1 FROM pg_publication_tables/);
  });

  it('a checagem reprova tabela assinada sem publicação', () => {
    const sql = sqlTexto();
    const falsa = 'tabela_assinada_sem_publicacao_etapa_298';
    expect(publicadaPorMigration(falsa, sql)).toBe(false);
  });

  it('a checagem aceita tanto ADD TABLE direto quanto a lista do laço FOREACH', () => {
    expect(publicadaPorMigration('jobs', sqlTexto())).toBe(true);
    expect(publicadaPorMigration('security_events', sqlTexto())).toBe(true);
  });

  it('a lista de exceções não cita tabela que não é assinada', () => {
    const assinadas = tabelasAssinadas();
    const fantasma = Object.keys(NAO_PUBLICADAS_DE_PROPOSITO).filter((t) => !assinadas.includes(t));
    expect(fantasma).toEqual([]);
  });
});