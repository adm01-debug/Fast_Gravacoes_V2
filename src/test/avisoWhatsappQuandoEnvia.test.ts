import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ler = (p: string) =>
  readFileSync(`supabase/functions/${p}/index.ts`, 'utf8');

describe('aviso por WhatsApp', () => {
  it('new-device-alert so avisa em dispositivo novo, nao a cada login', () => {
    expect(ler('new-device-alert')).toMatch(
      /const whatsapp = !isNewDevice \? \{[^}]*\} : await enviarAvisoAColaboradores\(/
    );
  });

  it('send-loss-risk-alert nao segura o e-mail esperando o WhatsApp', () => {
    const fonte = ler('send-loss-risk-alert');
    expect(fonte).toMatch(/envioWhatsapp = enviarAvisoAColaboradores\(/);
    expect(fonte).not.toMatch(/await enviarAvisoAColaboradores\(/);
  });
});
