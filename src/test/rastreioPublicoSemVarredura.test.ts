import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Trava a correção da etapa 025: varredura de pedidos pelo rastreio público.
//
// O defeito medido em produção: get_public_tracking aceitava só p_order_number e
// o número é gerado no navegador como ORD-<epoch>, então uma varredura cega
// devolvia pedido completo (produto, status, prazo) sem credencial. A correção
// exige uma confirmação (últimas 4 posições do id ou código da transportadora).
//
// A leitura é sobre TODOS os arquivos, não só a última por nome: deploy.yml usa
// `supabase db push --include-all` e uma migration com timestamp anterior pode
// ser adicionada e aplicada depois.
const dir = path.join(process.cwd(), 'supabase', 'migrations');
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .map((f) => readFileSync(path.join(dir, f), 'utf8'))
  .join('\n');

describe('rastreio público exige confirmação (etapa 025)', () => {
  it('a assinatura em uso recebe p_confirmacao', () => {
    expect(sql).toMatch(/FUNCTION\s+public\.get_public_tracking\(\s*p_job_id uuid[^)]*p_confirmacao text/i);
  });

  it('sem a confirmação a função devolve lista vazia', () => {
    expect(sql).toMatch(/IF v_numero IS NULL OR v_conf = '' THEN\s*RETURN '\[\]'::jsonb/i);
  });

  it('a assinatura antiga de 2 argumentos é aposentada por DROP', () => {
    expect(sql).toMatch(/DROP FUNCTION IF EXISTS public\.get_public_tracking\(uuid, text\);/i);
  });

  it('o INSERT de telemetria está numa função gravável (não STABLE)', () => {
    // Função STABLE com INSERT aborta com 25006 e derruba o rastreio para todos.
    expect(sql).not.toMatch(/STABLE\s+SET search_path = public, pg_temp\s+AS \$\$[\s\S]{0,4000}INSERT INTO public\.rate_limit_logs/i);
  });
});
