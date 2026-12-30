/**
 * A.18b.68 — fábrica das chaves do react-query, por domínio.
 *
 * Os arrays são os mesmos que já existiam: a invalidação é por prefixo, então
 * mudar um elemento deixa tela com dado velho. `queryKeys.test.ts` fixa o
 * formato. As chaves globais (jobs, máquinas, técnicas) seguem em
 * `QUERY_KEYS` de `@/lib/queryConfig`.
 */
export const queryKeys = {
  inventory: {
    items: ['inventory-items'] as const,
    movements: ['inventory-movements'] as const,
    movementsOf: (itemId: string | undefined) => ['inventory-movements', itemId] as const,
  },

  lots: {
    all: ['production-lots'] as const,
    components: (lotId: string | null | undefined) => ['lot-components', lotId] as const,
    movements: ['lot-movements'] as const,
    movementsOf: (lotId: string | null | undefined) => ['lot-movements', lotId] as const,
    inspections: (lotId: string | null | undefined) => ['lot-inspections', lotId] as const,
    genealogy: ['lot-genealogy'] as const,
    genealogyOf: (lotId: string | null | undefined) => ['lot-genealogy', lotId] as const,
  },

  technicalSheets: {
    all: ['technical-sheets'] as const,
    details: ['technical-sheet'] as const,
    detail: (sheetId: string | null | undefined) => ['technical-sheet', sheetId] as const,
    steps: ['technical-sheet-steps'] as const,
    stepsOf: (sheetId: string | null | undefined) => ['technical-sheet-steps', sheetId] as const,
    materials: ['technical-sheet-materials'] as const,
    materialsOf: (sheetId: string | null | undefined) => ['technical-sheet-materials', sheetId] as const,
    tips: ['technical-sheet-tips'] as const,
    tipsOf: (sheetId: string | null | undefined) => ['technical-sheet-tips', sheetId] as const,
    audit: ['technical-sheet-audit'] as const,
    auditOf: (sheetId: string | null | undefined) => ['technical-sheet-audit', sheetId] as const,
    versionsOf: (sheetId: string | null | undefined) => ['technical-sheet-versions', sheetId] as const,
    favorites: ['technical-sheet-favorites'] as const,
    checklistOf: (sheetId: string | null | undefined) => ['technical-sheet-checklist', sheetId] as const,
    checklistOfUser: (sheetId: string | null | undefined, userId: string | null | undefined) =>
      ['technical-sheet-checklist', sheetId, userId] as const,
    jobSheets: ['job-technical-sheet'] as const,
    jobSheet: (jobId: string | null | undefined) => ['job-technical-sheet', jobId] as const,
    /** Catálogos (`product-categories` ou `materials`). */
    catalog: <T extends 'product-categories' | 'materials'>(kind: T) => [kind] as const,
    productionInks: ['production-inks'] as const,
    machineProfiles: ['machine-setting-profiles'] as const,
  },

  shiftHandover: {
    list: <T>(filters: T) => ['shift-handovers', filters] as const,
    detail: (id: string | null | undefined) => ['shift-handover', id] as const,
    checklistOf: (handoverId: string | null | undefined) => ['shift-checklist', handoverId] as const,
    pendingTasksOf: (handoverId: string | null | undefined, includeAll: boolean | undefined) =>
      ['shift-pending-tasks', handoverId, includeAll] as const,
    occurrencesOf: <T>(handoverId: string | null | undefined, filters: T) =>
      ['shift-occurrences', handoverId, filters] as const,
    checklistTemplates: ['checklist-templates'] as const,
  },

  energy: {
    consumption: ['energy-consumption'] as const,
    consumptionBetween: (start: string, end: string) => ['energy-consumption', start, end] as const,
    previousBetween: (start: string, end: string) => ['energy-consumption-prev', start, end] as const,
    alerts: ['energy-alerts'] as const,
    resolvedAlerts: ['energy-alerts-resolved'] as const,
    targets: ['energy-targets'] as const,
  },
};
