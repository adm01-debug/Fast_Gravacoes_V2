import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Um pedido pendente com mais de 24h fazia request_password_reset estourar 23505
// no indice de um pendente por e-mail. A trava olha a ULTIMA definicao por nome
// de arquivo, porque qualquer CREATE OR REPLACE posterior pode desfazer a correção.
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const DEFINICAO =
  /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.request_password_reset[\s\S]*?AS\s+(\$\w*\$)([\s\S]*?)\1/gi;

const definicoes = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .flatMap((file) =>
    [...readFileSync(path.join(migrationsDir, file), 'utf8').matchAll(DEFINICAO)].map((m) => ({
      file,
      texto: m[0],
    })),
  );
const vigente = definicoes[definicoes.length - 1];

describe('request_password_reset — pendente antigo não bloqueia o e-mail', () => {
  // O gestor só é avisado por INSERT (useRealtimeResetRequests): renovar o
  // pendente por UPDATE o deixaria mudo e reescreveria o pedido de outra pessoa.
  it('encerra o pendente fora da janela sem reescrever nome nem validade', () => {
    const update = vigente.texto.match(/UPDATE public\.password_reset_requests[\s\S]*?;/);
    expect(update, vigente.file).not.toBeNull();
    expect(update?.[0]).toMatch(
      /SET status = 'rejected',\s+rejection_reason = 'substituído por novo pedido'\s+WHERE/,
    );
    expect(update?.[0]).toMatch(/status = 'pending'\s+AND created_at <= now\(\) - v_janela/);
  });

  it('grava o novo pedido por INSERT e não estoura em chamada simultânea', () => {
    expect(vigente.texto, vigente.file).toMatch(
      /INSERT INTO public\.password_reset_requests[\s\S]*?ON CONFLICT \(user_email\) WHERE status = 'pending' DO NOTHING\s+RETURNING id INTO v_id/,
    );
    expect(vigente.texto).not.toMatch(/DO UPDATE/);
    expect(vigente.texto).toMatch(/IF v_id IS NULL THEN\s+RETURN[^;]*'motivo', 'pendente'/);
  });

  it('mantém a recusa em 24h, o teto de 7 dias e o contexto da função', () => {
    expect(vigente.texto).toMatch(/created_at > now\(\) - v_janela/);
    expect(vigente.texto).toMatch(/'motivo', 'pendente'/);
    expect(vigente.texto).toMatch(/least\(greatest\(coalesce\(p_expires_days, 7\), 1\), 7\)/);
    expect(vigente.texto).toMatch(/SECURITY DEFINER/);
    expect(vigente.texto).toMatch(/SET search_path TO 'public', 'pg_temp'/);
  });
});
