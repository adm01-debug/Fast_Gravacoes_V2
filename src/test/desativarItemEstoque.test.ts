import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Etapa 281 -- desativar item de estoque em vez de excluir.
 *
 * Excluir apagaria a referencia que inventory_movements guarda e o consumo
 * historico deixaria de fechar. A guarda verifica que as tres pontas existem:
 * a coluna no banco (migration), o tipo gerado e o caminho na tela.
 */
const ler = (rel: string) =>
  readFileSync(resolve(process.cwd(), rel), 'utf-8');

describe('desativar item de estoque (etapa 281)', () => {
  it('a migration cria is_active, a trilha de desativacao e o indice parcial', () => {
    const sql = ler('supabase/migrations/20261205130600_f281_desativar_item_de_estoque.sql');
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true/);
    expect(sql).toMatch(/deactivated_at timestamptz/);
    expect(sql).toMatch(/deactivated_by uuid/);
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS idx_inventory_items_active/);
    // Idempotente: reaplicar nao pode quebrar.
    expect(sql).not.toMatch(/ADD COLUMN (?!IF NOT EXISTS)/);
  });

  it('o tipo gerado do Supabase expoe a coluna nos tres blocos', () => {
    const tipos = ler('src/integrations/supabase/types.ts');
    const bloco = tipos.slice(
      tipos.indexOf('      inventory_items: {'),
      tipos.indexOf('      inventory_movements: {'),
    );
    expect(bloco).toMatch(/Row: \{[\s\S]*?is_active: boolean/);
    expect(bloco).toMatch(/Insert: \{[\s\S]*?is_active\?: boolean/);
    expect(bloco).toMatch(/Update: \{[\s\S]*?is_active\?: boolean/);
  });

  it('o hook grava is_active junto com a trilha, nao so o booleano', () => {
    const hook = ler('src/features/inventory/hooks/useInventory.ts');
    expect(hook).toContain('setItemActive');
    expect(hook).toContain('is_active: active');
    expect(hook).toContain('deactivated_at: active ? null : new Date().toISOString()');
    expect(hook).toContain('deactivated_by');
  });

  it('a tela oferece o controle apenas para quem gerencia o cadastro', () => {
    const page = ler('src/pages/InventoryPage.tsx');
    expect(page).toMatch(/onToggleActive=\{canDeactivateItems/);
    const card = ler('src/features/inventory/components/inventory-page/InventoryCard.tsx');
    expect(card).toContain('onToggleActive');
    expect(card).toMatch(/aria-label=\{item\.is_active \? `Desativar/);
  });

  it('item desativado sai das listas de reposicao e de alerta', () => {
    for (const arquivo of ['src/pages/InventoryPage.tsx', 'src/components/dashboard/InventoryAlertsWidget.tsx']) {
      const fonte = ler(arquivo);
      expect(fonte).toMatch(/is_active !== false && .*current_stock <= .*min_stock_level/);
    }
  });
});