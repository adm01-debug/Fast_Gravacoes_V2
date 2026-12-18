import { describe, it, expect } from 'vitest';
import ptBR from '@/i18n/locales/pt-BR.json';
import enUS from '@/i18n/locales/en-US.json';
import esES from '@/i18n/locales/es-ES.json';

type Arvore = { [chave: string]: string | Arvore };

function achatar(arvore: Arvore, prefixo = ''): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(arvore)) {
    const caminho = prefixo ? `${prefixo}.${chave}` : chave;
    if (typeof valor === 'string') saida[caminho] = valor;
    else Object.assign(saida, achatar(valor, caminho));
  }
  return saida;
}

function variaveis(texto: string): string[] {
  return [...texto.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]).sort();
}

const PT = achatar(ptBR as Arvore);
const LOCAIS = [
  { idioma: 'en-US', arvore: enUS as Arvore },
  { idioma: 'es-ES', arvore: esES as Arvore },
];

describe('locales — paridade com pt-BR', () => {
  for (const { idioma, arvore } of LOCAIS) {
    const traduzido = achatar(arvore);

    it(`${idioma} não deixa nenhuma chave cair no texto padrão em português`, () => {
      const faltando = Object.keys(PT).filter((chave) => !(chave in traduzido));
      expect(faltando).toEqual([]);
    });

    it(`${idioma} mantém as mesmas variáveis de interpolação`, () => {
      const divergentes = Object.keys(PT)
        .filter((chave) => chave in traduzido)
        .filter((chave) => variaveis(PT[chave]).join('|') !== variaveis(traduzido[chave]).join('|'))
        .map((chave) => `${chave}: pt=${PT[chave]} | ${idioma}=${traduzido[chave]}`);
      expect(divergentes).toEqual([]);
    });
  }
});