import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Etapa A.1.29/A.1.30 da auditoria: `useWebSocketContext` existia sem nenhum
 * consumidor e o provider pagava um setInterval de 30 s que só fazia
 * `setStatus(prev => prev)` (re-render sem mudança). O status do socket agora é
 * usado pelo kiosk — a tela onde congelar sem aviso custa produção — e o
 * polling inútil saiu.
 */
const raiz = process.cwd();
const ler = (p: string) => readFileSync(path.join(raiz, p), 'utf8');

describe('status de tempo real tem consumidor (A.1.29/A.1.30)', () => {
  it('o kiosk mostra aviso quando o socket cai com internet boa', () => {
    const kiosk = ler('src/pages/KioskPage.tsx');
    expect(kiosk).toContain('useWebSocketContext');
    expect(kiosk).toContain('realtimeDown');
    expect(kiosk).toContain('TEMPO REAL INDISPONÍVEL');
  });

  it('não conta como queda enquanto o socket ainda está negociando', () => {
    expect(ler('src/pages/KioskPage.tsx')).toMatch(
      /realtimeStatus !== "connected" && realtimeStatus !== "connecting"/,
    );
  });

  it('o provider não tem mais o polling que só re-renderizava', () => {
    const ctx = ler('src/contexts/WebSocketContext.tsx');
    expect(ctx).not.toMatch(/setStatus\(\(prev\) => prev\)/);
  });

  it('sobra só o polling real de conexão, a cada 5 s', () => {
    const ctx = ler('src/contexts/WebSocketContext.tsx');
    const intervalos = ctx.match(/setInterval\([^,]+,\s*(\d+)\)/g) ?? [];
    expect(intervalos).toHaveLength(1);
    expect(intervalos[0]).toContain('5000');
  });
});