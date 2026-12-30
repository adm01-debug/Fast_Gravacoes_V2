// A.18b.2: porta unica de entrada dos schemas de validacao do dominio.
// As telas de formulario importam por aqui para nao amarrar o caminho interno
// do schema; a regra continua morando no arquivo de origem de cada entidade.
export {
  jobSchema,
  jobFormSchema,
  jobFormFieldsSchema,
  jobEditFieldsSchema,
  jobQuantityFromInput,
  jobStatusSchema,
  jobPrioritySchema,
  type JobFormData,
} from '@/features/jobs/types/job.schema';
export { operatorSchema, operatorFormSchema, type OperatorFormData } from '@/features/production/types/operator.schema';
export { machineSchema, machineFormSchema, type MachineFormData } from '@/features/production/types/machine.schema';
export { maintenanceSchema, maintenanceFormSchema, type MaintenanceFormData } from '@/features/production/types/maintenance.schema';
export { settingsSchema, type SettingsData } from './settingsSchema';
export { lotSchema, lotFormSchema, type LotFormData } from '@/features/jobs/types/lot.schema';
export { auditLogEntrySchema, auditChainVerificationSchema } from '@/lib/schemas/auditLog';
