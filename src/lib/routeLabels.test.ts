import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUTE_LABELS, routeLabel, segmentLabel } from './routeLabels';

const appRoutes = readFileSync(resolve(__dirname, '../routes/AppRoutes.tsx'), 'utf8');
const declaradas = Array.from(appRoutes.matchAll(/<Route\s+path="([^"]+)"/g), (m) => m[1]);

describe('routeLabels', () => {
  it('lê as rotas declaradas em AppRoutes', () => {
    expect(declaradas.length).toBeGreaterThan(20);
  });

  it('toda rota com tela tem rótulo (A.18.32/A.18.33)', () => {
    // `*` é o 404 e `:id` são páginas de detalhe — o nome vem do recurso.
    const semRotulo = declaradas.filter(
      (rota) => rota !== '*' && !rota.includes(':') && !routeLabel(rota)
    );
    expect(semRotulo).toEqual([]);
  });

  it('normaliza barra final', () => {
    expect(routeLabel('/oee/')).toBe('OEE');
    expect(routeLabel('/rota-inexistente')).toBeUndefined();
  });

  it('segmento conhecido usa o rótulo oficial, desconhecido vira título', () => {
    expect(segmentLabel('')).toBe('Início');
    expect(segmentLabel('shift-handover')).toBe('Passagem de Turno');
    expect(segmentLabel('integrations')).toBe('Integrações');
    expect(segmentLabel('foo-bar')).toBe('Foo bar');
  });

  it('não repete a mesma rota com nomes diferentes', () => {
    expect(ROUTE_LABELS['/master-api']).toBe('API Mestre');
    expect(ROUTE_LABELS['/executive']).toBe('Dashboard Executivo');
  });
});
