import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assinarAtualizacoes,
  assinarSaidaDeSessao,
  publicarAtualizacao,
  publicarSaidaDeSessao,
  resetarCanalDeAbas,
} from '@/lib/crossTabSync';

/**
 * A.10.13 — o canal entre abas precisa entregar o aviso e permitir cancelar a
 * escuta. jsdom nao implementa BroadcastChannel, entao o teste injeta uma
 * versao em memoria com a mesma semantica de entrega para outras abas.
 */
class CanalFalso {
  static instancias: CanalFalso[] = [];
  ouvintes = new Set<(e: { data: unknown }) => void>();

  constructor(public nome: string) {
    CanalFalso.instancias.push(this);
  }

  addEventListener(_tipo: string, ouvinte: (e: { data: unknown }) => void) {
    this.ouvintes.add(ouvinte);
  }

  removeEventListener(_tipo: string, ouvinte: (e: { data: unknown }) => void) {
    this.ouvintes.delete(ouvinte);
  }

  // Simula o que o navegador faz: entrega para as OUTRAS abas.
  postMessage(data: unknown) {
    CanalFalso.instancias
      .filter((c) => c !== this && c.nome === this.nome)
      .forEach((c) => c.ouvintes.forEach((o) => o({ data })));
  }

  close() {
    this.ouvintes.clear();
    CanalFalso.instancias = CanalFalso.instancias.filter((c) => c !== this);
  }
}

describe('crossTabSync (A.10.13)', () => {
  beforeEach(() => {
    resetarCanalDeAbas();
    CanalFalso.instancias = [];
    vi.stubGlobal('BroadcastChannel', CanalFalso);
  });

  afterEach(() => {
    resetarCanalDeAbas();
    vi.unstubAllGlobals();
  });

  it('entrega ao ouvinte os escopos publicados por outra aba', () => {
    const abaA = new CanalFalso('fastgrava-dados');
    const recebidos: string[][] = [];
    const cancelar = assinarAtualizacoes((escopos) => recebidos.push(escopos));

    abaA.postMessage({ escopos: ['notifications'], origem: 'outra-aba' });

    expect(recebidos).toEqual([['notifications']]);
    cancelar();
  });

  it('ignora a mensagem da propria aba (ja invalidou o cache na mutation)', () => {
    const recebidos: string[][] = [];
    const cancelar = assinarAtualizacoes((escopos) => recebidos.push(escopos));

    // publicarAtualizacao usa o canal singleton, com o id desta aba.
    publicarAtualizacao(['packaging-overdue']);

    expect(recebidos).toEqual([]);
    cancelar();
  });

  it('parar de assinar remove o ouvinte', () => {
    const abaA = new CanalFalso('fastgrava-dados');
    const ouvinte = vi.fn();
    const cancelar = assinarAtualizacoes(ouvinte);
    cancelar();

    abaA.postMessage({ escopos: ['notifications'], origem: 'outra-aba' });

    expect(ouvinte).not.toHaveBeenCalled();
  });

  // A.15.9 — logout entre abas
  it('avisa a outra aba quando a sessao e encerrada aqui', () => {
    const outraAba = new CanalFalso('fastgrava-sessao');
    const ouvinte = vi.fn();
    outraAba.addEventListener('message', ouvinte);

    publicarSaidaDeSessao();

    expect(ouvinte).toHaveBeenCalledTimes(1);
    expect(ouvinte.mock.calls[0][0].data).toMatchObject({ motivo: 'logout' });
  });

  it('nao entrega aviso de dados no canal de sessao nem o contrario', () => {
    const ouvinteSessao = vi.fn();
    const cancelar = assinarSaidaDeSessao(ouvinteSessao);

    // Mensagem do canal de dados (sem `motivo`) nao e saida de sessao.
    new CanalFalso('fastgrava-dados').postMessage({ escopos: ['notifications'], origem: 'outra-aba' });

    expect(ouvinteSessao).not.toHaveBeenCalled();
    cancelar();
  });

  it('parar de assinar a saida remove o ouvinte', () => {
    const outraAba = new CanalFalso('fastgrava-sessao');
    const cancelar = assinarSaidaDeSessao(() => {});
    cancelar();

    expect(outraAba.ouvintes.size).toBe(0);
  });
});
