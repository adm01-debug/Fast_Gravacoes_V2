import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const fonte = readFileSync(resolve(process.cwd(), 'src/pages/PackagingKioskPage.tsx'), 'utf8');

describe('relogio do quiosque (A.18b.60)', () => {
  it('mantem a hora em estado alimentado por intervalo', () => {
    expect(fonte).toMatch(/const \[agora, setAgora\] = useState\(\(\) => new Date\(\)\)/);
    expect(fonte).toMatch(/setInterval\(\(\) => setAgora\(new Date\(\)\)/);
    expect(fonte).toMatch(/clearInterval\(tique\)/);
  });

  it('nao formata a hora direto no render', () => {
    expect(fonte).not.toContain('format(new Date()');
    expect(fonte).toContain('format(agora,');
  });
});
