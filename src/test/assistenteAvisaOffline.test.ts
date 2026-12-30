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
    // A.11.48: o status deixou de ser um binario de rede. O rotulo agora combina
    // a conexao do navegador com a saude real da IA (`action=health`), entao
    // "Status: Online" fixo so continua valendo no ramo sem rede.
    expect(pagina).toContain('useSaudeAssistente');
    expect(pagina).toContain('rotuloStatusAssistente');
    expect(pagina).toContain('!isOnline');
    // A.11.47: "Sincronizado com SPC" era afirmacao fixa sem checagem real.
    expect(pagina).not.toContain('Sincronizado com SPC');
    expect(pagina).toContain('Conexão com a internet ativa');
  });

  it('a saude da IA vem da edge em action=health, nao de suposicao', () => {
    const edge = readFileSync(
      path.join(process.cwd(), 'supabase/functions/technical-assistant/index.ts'),
      'utf8',
    );
    expect(edge).toContain('"health"');
    expect(edge).toContain('provedor_configurado');
    expect(edge).toMatch(/status: provedorConfigurado \? 200 : 503/);
  });

  it('o hook trata os quatro estados sem cair em afirmacao otimista', () => {
    const hook = readFileSync(
      path.join(process.cwd(), 'src/hooks/useSaudeAssistente.ts'),
      'utf8',
    );
    for (const estado of ['verificando', 'operacional', 'sem-provedor', 'indisponivel']) {
      expect(hook).toContain(`'${estado}'`);
    }
    expect(hook).toContain('technical-assistant?action=health');
  });

  it('a tela nao afirma operacional quando a IA esta fora', () => {
    const rotulos = pagina.slice(pagina.indexOf('const rotuloStatusAssistente'));
    expect(rotulos).toContain('Status: IA sem provedor');
    expect(rotulos).toContain('Status: IA indispon');
    const trechoOperacional = rotulos.slice(0, rotulos.indexOf('saude === "operacional"'));
    expect(trechoOperacional).not.toContain('Status: Operacional');
  });

  it('monta o OfflineOverlay com botao de tentar novamente', () => {
    expect(pagina).toContain('<OfflineOverlay />');
  });
});
