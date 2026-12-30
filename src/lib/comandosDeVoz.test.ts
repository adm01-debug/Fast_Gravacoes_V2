import { describe, expect, it } from 'vitest';
import {
  acaoDeBusca,
  acaoDeCriarOrdem,
  normalizarFala,
  podeAcessarRota,
  respostaDeEficienciaDeMaquina,
  respostaDeJobsEmProducao,
  resolverDestinoDeVoz,
} from './comandosDeVoz';
import { ROUTE_PATHS } from '@/routes/routePaths';

describe('comandosDeVoz', () => {
  it('normaliza acento, caixa e pontuacao da fala', () => {
    expect(normalizarFala('  Abrir a TELA de Máquinas!  ')).toBe('abrir a tela de maquinas');
  });

  it('resolve pelo apelido falado', () => {
    expect(resolverDestinoDeVoz('kanban')?.path).toBe(ROUTE_PATHS.kanban);
    expect(resolverDestinoDeVoz('quiosque')?.path).toBe(ROUTE_PATHS.kiosk);
    expect(resolverDestinoDeVoz('gêmeo digital')?.path).toBe(ROUTE_PATHS.digitalTwin);
  });

  it('nao casa sigla dentro de outra palavra', () => {
    expect(resolverDestinoDeVoz('relatorios fiscais')).toBeNull();
    expect(resolverDestinoDeVoz('os arquivadas')?.path).toBe(ROUTE_PATHS.archivedJobs);
  });

  it('resolve nome citado dentro da frase', () => {
    expect(resolverDestinoDeVoz('pode ir para a tela de indicadores')?.path).toBe(ROUTE_PATHS.kpis);
  });

  it('prefere o nome mais longo', () => {
    // "os arquivadas" nao pode ser lido como a sigla "os" do kanban.
    expect(resolverDestinoDeVoz('os arquivadas')?.path).toBe(ROUTE_PATHS.archivedJobs);
  });

  it('devolve null quando a tela nao existe', () => {
    expect(resolverDestinoDeVoz('tela de relatorios fiscais')).toBeNull();
  });

  it('respeita o perfil da rota', () => {
    const destino = resolverDestinoDeVoz('gemeo digital');
    expect(destino).not.toBeNull();
    expect(podeAcessarRota(destino!, 'operator')).toBe(false);
    expect(podeAcessarRota(destino!, 'coordinator')).toBe(true);
    // Sem perfil nao ha como provar que a rota e liberada.
    expect(podeAcessarRota(resolverDestinoDeVoz('kanban')!, null)).toBe(false);
    expect(podeAcessarRota(resolverDestinoDeVoz('passagem de turno')!, null)).toBe(true);
  });

  it('fala o numero real de ordens em producao', () => {
    expect(respostaDeJobsEmProducao(0)).toBe('Nenhuma ordem em produção neste momento.');
    expect(respostaDeJobsEmProducao(1)).toBe('Há 1 ordem em produção neste momento.');
    expect(respostaDeJobsEmProducao(8)).toBe('Há 8 ordens em produção neste momento.');
  });

  it('nao inventa eficiencia de maquina', () => {
    expect(respostaDeEficienciaDeMaquina('Serigrafia 1')).not.toContain('%');
  });

  it('leva a busca falada para o Kanban filtrado', () => {
    const acao = acaoDeBusca('OS-123', 'operator');
    expect(acao.aviso).toBeNull();
    expect(acao.path).toBe(`${ROUTE_PATHS.kanban}?os=OS-123`);
    expect(acaoDeBusca('etiqueta azul', 'coordinator').path).toBe(
      `${ROUTE_PATHS.kanban}?os=etiqueta%20azul`,
    );
    expect(acaoDeBusca('   ', 'operator').path).toBe(ROUTE_PATHS.kanban);
  });

  it('nao cria ordem para quem nao pode abrir o formulario', () => {
    expect(acaoDeCriarOrdem('operator')).toEqual({
      path: null,
      aviso: 'Criar ordem é restrito à coordenação e gerência.',
    });
    expect(acaoDeCriarOrdem('coordinator').path).toBe(ROUTE_PATHS.newJob);
    expect(acaoDeCriarOrdem(null).path).toBeNull();
  });
});
