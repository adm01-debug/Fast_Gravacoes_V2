import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({}) } }));

import { VAPID_PUBLIC_KEY } from './registrarAssinaturaPush';

// A.10.94/A.10.89..A.10.95: a chave publica VAPID aparecia fixa em tres
// arquivos. Se alguem voltar a copiar o literal, o send-push-notification
// passa a cifrar para uma chave que a tela nao usa e o push para de chegar.

const CHAVE = 'BNqegy2GmfICoO05Urf9cuBPcEBFBUXhZSQQbQUvT0xta8hOQU3iZOwUnLh4ahv0qA5hELrJCkPf7xE4B99psuo';

function varrer(dir: string, achados: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      varrer(caminho, achados);
    } else if (/\.(ts|tsx)$/.test(nome) && !/\.test\.(ts|tsx)$/.test(nome)) {
      if (readFileSync(caminho, 'utf8').includes(CHAVE)) achados.push(caminho);
    }
  }
  return achados;
}

describe('chave publica VAPID', () => {
  it('tem um dono unico em src', () => {
    expect(varrer('src').sort()).toEqual(['src/features/notifications/lib/registrarAssinaturaPush.ts']);
  });

  it('e lida de VITE_VAPID_PUBLIC_KEY, sem literal espalhado', () => {
    const fonte = readFileSync('src/features/notifications/lib/registrarAssinaturaPush.ts', 'utf8');
    expect(fonte).toContain("import.meta.env.VITE_VAPID_PUBLIC_KEY");
    expect(VAPID_PUBLIC_KEY.length).toBeGreaterThan(80);
  });
});
