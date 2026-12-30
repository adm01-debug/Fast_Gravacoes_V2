// Main TPM hook - combines data, mutations, and stats
// Refactored into smaller modules for maintainability

import { useTPMData } from './useTPMData';
import { useTPMMutations } from './useTPMMutations';
import { useTPMStats } from './useTPMStats';

// Re-export types for backward compatibility
export * from './types';

export function useTPM() {
  // Data fetching with realtime subscriptions
  const {
    maintenanceTypes,
    schedules,
    checklists,
    records,
    alerts,
    machines,
    isLoading,
    error,
    refetchAll,
    fetchRecordDetails,
  } = useTPMData();

  // Mutations for CRUD operations
  const {
    createSchedule,
    updateSchedule,
    deactivateSchedule,
    cancelSchedule,
    reactivateSchedule,
    startMaintenance,
    completeMaintenance,
    cancelExecution,
    reopenExecution,
    approveMaintenance,
    approveBatch,
    requestCorrection,
    checkAndGenerateAlerts,
    resolveAlert,
  } = useTPMMutations({ schedules, alerts });

  // Statistics and helpers
  const { stats, getSchedulesByStatus } = useTPMStats({ schedules, records, alerts });

  return {
    // Data
    maintenanceTypes,
    schedules,
    checklists,
    records,
    alerts,
    machines,
    stats,

    // Loading
    isLoading,
    error,
    refetchAll,
    fetchRecordDetails,

    // Helpers
    getSchedulesByStatus,

    // Mutations
    createSchedule,
    updateSchedule,
    deactivateSchedule,
    cancelSchedule,
    reactivateSchedule,
    startMaintenance,
    completeMaintenance,
    approveMaintenance,
    approveBatch,
    requestCorrection,
    checkAndGenerateAlerts,
    resolveAlert,
    cancelExecution,
    reopenExecution,
  };
}
