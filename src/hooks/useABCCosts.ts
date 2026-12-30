// Main ABC Costing hook - combines data, mutations, and calculations
// Refactored into smaller modules for maintainability

import { useABCData, useABCMutations, useABCCalculations } from './abc';
import { useABCCatalogMutations } from './abc/useABCCatalogMutations';

// Re-export types for backward compatibility
export * from './abc';
export type { ABCActivityInput, ABCCostPoolInput } from './abc/useABCCatalogMutations';

export function useABCCosts() {
  // Data fetching
  const {
    activities,
    costPools,
    activityRates,
    jobCosts,
    jobs,
    techniques,
    isLoading,
    error,
    refetchAll,
  } = useABCData();

  // Mutations for cost calculations and updates
  const {
    calculateJobCost,
    calculateAllJobsCosts,
    updateActivityRate,
    updateCostPoolBudget,
  } = useABCMutations({ activities, activityRates, jobs, techniques });

  // Etapa: cadastro de atividade e de pool (antes so existia via SQL)
  const {
    podeGerenciarCatalogo,
    isSavingCatalog,
    createActivity,
    updateActivity,
    deactivateActivity,
    createCostPool,
    updateCostPool,
    deactivateCostPool,
  } = useABCCatalogMutations();

  // Cost calculation helpers
  const {
    getJobCostSummary,
    getTechniqueCostSummary,
    totalBudget,
    totalAllocatedCost,
    averageUnitCost,
  } = useABCCalculations({ costPools, jobCosts, jobs, techniques });

  return {
    // Data
    activities,
    costPools,
    activityRates,
    jobCosts,
    jobs,
    techniques,

    // Loading states
    isLoading,
    // Etapa 166: erro de leitura visivel na tela, em vez de custo zerado silencioso
    error,
    refetchAll,

    // Calculations
    getJobCostSummary,
    getTechniqueCostSummary,
    totalBudget,
    totalAllocatedCost,
    averageUnitCost,

    // Mutations
    calculateJobCost,
    calculateAllJobsCosts,
    updateActivityRate,
    updateCostPoolBudget,

    // Catálogo (atividades e pools)
    podeGerenciarCatalogo,
    isSavingCatalog,
    createActivity,
    updateActivity,
    deactivateActivity,
    createCostPool,
    updateCostPool,
    deactivateCostPool,
  };
}
