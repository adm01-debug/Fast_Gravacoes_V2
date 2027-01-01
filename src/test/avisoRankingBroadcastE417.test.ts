import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const raiz = path.resolve(__dirname, '../..');
const sql = readFileSync(
  path.join(raiz, 'supabase/migrations/20261209164000_g18_despacha_push_pendente.sql'),
  'utf8',
);
const edge = readFileSync(path.join(raiz, 'supabase/functions/send-push-notification/index.ts'), 'utf8');
// E417: o aviso de fim de periodo do ranking (calculate-rankings) e' gravado
// como broadcast (`user_id: null`). O despacho filtrava `user_id IS NOT NULL`
// e jogava fora justamente essas linhas: o aviso nunca chegava a ninguem.
describe('E417 - aviso de ranking (broadcast sem dono) e despachado', () => {
  const rankings = readFileSync(path.join(raiz, 'supabase/functions/calculate-rankings/index.ts'), 'utf8');

  it('o calculo grava o aviso sem dono, e a edge nao descarta linha sem dono', () => {
    expect(rankings).toMatch(/user_id: null,[\s\S]{0,400}status: "pending"/);
    expect(edge).not.toMatch(/\.not\("user_id", "is", null\)/);
  });

  it('a rotina do banco mantem o filtro por dono (producao inalterada) e a edge aceita a linha sem dono', () => {
    // O filtro do banco (user_id IS NOT NULL) segue igual em producao; o aviso
    // de ranking e despachado pela edge, que passou a aceitar user_id nulo.
    expect(sql).toMatch(/WHERE user_id IS NOT NULL/);
    expect(edge).toMatch(/let consultaInscricoes = supabase\.from\("push_subscriptions"\)\.select\("\*"\);/);
  });

  it('a linha sem dono vai para todos os inscritos e a linha com dono so para o dele', () => {
    expect(edge).toMatch(/n\.user_id === null\s*\n\s*\? \[\.\.\.porUsuario\.values\(\)\]\.flat\(\)\s*\n\s*: \(porUsuario\.get\(n\.user_id\) \?\? \[\]\)/);
    expect(edge).toMatch(/const emailsZapp = n\.user_id === null\s*\n\s*\? \[\.\.\.contatoPorUsuario\.values\(\)\]/);
  });

  it('aviso de ranking nao e marcador de dedupe nem fica fora da janela', () => {
    expect(rankings).toMatch(/type: "ranking_fechado"/);
    expect(rankings).not.toMatch(/cron_email_sent/);
  });
});
