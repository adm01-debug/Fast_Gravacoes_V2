import { describe, expect, it } from 'vitest';
import { moduloDePrefetch } from './useRoutePrefetch';

describe('moduloDePrefetch — prefetch por hover usa o registro de rotas (A.18b.3)', () => {
  it('reconhece a rota de nova ordem, que antes nao tinha modulo', () => {
    expect(moduloDePrefetch('/new-job')).toBeTypeOf('function');
  });

  it('ignora query string e hash do deep link', () => {
    expect(moduloDePrefetch('/kanban?modal=job&id=abc')).toBeTypeOf('function');
    expect(moduloDePrefetch('/kanban#topo')).toBeTypeOf('function');
  });

  it('devolve indefinido para endereco fora do registro', () => {
    expect(moduloDePrefetch('/rota-que-nao-existe')).toBeUndefined();
  });
});
