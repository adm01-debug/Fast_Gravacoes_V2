import { describe, expect, it } from 'vitest';
import { scannerJobLink } from './scanner-links';

describe('scannerJobLink (A.6.6)', () => {
  it('aponta para o detalhe canonico da OS e preserva o numero na busca', () => {
    const url = scannerJobLink({
      id: '5f1c2a3e-0000-4000-8000-abcdefabcdef',
      order_number: 'OS-123',
    });

    expect(url).toBe(
      '/kanban?modal=job&id=5f1c2a3e-0000-4000-8000-abcdefabcdef&os=OS-123&origem=%2Fscanner'
    );
    const params = new URLSearchParams(url.slice(url.indexOf('?')));
    expect(params.get('modal')).toBe('job');
    expect(params.get('id')).toBe('5f1c2a3e-0000-4000-8000-abcdefabcdef');
    expect(params.get('os')).toBe('OS-123');
  });

  it('codifica numero de OS com caracteres especiais sem quebrar os parametros', () => {
    const url = scannerJobLink({ id: 'abc', order_number: 'OS 12/3 & 4' });
    const params = new URLSearchParams(url.slice(url.indexOf('?')));

    expect(params.get('os')).toBe('OS 12/3 & 4');
    expect(params.get('id')).toBe('abc');
    expect(params.get('modal')).toBe('job');
  });

  // A.6.7: o Voltar do quadro devolve o operador ao leitor (OS seguinte).
  it('carrega a origem para o Voltar voltar ao scanner', () => {
    const url = scannerJobLink({ id: 'abc', order_number: 'OS-1' });
    const params = new URLSearchParams(url.slice(url.indexOf('?')));
    expect(params.get('origem')).toBe('/scanner');
  });
});
