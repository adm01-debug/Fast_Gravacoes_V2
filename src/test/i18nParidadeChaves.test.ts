import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';

type Dicionario = { [chave: string]: string | Dicionario };

function achatar(dicionario: Dicionario, prefixo = ''): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(dicionario)) {
    const caminho = prefixo ? `${prefixo}.${chave}` : chave;
    if (typeof valor === 'string') {
      saida[caminho] = valor;
    } else {
      Object.assign(saida, achatar(valor, caminho));
    }
  }
  return saida;
}

function recurso(codigo: string): Dicionario {
  const recursos = (i18n.options.resources ?? {}) as Record<string, { translation: Dicionario }>;
  const entrada = recursos[codigo];
  if (!entrada) throw new Error(`Locale ${codigo} nao carregado`);
  return entrada.translation;
}

// A.18b.88/89/90: sem isso o es-ES voltou a ficar 62 chaves atras do pt-BR.
describe('paridade de chaves entre os idiomas', () => {
  const ptBR = achatar(recurso('pt-BR'));

  it.each(['en-US', 'es-ES'])('%s cobre todas as chaves do pt-BR', (codigo) => {
    const traduzido = achatar(recurso(codigo));
    const faltando = Object.keys(ptBR).filter((chave) => !(chave in traduzido));
    expect(faltando).toEqual([]);
  });

  it.each(['en-US', 'es-ES'])('%s nao tem chave que o pt-BR nao tenha', (codigo) => {
    const traduzido = achatar(recurso(codigo));
    const sobrando = Object.keys(traduzido).filter((chave) => !(chave in ptBR));
    expect(sobrando).toEqual([]);
  });

});
