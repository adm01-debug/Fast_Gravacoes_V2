import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A.18.66 — o sistema é usado em tablet no chão de fábrica, com luva. O
 * tamanho `icon` do botão tinha 40×40px, abaixo do mínimo de 44×44 recomendado
 * para alvo de toque. Como é a variante compartilhada por ~160 botões, subir
 * aqui corrige a plataforma inteira de uma vez.
 */
const MINIMO_PX = 44;

function px(classe: string): number {
  // Escala do Tailwind: 1 = 0,25rem = 4px.
  return Number(classe.slice(2)) * 4;
}

describe('alvo de toque (A.18.66)', () => {
  it('a variante icon do Button tem pelo menos 44x44px', () => {
    const fonte = readFileSync(join(process.cwd(), 'src/components/ui/button.tsx'), 'utf8');
    const linha = fonte.split('\n').find((l) => l.includes('icon: "h-'));
    expect(linha, 'variante icon não encontrada em button.tsx').toBeTruthy();
    const alturas = [...linha!.matchAll(/[hw]-\d+/g)].map((m) => px(m[0]));
    expect(Math.min(...alturas)).toBeGreaterThanOrEqual(MINIMO_PX);
  });

  it('nenhum Button size="icon" é encolhido abaixo de 44px pelo className', () => {
    // `size="icon"` garante 44px, mas um `className="h-6 w-6"` por cima desfaz
    // o mínimo. Para botão menor no desktop, existem `icon-xs` (24px) e
    // `icon-sm` (32px), que mantêm 44px em telas pequenas.
    const arquivos = listarTsx(join(process.cwd(), 'src'));
    const ofensores: string[] = [];
    for (const arquivo of arquivos) {
      const fonte = readFileSync(arquivo, 'utf8');
      const tags = fonte.match(/<Button\b[^>]*>/g) ?? [];
      for (const tag of tags) {
        if (!/size="icon"/.test(tag)) continue;
        const classe = tag.match(/className=(?:"([^"]*)"|\{`([^`]*)`\})/);
        if (!classe) continue;
        const valor = classe[1] ?? classe[2] ?? '';
        if (/\bh-[4-9]\b/.test(valor) || /\bw-[4-9]\b/.test(valor)) {
          ofensores.push(`${arquivo.replace(process.cwd() + '/', '')}: ${valor.trim()}`);
        }
      }
    }
    expect(ofensores).toEqual([]);
  });
});

function listarTsx(dir: string): string[] {
  const saida: string[] = [];
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const caminho = join(dir, entrada.name);
    if (entrada.isDirectory()) saida.push(...listarTsx(caminho));
    else if (entrada.name.endsWith('.tsx') && !entrada.name.includes('.test.')) saida.push(caminho);
  }
  return saida;
}
