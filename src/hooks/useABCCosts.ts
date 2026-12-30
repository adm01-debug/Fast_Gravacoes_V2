// Main ABC Costing hook - combines data, mutations, and calculations
// Refactored into smaller modules for maintainability

import { useABCData, useABCMutations, useABCActivityMutations, useABCCalculations } from './abc';

// Re-export types for backward compatibility
export * from './abc';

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

  // Cadastro/edicao/desativacao das proprias atividades (tabela abc_activities):
  // sem isto o painel so mudava a taxa de uma atividade que ninguem podia criar.
  const {
    createActivity,
    updateActivity,
    deactivateActivity,
  } = useABCActivityMutations();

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
    createActivity,
    updateActivity,
    deactivateActivity,
  };
}
