import { describe, expect, it } from 'vitest';
import { queryKeys } from './queryKeys';

// Os valores abaixo são o contrato: a invalidação do react-query casa por
// prefixo, então trocar um nome aqui separa leitura de invalidação.
describe('queryKeys', () => {
  it('estoque e lotes', () => {
    const { inventory, lots } = queryKeys;
    expect(inventory.items).toEqual(['inventory-items']);
    expect(inventory.movements).toEqual(['inventory-movements']);
    expect(inventory.movementsOf('i1')).toEqual(['inventory-movements', 'i1']);
    expect(inventory.movementsOf(undefined)).toEqual(['inventory-movements', undefined]);
    expect(lots.all).toEqual(['production-lots']);
    expect(lots.components('l1')).toEqual(['lot-components', 'l1']);
    expect(lots.movements).toEqual(['lot-movements']);
    expect(lots.movementsOf('l1')).toEqual(['lot-movements', 'l1']);
    expect(lots.inspections('l1')).toEqual(['lot-inspections', 'l1']);
    expect(lots.genealogy).toEqual(['lot-genealogy']);
    expect(lots.genealogyOf('l1')).toEqual(['lot-genealogy', 'l1']);
  });

  it('fichas técnicas', () => {
    const t = queryKeys.technicalSheets;
    expect([t.all, t.details, t.steps, t.materials, t.tips, t.audit, t.favorites]).toEqual([
      ['technical-sheets'],
      ['technical-sheet'],
      ['technical-sheet-steps'],
      ['technical-sheet-materials'],
      ['technical-sheet-tips'],
      ['technical-sheet-audit'],
      ['technical-sheet-favorites'],
    ]);
    expect([t.detail('s'), t.stepsOf('s'), t.materialsOf('s'), t.tipsOf('s'), t.auditOf('s'), t.versionsOf('s')]).toEqual([
      ['technical-sheet', 's'],
      ['technical-sheet-steps', 's'],
      ['technical-sheet-materials', 's'],
      ['technical-sheet-tips', 's'],
      ['technical-sheet-audit', 's'],
      ['technical-sheet-versions', 's'],
    ]);
    expect(t.checklistOf('s')).toEqual(['technical-sheet-checklist', 's']);
    expect(t.checklistOfUser('s', 'u')).toEqual(['technical-sheet-checklist', 's', 'u']);
    expect(t.jobSheets).toEqual(['job-technical-sheet']);
    expect(t.jobSheet('j')).toEqual(['job-technical-sheet', 'j']);
    expect(t.catalog('materials')).toEqual(['materials']);
    expect(t.catalog('product-categories')).toEqual(['product-categories']);
    expect(t.productionInks).toEqual(['production-inks']);
    expect(t.machineProfiles).toEqual(['machine-setting-profiles']);
  });

  it('passagem de turno', () => {
    const s = queryKeys.shiftHandover;
    const filtros = { status: 'pending' };
    expect(s.list(filtros)).toEqual(['shift-handovers', filtros]);
    expect(s.detail('h')).toEqual(['shift-handover', 'h']);
    expect(s.checklistOf('h')).toEqual(['shift-checklist', 'h']);
    expect(s.pendingTasksOf(undefined, true)).toEqual(['shift-pending-tasks', undefined, true]);
    expect(s.occurrencesOf('h', filtros)).toEqual(['shift-occurrences', 'h', filtros]);
    expect(s.checklistTemplates).toEqual(['checklist-templates']);
  });

  it('energia', () => {
    const e = queryKeys.energy;
    expect(e.consumption).toEqual(['energy-consumption']);
    expect(e.consumptionBetween('a', 'b')).toEqual(['energy-consumption', 'a', 'b']);
    expect(e.previousBetween('a', 'b')).toEqual(['energy-consumption-prev', 'a', 'b']);
    expect(e.alerts).toEqual(['energy-alerts']);
    expect(e.resolvedAlerts).toEqual(['energy-alerts-resolved']);
    expect(e.targets).toEqual(['energy-targets']);
  });
});
