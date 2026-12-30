// TPM Module Exports
export * from './types';
export { useTPMData } from './useTPMData';
export { useTPMMutations } from './useTPMMutations';
export { useMaintenanceTypesMutations, slugTipoManutencao } from './useMaintenanceTypesMutations';
export type { MaintenanceTypeFormData } from './useMaintenanceTypesMutations';
export { useTPMStats } from './useTPMStats';
export { useTPMExecutionAuditLogs } from './useTPMExecutionAuditLogs';
export type { TPMExecutionAuditLog } from './useTPMExecutionAuditLogs';
export {
  useSensorReadings,
  useSensorReadingMutations,
  ultimaLeitura,
  ultimaLeituraPorMaquina,
  ROTULO_ORIGEM,
} from './useSensorReadings';
export type {
  LeituraTelemetria,
  NovaLeituraTelemetria,
  SensorReading,
  SensorSource,
} from './useSensorReadings';
