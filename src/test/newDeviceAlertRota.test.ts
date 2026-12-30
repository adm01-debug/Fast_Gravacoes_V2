import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A.10.10 / A.10.61: o push de "novo dispositivo" abria `/seguranca`, rota que
 * nao existe (a tela e `/security`) — o operador recebia o alerta e caia no 404
 * do app. O service worker ja foi corrigido (`public/sw.js`, coberto em
 * manifestPwa.test.ts); a edge function que monta esse push ficou para tras e
 * nao era coberta por teste nenhum.
 */
describe('new-device-alert — o push aponta para uma rota declarada', () => {
  const fonte = fs.readFileSync(
    path.join(process.cwd(), 'supabase/functions/new-device-alert/index.ts'),
    'utf8'
  );
  const rotas = fs.readFileSync(path.join(process.cwd(), 'src/routes/AppRoutes.tsx'), 'utf8');

  it('nao cita mais a rota inexistente', () => {
    expect(fonte).not.toContain('/seguranca');
  });

  it('a rota do push existe em AppRoutes.tsx', () => {
    const destinos = [...fonte.matchAll(/url:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(destinos.length).toBeGreaterThan(0);
    for (const rota of destinos) {
      expect(rotas, `rota ${rota} nao declarada`).toContain(`path="${rota}"`);
    }
  });
});
