import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A.8.72: o atalho `useShiftSchedule` existe para que todos os leitores de
 * `business_config.shift_schedule` usem a mesma normalizacao. Enquanto ele
 * nao tinha consumidor, `ShiftScheduleCard` e `useOEE` repetiam a leitura e
 * podiam divergir do fallback.
 */
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const consumidores = [
  'src/components/settings/ShiftScheduleCard.tsx',
  'src/features/production/hooks/useOEE.ts',
  // A.8.72: as telas que mostram o turno (resumo, passagem, widget e modal)
  // tambem liam os rotulos/horarios fixos do codigo.
  'src/components/shift/AutoShiftSummary.tsx',
  'src/components/shift/CreateHandoverModal.tsx',
  'src/pages/ShiftHandoverPage.tsx',
  'src/components/dashboard/ShiftHandoverWidget.tsx',
];

describe('consumidores dos turnos', () => {
  it.each(consumidores)('%s le os turnos pelo hook unico', (arquivo) => {
    const fonte = readFileSync(resolve(raiz, arquivo), 'utf-8');
    expect(fonte).toContain('useShiftSchedule');
    expect(fonte).not.toContain("getConfig<unknown>('shift_schedule'");
  });
});
