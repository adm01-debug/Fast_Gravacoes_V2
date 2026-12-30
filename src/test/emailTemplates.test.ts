import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Etapa 009 — os e-mails de autenticação são disparados pelo Supabase Auth, não
 * pela aplicação: o conteúdo vive em `supabase/templates/` e é aplicado no
 * painel. Este teste impede que um arquivo (ou um assunto) suma na refatoração
 * e que algum template volte para o inglês.
 */
const DIR = path.join(process.cwd(), 'supabase', 'templates');

const EVENTOS = [
  { evento: 'confirmacao', nome: 'cadastro' },
  { evento: 'convite', nome: 'convite' },
  { evento: 'recuperacao', nome: 'redefinição de senha' },
  { evento: 'redefinicao', nome: 'senha alterada' },
  { evento: 'troca-email', nome: 'troca de e-mail' },
];

describe('templates de e-mail de autenticação (etapa 009)', () => {
  it.each(EVENTOS)('$evento.html existe, usa o link de confirmação e está em português', ({ evento }) => {
    const arquivo = path.join(DIR, `${evento}.html`);
    expect(existsSync(arquivo), `${evento}.html ausente`).toBe(true);

    const html = readFileSync(arquivo, 'utf8');
    expect(html).toContain('{{ .ConfirmationURL }}');
    expect(html).toContain('lang="pt-BR"');
    expect(html).toContain('Fast Gravações');
    expect(html).toMatch(/[ãáâçéêíóôõú]/);
    // Restos de template padrão do Supabase em inglês.
    expect(html).not.toMatch(/Follow this link|Confirm your|Reset password|Invite/);
  });

  it.each(EVENTOS)('o assunto de $evento está em português e identifica o sistema', ({ evento }) => {
    const arquivo = path.join(DIR, `assunto-${evento}.txt`);
    expect(existsSync(arquivo), `assunto-${evento}.txt ausente`).toBe(true);

    const assunto = readFileSync(arquivo, 'utf8').trim();
    expect(assunto.length).toBeGreaterThan(8);
    expect(assunto).toMatch(/Gravações/);
    expect(assunto).not.toMatch(/Confirm your|Reset|Invite|Magic Link/i);
  });

  it('o guia de aplicação explica os cinco eventos', () => {
    const guia = readFileSync(path.join(DIR, 'README.md'), 'utf8');
    for (const { evento } of EVENTOS) {
      expect(guia, `${evento} não citado no README`).toContain(`${evento}.html`);
    }
    expect(guia).toContain('Authentication');
  });
});