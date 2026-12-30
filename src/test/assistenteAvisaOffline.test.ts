import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const pagina = readFileSync(
  path.join(process.cwd(), 'src/pages/TechnicalAssistantPage.tsx'),
  'utf8',
);

describe('assistente tecnico avisa quando perde a rede', () => {
  it('usa o status real da conexao em vez de afirmar Online fixo', () => {
    expect(pagina).toContain('useNetworkStatus');
    expect(pagina).toContain('isOnline ? "Status: Online" : "Status: Offline"');
    expect(pagina).toContain('isOnline ? "Rede disponível" : "Sem conexão de rede"');
    expect(pagina).not.toContain('Sincronizado com SPC');
  });

  it('monta o OfflineOverlay com botao de tentar novamente', () => {
    expect(pagina).toContain('<OfflineOverlay />');
  });
});
