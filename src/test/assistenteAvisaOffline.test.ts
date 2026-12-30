import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const pagina = readFileSync(
  path.join(process.cwd(), 'src/pages/TechnicalAssistantPage.tsx'),
  'utf8',
);

/** A pagina e lida como texto: a palavra acentuada e escrita sem acento a
 *  esquerda e acentuada aqui, para o teste nao depender de encoding. */
describe('assistente tecnico avisa quando perde a rede', () => {
  it('usa o status real da conexao em vez de afirmar Online fixo', () => {
    expect(pagina).toContain('useNetworkStatus');
    expect(pagina).toMatch(/!isOnline\s*\?\s*"Status: Offline"/);
    expect(pagina).toMatch(/assistenteOk\s*\?\s*"Status: Online"/);
    // A.11.47: "Sincronizado com SPC" era afirmacao fixa sem checagem real.
    expect(pagina).not.toContain('Sincronizado com SPC');
    expect(pagina).toContain('Conexão com a internet ativa');
  });

  it('mostra o estado real da IA, nao so o da rede', () => {
    expect(pagina).toContain('useSaudeAssistente()');
    // A saude do assistente nao e binaria: a pagina distingue checando,
    // sem provedor configurado, operacional e sem resposta.
    expect(pagina).toContain("saudeAssistente === 'verificando'");
    expect(pagina).toContain("const iaSemProvedor = saudeAssistente === 'sem-provedor'");
    expect(pagina).toContain("const iaInstavel = saudeAssistente === 'indisponivel'");
    expect(pagina).toContain('"Status: Inst');
    expect(pagina).toContain('"Status: Verificando"');
    // O booleano antigo (iaFora) so somava rede e IA e perdia a diferenca entre
    // "sem provedor" e "instavel"; hoje a placa ao lado do status separa os dois
    // e o detalhe diz ao usuario qual e' o problema.
    expect(pagina).toContain('const placaAssistente = !isOnline');
    expect(pagina).toContain("const detalheStatusAssistente");
    expect(pagina).not.toContain('const iaFora =');
  });

  it('monta o OfflineOverlay com botao de tentar novamente', () => {
    expect(pagina).toContain('<OfflineOverlay />');
  });
});
