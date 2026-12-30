// TPM Module Exports
export * from './types';
export { useTPMData } from './useTPMData';
export { useTPMMutations } from './useTPMMutations';
export { useMaintenanceTypesMutations, slugTipoManutencao } from './useMaintenanceTypesMutations';
export type { MaintenanceTypeFormData } from './useMaintenanceTypesMutations';
export { useTPMStats } from './useTPMStats';
export {
  useSensorReadings,
  useSensorReadingMutations,
  ultimaLeitura,
} from './useSensorReadings';
export type { LeituraTelemetria, NovaLeituraTelemetria, SensorSource } from './useSensorReadings';
