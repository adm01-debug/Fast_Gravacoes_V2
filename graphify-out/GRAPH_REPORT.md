# Graph Report - Fast_Gravacoes_V2  (2026-11-28)

## Corpus Check
- Perfil all: 1459 arquivos estruturais; AST local, sem extração semântica/LLM.

## Summary
- 7743 nodes · 31940 edges · 338 communities (192 shown, 146 thin omitted)
- Extraction counts: 31748 EXTRACTED · 192 INFERRED
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- src\components\design-system\sections
- src\pages
- src\components\calendar
- src\hooks
- src\features\production\hooks
- src\components\ui
- src\components\operators
- src\features\jobs\hooks
- supabase\migrations
- src\features\jobs\hooks
- src\features\jobs\hooks
- scripts\supabase_snapshot
- scripts\regras_negocio
- src\contexts
- src\features\maintenance\components\execution
- scripts\ai-context
- supabase\migrations
- src\components\design-system\hooks
- src\features\admin\components\security
- scripts\graphify\tests
- scripts\regras_negocio
- supabase\migrations
- src\components\operators
- src\features\admin\components\security
- src\lib
- src\features\maintenance\components
- src\features\auth\hooks
- supabase\migrations
- src\components\alerts
- scripts
- src\hooks
- src\features\analytics\components\oee
- src\features\analytics\hooks
- src\features\admin\components\audit
- src\components\shift
- src\routes
- supabase\migrations
- src\components\jobs
- supabase\functions\_shared
- scripts\ci
- src\components\technical-assistant
- src\constants
- supabase\migrations
- scripts\maintenance
- src\features\analytics\components\bi
- supabase\migrations
- supabase\migrations
- src\pages
- src\components\traceability
- src\components\machines
- src\features\admin\components\monitoring
- scripts
- src\features\notifications\hooks
- src\pages
- src\test
- scripts\regras_negocio
- scripts
- src\components\knowledge
- supabase\functions\_shared
- tests\e2e
- supabase\migrations
- src\components\ui
- src\features\admin\hooks
- src\features\packaging\types
- src\components\operators
- src\components\loading
- supabase\functions\bitrix24-sync
- src\lib
- src\features\maintenance\hooks
- supabase\migrations
- scripts\audit
- scripts\regras_negocio
- src\features\analytics\hooks
- src\hooks
- src\test
- scripts
- src\lib\offline
- supabase\functions\_shared
- src\features\analytics\hooks
- supabase\migrations
- supabase\functions\_shared
- scripts\supabase_snapshot
- src\lib
- scripts\rotina
- scripts\ci
- scripts\inventario
- src\lib\transitions
- scripts\ai-context
- supabase\migrations
- supabase\functions\_shared
- src\components\navigation
- scripts\autofix
- src\features\maintenance\components
- src\features\admin\components\monitoring
- scripts\graphify
- supabase\migrations
- src\components\accessibility
- scripts
- scripts\inventario
- src\hooks\abc
- src\lib
- src\features\analytics\hooks
- src\components\settings
- src\features\packaging\hooks
- src\lib
- src\components\layout\sidebar
- src\components\operators
- src\features\admin\hooks
- src\features\packaging\hooks
- src\components\ui
- src\components\loading
- scripts\autofix
- scripts\ai-context
- scripts\supabase_snapshot
- src\features\admin\hooks
- src\features\admin\hooks
- supabase\functions\_shared
- scripts\ai-context
- scripts\ai-context
- src\components\ui
- src\components\layout
- src\components\ui
- src\features\maintenance\components
- src\lib
- src\test
- scripts\ai-context
- src\components\ui
- src\lib
- supabase\functions\_shared
- supabase\migrations
- scripts\regras_negocio
- scripts\ci
- scripts\supabase_snapshot
- src\features\notifications\components
- src\features\analytics\hooks
- scripts\regras_negocio
- scripts\supabase_snapshot
- src\lib
- supabase\migrations
- src\components\ui
- src\lib
- src\contexts
- src\features\packaging\services
- src\lib
- src\lib
- src\lib
- supabase\migrations
- scripts\supabase_snapshot
- src\features\analytics\components\oee
- scripts\inventario
- scripts
- scripts\supabase_snapshot
- src\components\auth
- src\components\feedback
- src\features\admin\hooks
- src\hooks
- src\components\ui
- scripts\ci
- scripts\inventario
- scripts\supabase_snapshot
- scripts\supabase_snapshot
- scripts\supabase_snapshot
- scripts\supabase_snapshot
- src\components\design-system\sections\overview
- src\features\jobs\hooks
- src\features\notifications\hooks
- supabase\functions\_shared
- scripts
- scripts\supabase_snapshot
- src\components\ui
- src\features\packaging\components
- src\features\packaging\components
- supabase\functions\external-db-bridge
- src\test
- scripts\ai-context
- scripts\graphify\tests
- scripts\supabase_snapshot
- src\components\dashboard
- src\components\mobile
- supabase\migrations
- src\components\accessibility
- src\components\dashboard
- src\features\admin\hooks
- src\lib
- supabase\migrations
- src\components\navigation
- supabase\migrations
- scripts\ai-context
- scripts\ai-context
- src\components\activity
- src\contexts
- src\features\admin\types
- src\features\analytics\components\oee
- supabase\functions\external-db-bridge
- supabase\functions\_shared
- supabase\migrations
- supabase\migrations
- supabase\migrations
- scripts\supabase_snapshot
- scripts\supabase_snapshot
- src\components\auth
- src\features\analytics\components\oee
- src\hooks
- supabase\migrations
- supabase\migrations
- supabase\migrations
- scripts\supabase_snapshot
- src\components\ml
- supabase\migrations
- supabase\migrations
- supabase\migrations
- supabase\migrations
- src\pages
- supabase\migrations
- supabase\migrations

## God Nodes (most connected - your core abstractions)
1. `Card` - 711 edges
2. `CardContent` - 683 edges
3. `Button` - 638 edges
4. `cn()` - 601 edges
5. `Badge` - 595 edges
6. `CardHeader` - 581 edges
7. `CardTitle` - 563 edges
8. `CardDescription` - 265 edges
9. `Input` - 217 edges
10. `Label` - 193 edges

## Surprising Connections (you probably didn't know these)
- `nodeAt()` --indirect_call--> `walk()`  [INFERRED]
  scripts/autofix/unused.mjs → scripts/bundle-report.mjs
- `LiveRegion()` --calls--> `cn()`  [EXTRACTED]
  src/components/accessibility/index.tsx → src/lib/utils.ts
- `renderAndChooseTime()` --calls--> `AlertScheduleModal()`  [EXTRACTED]
  src/components/dashboard/AlertScheduleModal.test.tsx → src/components/dashboard/AlertScheduleModal.tsx
- `renderModal()` --calls--> `JobDetailsModal()`  [EXTRACTED]
  src/components/jobs/JobDetailsModal.cancel.test.tsx → src/components/jobs/JobDetailsModal.tsx
- `JobQuickActionsProps` --references--> `DbJob`  [EXTRACTED]
  src/components/jobs/JobQuickActions.tsx → src/features/jobs/index.ts

## Import Cycles
- 2-file cycle: `src/features/production/hooks/useMachines.ts -> src/features/production/index.ts -> src/features/production/hooks/useMachines.ts`
- 4-file cycle: `src/features/jobs/hooks/useSchedulingConflicts.ts -> src/features/production/index.ts -> src/features/production/hooks/useOperatorProductivity.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSchedulingConflicts.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencing.ts -> src/features/production/index.ts -> src/features/production/hooks/useOperatorProductivity.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencing.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencingWithActions.ts -> src/features/production/index.ts -> src/features/production/hooks/useOperatorProductivity.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencingWithActions.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencingWithActions.ts -> src/features/production/index.ts -> src/features/production/hooks/useMachineUtilization.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencingWithActions.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencingWithActions.ts -> src/features/production/index.ts -> src/features/production/hooks/useOEE.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencingWithActions.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencingWithActions.ts -> src/features/production/index.ts -> src/features/production/hooks/useOperatorDashboardData.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencingWithActions.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencingWithActions.ts -> src/features/production/index.ts -> src/features/production/services/oeeCalculations.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencingWithActions.ts`
- 4-file cycle: `src/features/jobs/hooks/useSchedulingConflicts.ts -> src/features/production/index.ts -> src/features/production/hooks/useMachineUtilization.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSchedulingConflicts.ts`
- 4-file cycle: `src/features/jobs/hooks/useSchedulingConflicts.ts -> src/features/production/index.ts -> src/features/production/hooks/useOEE.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSchedulingConflicts.ts`
- 4-file cycle: `src/features/jobs/hooks/useSchedulingConflicts.ts -> src/features/production/index.ts -> src/features/production/hooks/useOperatorDashboardData.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSchedulingConflicts.ts`
- 4-file cycle: `src/features/jobs/hooks/useSchedulingConflicts.ts -> src/features/production/index.ts -> src/features/production/services/oeeCalculations.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSchedulingConflicts.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencing.ts -> src/features/production/index.ts -> src/features/production/hooks/useMachineUtilization.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencing.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencing.ts -> src/features/production/index.ts -> src/features/production/hooks/useOEE.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencing.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencing.ts -> src/features/production/index.ts -> src/features/production/hooks/useOperatorDashboardData.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencing.ts`
- 4-file cycle: `src/features/jobs/hooks/useSmartSequencing.ts -> src/features/production/index.ts -> src/features/production/services/oeeCalculations.ts -> src/features/jobs/index.ts -> src/features/jobs/hooks/useSmartSequencing.ts`
- 4-file cycle: `src/features/admin/hooks/useOrphanedDataDetection.ts -> src/features/production/index.ts -> src/features/production/hooks/useOEE.ts -> src/features/admin/index.ts -> src/features/admin/hooks/useOrphanedDataDetection.ts`
- 4-file cycle: `src/features/admin/hooks/useOrphanedDataDetection.ts -> src/features/production/index.ts -> src/features/production/hooks/useOEEAlerts.ts -> src/features/admin/index.ts -> src/features/admin/hooks/useOrphanedDataDetection.ts`
- 4-file cycle: `src/features/notifications/components/NotificationIntegrator.tsx -> src/features/production/index.ts -> src/features/production/hooks/useOEEAlerts.ts -> src/features/notifications/index.ts -> src/features/notifications/components/NotificationIntegrator.tsx`
- 4-file cycle: `src/features/notifications/hooks/useGoalAlerts.ts -> src/features/production/index.ts -> src/features/production/hooks/useOEEAlerts.ts -> src/features/notifications/index.ts -> src/features/notifications/hooks/useGoalAlerts.ts`

## Communities (338 total, 146 thin omitted)

### Community 0 - "src\components\design-system\sections"
Cohesion: 0.04
Nodes (153): ABCActivityRatesCard(), AIFinancialAdvisor(), AlertSummaryStats(), AlertSummaryStatsProps, TechnicalAssistant(), AUTONOMOUS_EVENTS, AutonomousEventLog(), ConflictResolutionPanel() (+145 more)

### Community 1 - "src\pages"
Cohesion: 0.04
Nodes (111): Message, TechnicalAssistantProps, techniqueSuggestions, CalendarSkeleton(), ChatMessage, QuickChatProps, FeedEvent, statusIcons (+103 more)

### Community 2 - "src\components\calendar"
Cohesion: 0.03
Nodes (116): AlertCardProps, AlertJobCardProps, JobsViewAllProps, AgendaView, AgendaViewProps, JobCard, JobCardProps, statusConfig (+108 more)

### Community 3 - "src\hooks"
Cohesion: 0.03
Nodes (123): DEFAULT_SKIP_LINKS, LiveRegion(), LiveRegionProps, MainContent(), MainContentProps, SkipLink, SkipLinks(), SkipLinksProps (+115 more)

### Community 4 - "src\features\production\hooks"
Cohesion: 0.02
Nodes (93): InventoryItemRow, KnowledgeBaseStats(), Props, State, CRON_FAILURE_ALERT_THRESHOLD, CronHealthRow, cronHealthRowSchema, CronHealthHistoryRow (+85 more)

### Community 5 - "src\components\ui"
Cohesion: 0.03
Nodes (107): AccessibleIconButton, AccessibleIconButtonProps, VisuallyHidden(), VisuallyHiddenProps, BreadcrumbExamples(), NavigationMenuExamples(), NavigationSection(), CelebrationConfig (+99 more)

### Community 6 - "src\components\operators"
Cohesion: 0.06
Nodes (95): CalendarOnboarding(), CalendarOnboardingProps, STEPS, DialogExamples(), DocumentViewer(), InventoryStatsProps, QRLabelModal(), QRLabelModalProps (+87 more)

### Community 7 - "src\features\jobs\hooks"
Cohesion: 0.02
Nodes (73): renderAndChooseTime(), selectedJob, { updatePayload, toastError, dbError }, baseJob, { passthrough, dialogPassthrough, confirmMock, archiveMutateAsync, authMock }, renderModal(), toastError, toastSuccess (+65 more)

### Community 8 - "supabase\migrations"
Cohesion: 0.03
Nodes (111): public.machines, idx_efficiency_alerts_detected, idx_efficiency_alerts_resolved, idx_efficiency_alerts_type, public.efficiency_alert_history, public.operator_machines, public.maintenance_alerts, public.maintenance_checklist_items (+103 more)

### Community 9 - "src\features\jobs\hooks"
Cohesion: 0.04
Nodes (99): BufferRowProps, useDashboardPresets(), useToggleCountryRule(), DataIntegrityIssue, useOrphanedDataDetection(), BlockedIP, RateLimitLog, RateLimitSetting (+91 more)

### Community 10 - "src\features\jobs\hooks"
Cohesion: 0.03
Nodes (82): RFC-4122, SequencingCardProps, JobQuickActions(), JobQuickActionsProps, DragOverlayCard(), SwimlanesMode, PendingJobsViewProps, PendingQueueAISelection (+74 more)

### Community 11 - "scripts\supabase_snapshot"
Cohesion: 0.05
Nodes (87): api(), api_banner(), api_error_hint(), api_section(), api_shape(), approx(), banner(), build_function_callers() (+79 more)

### Community 12 - "scripts\regras_negocio"
Cohesion: 0.05
Nodes (82): alter_policy(), analyze_code_file(), balanced(), build_access(), build_audit(), build_dataflow(), chain(), collect_existing_docs() (+74 more)

### Community 13 - "src\contexts"
Cohesion: 0.03
Nodes (74): OperatorMachinesIndicator, StatusBadge, BreadcrumbContext, BreadcrumbContextType, BreadcrumbItem, BreadcrumbProvider(), useBreadcrumbContext(), useBreadcrumbLabel() (+66 more)

### Community 14 - "src\features\maintenance\components\execution"
Cohesion: 0.05
Nodes (69): costDriverLabels, AuthLoginForm(), AuthLoginFormProps, AuthSignupForm(), AuthSignupFormProps, MFALoginVerification(), MFALoginVerificationProps, PasswordStrengthIndicator() (+61 more)

### Community 15 - "scripts\ai-context"
Cohesion: 0.02
Nodes (83): AGG_KEYS, aliasesByBase, ALL, allDocs, ambiguos, apiHttp, appFiles, appPy (+75 more)

### Community 16 - "supabase\migrations"
Cohesion: 0.04
Nodes (49): idx_qr_scan_history_job_id, idx_qr_scan_history_operator_id, idx_qr_scan_history_scanned_at, public.qr_scan_history, public.machine_health_metrics, public.check_job_overlap(), public.business_config, tr_update_business_config_timestamp (+41 more)

### Community 17 - "src\components\design-system\hooks"
Cohesion: 0.05
Nodes (62): ABCCostPoolsCard(), poolTypeColors, poolTypeLabels, BufferRow, BufferStatusWidget, BufferStatusWidgetComponent(), GamificationBanner(), LoadBalancingWidget (+54 more)

### Community 18 - "src\features\admin\components\security"
Cohesion: 0.10
Nodes (69): ABCJobCostsTable(), JobRow, RecentJobsTable, RecentJobsTableComponent(), ColorsSection(), BasicTable(), sampleData, StripedTable() (+61 more)

### Community 19 - "scripts\graphify\tests"
Cohesion: 0.06
Nodes (22): check_snapshot(), digest(), inventory(), load_config(), output_dir(), validate_graph(), build(), build_lock() (+14 more)

### Community 20 - "scripts\regras_negocio"
Cohesion: 0.07
Nodes (12): CodeExtractionTests, InputValidationTests, MigrationReplayTests, PolicyParsingTests, RealDatabaseSnapshotTests, RepoFixture, RulesDocumentTests, snapshot_fixture() (+4 more)

### Community 21 - "supabase\migrations"
Cohesion: 0.04
Nodes (60): public.jobs, public.update_updated_at_column(), update_jobs_updated_at, public.chat_messages, public.pre_production_checklists, trigger_check_job_overlap, idx_jobs_status_technique_priority, on_job_finished_promote (+52 more)

### Community 22 - "src\components\operators"
Cohesion: 0.07
Nodes (42): AssistantButton(), BufferPromotionStatus(), RealtimeIndicator(), HoverCardsSection(), TooltipsSection(), JobRow, MachineLive, MachineRow (+34 more)

### Community 23 - "src\features\admin\components\security"
Cohesion: 0.12
Nodes (55): BackToOverviewButton(), AlertDialogExamples(), EditorMaterialsSection(), EditorStepsSection(), EditorTipsSection(), TechnicalSheetEditor(), QuickFavoritesBar, OperatorConfirmDialogs() (+47 more)

### Community 24 - "src\lib"
Cohesion: 0.05
Nodes (57): ReportConfigPanelProps, ReportSourcePanel(), ReportSourcePanelProps, SavedTemplate, DateRangePicker(), asExtra(), asNumber(), asString() (+49 more)

### Community 25 - "src\features\maintenance\components"
Cohesion: 0.06
Nodes (52): DocumentsList(), DocumentsListProps, DocumentUploadModal(), DocumentUploadModalProps, DocumentViewerProps, CreateShipmentModal(), CreateShipmentModalProps, EditShipmentModal() (+44 more)

### Community 26 - "src\features\auth\hooks"
Cohesion: 0.05
Nodes (52): AccessDeniedRedirect(), MfaEnrollmentRedirect(), ProtectedRoute(), ProtectedRouteProps, ROLE_LABEL, AuthProvider(), clearFormDrafts(), isAppRole() (+44 more)

### Community 27 - "supabase\migrations"
Cohesion: 0.04
Nodes (59): public.tpm_notification_logs, public.tpm_notification_templates, public.tpm_severity_configs, public.tpm_notification_templates_published, idx_tpm_queue_pending, public.tpm_notification_queue, public.handle_tpm_updated_at(), public.tpm_execution_checklist (+51 more)

### Community 28 - "src\components\alerts"
Cohesion: 0.06
Nodes (58): AlertCard(), priorityColors, priorityLabels, AlertJobCard(), priorityColors, priorityLabels, BottleneckCard(), BottleneckCardProps (+50 more)

### Community 29 - "scripts"
Cohesion: 0.04
Nodes (45): AQUI, RUN, GATE, agents(), com(), DOC, HERE, repo() (+37 more)

### Community 30 - "src\hooks"
Cohesion: 0.04
Nodes (36): Joyride, markOnboardingCompleted(), restartOnboarding(), SystemOnboarding(), loadMermaid(), MermaidDiagram(), MermaidDiagramProps, ParameterTableProps (+28 more)

### Community 31 - "src\features\analytics\components\oee"
Cohesion: 0.14
Nodes (51): ABCCostBreakdownChart, COLORS, ABCTechniqueChart(), COLORS, Bitrix24SyncHistory(), COLORS, JobCostsTab(), JobCostsTabProps (+43 more)

### Community 32 - "src\features\analytics\hooks"
Cohesion: 0.04
Nodes (36): App(), rolaPor(), ScrollableRegionFocusGuard(), sincronizar(), Opcoes, transborda(), GlobalErrorBoundary, NetworkStatusToaster() (+28 more)

### Community 33 - "src\features\admin\components\audit"
Cohesion: 0.06
Nodes (53): JobHistoryTab(), MachineDetailsModal(), MachineDetailsModalProps, MachineHistoryTab(), MachineRealOEESection(), MachineSummary, MachineHistoryTab(), ActionCfg (+45 more)

### Community 34 - "src\components\shift"
Cohesion: 0.08
Nodes (51): TemplateCardProps, CreateHandoverModal(), DEFAULT_CHECKLIST, FormData, formSchema, Props, HandoverDetailsModal(), OCCURRENCE_ICONS (+43 more)

### Community 35 - "src\routes"
Cohesion: 0.06
Nodes (62): popDirectionFor(), DocumentsPage(), ABCCostingDashboard, AdminTelemetriaPage, AlertsDashboard, AnimatedRoutes(), AuditTrailPage, AuthPage (+54 more)

### Community 36 - "supabase\migrations"
Cohesion: 0.04
Nodes (42): idx_notifications_scheduled, idx_notifications_unread, idx_notifications_user, notifications, notification_preferences, public.techniques, public.user_favorites, update_user_favorites_updated_at (+34 more)

### Community 37 - "src\components\jobs"
Cohesion: 0.06
Nodes (43): FormsCompleteExample(), FormsTextInputs(), FormsSection(), JobDetailsModal(), jobEditSchema, JobEditValues, priorityColors, priorityLabels (+35 more)

### Community 38 - "supabase\functions\_shared"
Cohesion: 0.10
Nodes (32): PurgeResult, ALLOWED_TABLES, CheckResult, CRITICAL_SECRETS, HealthResponse, DeviceInfo, AllowedType, CONTROL_CHARS_RE (+24 more)

### Community 39 - "scripts\ci"
Cohesion: 0.08
Nodes (49): agregar(), CABECALHOS(), CANCELADOS, coletarJobs(), coletarRuns(), corpoDoKpi(), duracaoMinutos(), FALHAS (+41 more)

### Community 40 - "src\components\technical-assistant"
Cohesion: 0.06
Nodes (38): CalendarHeader(), FavoriteButtonProps, FavoriteItem, FavoritesDropdownProps, useFavorites(), CompactSearch(), GlobalSearch(), GlobalSearchProps (+30 more)

### Community 41 - "src\constants"
Cohesion: 0.05
Nodes (36): CalendarTimeline(), CalendarTimelineProps, DroppableRow(), DroppableRowProps, machine, renderTimeline(), technique, CalendarToolbarProps (+28 more)

### Community 42 - "supabase\migrations"
Cohesion: 0.06
Nodes (38): idx_packaging_defects_created_at, idx_packaging_defects_task, idx_packaging_tasks_assigned_to, idx_packaging_tasks_created_at, idx_packaging_tasks_status, public.on_job_finished_create_packaging_task(), public.packaging_defects, public.packaging_settings (+30 more)

### Community 43 - "scripts\maintenance"
Cohesion: 0.12
Nodes (47): acquire(), activeChildren, checked(), commitWithHooks(), dependencyFingerprint(), digest(), directoryHash(), visit() (+39 more)

### Community 44 - "src\features\analytics\components\bi"
Cohesion: 0.07
Nodes (42): CHART_COLORS, GRADIENTS, PIE_COLORS, STUDIO_LIST, STUDIO_MAP, AIInsightsProps, ComparisonViewProps, BIEmptyState() (+34 more)

### Community 45 - "supabase\migrations"
Cohesion: 0.05
Nodes (45): public.materials, public.product_categories, public.technical_sheet_materials, public.technical_sheet_steps, public.technical_sheet_tips, public.technical_sheets, update_materials_updated_at, update_product_categories_updated_at (+37 more)

### Community 46 - "supabase\migrations"
Cohesion: 0.07
Nodes (40): public.push_notifications, public.login_audit, idx_blocked_ips_active, idx_blocked_ips_ip, idx_rate_limit_logs_created, idx_rate_limit_logs_ip, idx_security_events_created, idx_security_events_type (+32 more)

### Community 47 - "src\pages"
Cohesion: 0.07
Nodes (45): DashboardEditControlsProps, DraggableWidget, DraggableWidgetProps, SortableWidgetSection, SortableWidgetSectionProps, StatsCard, StatsCardComponent(), StatsCardProps (+37 more)

### Community 48 - "src\components\traceability"
Cohesion: 0.09
Nodes (40): ProductionPhotos(), LotComponentsTab(), LotComponentsTabProps, LotDetailsModal(), LotDetailsModalProps, STATUS_OPTIONS, GenealogyChildItem, LotGenealogyViewProps (+32 more)

### Community 49 - "src\components\machines"
Cohesion: 0.09
Nodes (35): TargetArrowIcon, TargetArrowIconProps, FactoryHeatmap(), MachineBulkActions(), MachineBulkActionsProps, MachineCard(), MachineProfileDialog(), MachinesByTechniqueList() (+27 more)

### Community 50 - "src\features\admin\components\monitoring"
Cohesion: 0.10
Nodes (36): Props, State, FeedbackSection(), Bitrix24SyncPanel(), Alert, AlertDescription, AlertTitle, alertVariants (+28 more)

### Community 51 - "scripts"
Cohesion: 0.13
Nodes (38): acquire(), acquireGlobal(), active, adoptInitial(), assertResources(), atomic(), canonical(), checked() (+30 more)

### Community 52 - "src\features\notifications\hooks"
Cohesion: 0.08
Nodes (35): PredictionFactor, EfficiencyAlertPayload, getPreferences(), getStatusLabel(), JobPayload, NotificationIntegrator(), NotificationPreferences, PushNotificationPrompt() (+27 more)

### Community 53 - "src\pages"
Cohesion: 0.07
Nodes (38): KPI_DEFINITIONS, DashboardPreset, OEEBenchmarkTooltip(), INDUSTRY_BENCHMARKS, StudioConfig, STUDIOS, OEEDashboardFilters, OEEDateRange (+30 more)

### Community 54 - "src\test"
Cohesion: 0.08
Nodes (30): makeJobResponse(), makeListResponse(), BAD_UUIDS, MALICIOUS_STRINGS, randomPayload(), randomString(), EVENTS, HandlerResult (+22 more)

### Community 55 - "scripts\regras_negocio"
Cohesion: 0.07
Nodes (5): CurrentSqlSourcesTests, ParseDateTests, FakeCursor, FakeRowsConnection, SnapshotConfigurationTests

### Community 56 - "scripts"
Cohesion: 0.15
Nodes (40): adapter(), appendExclude(), APPROVED, approved(), atomic(), command(), digest(), doctor() (+32 more)

### Community 57 - "src\components\knowledge"
Cohesion: 0.10
Nodes (34): EditorBasicInfoProps, EditorMaterialsSectionProps, EditorStepsSectionProps, EditorTipsSectionProps, KnowledgeBaseStatsProps, KnowledgeSheetListProps, KnowledgeStatusBadgeProps, TechnicalSheetEditorProps (+26 more)

### Community 58 - "supabase\functions\_shared"
Cohesion: 0.07
Nodes (28): ipMatchesCidr(), ipv4ToInt(), LockoutRecord, ContractTestResultSchema, testContract(), badRequest(), ParseContext, parseOrError() (+20 more)

### Community 59 - "tests\e2e"
Cohesion: 0.11
Nodes (6): RFC-6238, ROUTES, expectContentOrDenied(), login(), base32Decode(), generateTotpCode()

### Community 60 - "supabase\migrations"
Cohesion: 0.07
Nodes (26): on_auth_user_created, public.get_user_role(), public.handle_new_user(), public.has_role(), public.profiles, public.user_roles, update_profiles_updated_at, idx_user_roles_is_active (+18 more)

### Community 61 - "src\components\ui"
Cohesion: 0.12
Nodes (25): CalendarToolbar(), DashboardEditControls, DashboardExport(), LanguageSwitcher, ThemeToggle(), ThemeTransitionOverlay(), actionSounds, playNotificationSound() (+17 more)

### Community 62 - "src\features\admin\hooks"
Cohesion: 0.09
Nodes (24): FormsSelectionControls(), AutoThemeToggle(), AutoThemeToggleProps, SettingsGeneralTabProps, RadioGroup, RadioGroupItem, Slider, GeoBlockingSettings() (+16 more)

### Community 63 - "src\features\packaging\types"
Cohesion: 0.07
Nodes (32): DefectTriagePayload, PackagingChecklistPanel(), Props, Props, DelayParetoBucket, LABEL_MAP, db, QualityKPIs (+24 more)

### Community 64 - "src\components\operators"
Cohesion: 0.14
Nodes (28): EfficiencyAlertTrendChart(), EnergyWidget(), chartConfig, OEELoadTrendWidget(), calculateLinearRegression(), EvolutionChart, EvolutionChartProps, OperatorPerformanceTab() (+20 more)

### Community 65 - "src\components\loading"
Cohesion: 0.14
Nodes (34): ContentTransitionProps, FadeTransition(), FadeTransitionProps, LoadingOverlay(), LoadingOverlayProps, ScaleFade(), ScaleFadeProps, SlideTransition() (+26 more)

### Community 66 - "supabase\functions\bitrix24-sync"
Cohesion: 0.09
Nodes (28): AuthResult, BITRIX24_ACCESS_TOKEN_ENV, BITRIX24_CLIENT_ID, BITRIX24_CLIENT_SECRET, BITRIX24_DOMAIN, BITRIX24_REFRESH_TOKEN_ENV, BITRIX24_WEBHOOK_SECRET, BITRIX24_WEBHOOK_URL (+20 more)

### Community 67 - "src\lib"
Cohesion: 0.07
Nodes (29): ConnectionStatus, SubscribeOptions, WebSocketContext, WebSocketContextType, WebSocketProvider(), EMPTY_NOTIFICATIONS, notifiedPushIds, Notification (+21 more)

### Community 68 - "src\features\maintenance\hooks"
Cohesion: 0.15
Nodes (27): CreateScheduleModalProps, MaintenanceExecutionModalProps, TPMAlertsPanelProps, TPMCalendarProps, TPMScheduleListProps, AdjustmentParameters, ChecklistSnapshot, MaintenanceAlert (+19 more)

### Community 69 - "supabase\migrations"
Cohesion: 0.08
Nodes (22): public.shipments, public.shipping_providers, public.update_updated_at_column(), update_shipments_updated_at, update_shipping_providers_updated_at, audit_shipments_trigger, audit_shipping_providers_trigger, public.audit_logistics_changes() (+14 more)

### Community 70 - "scripts\audit"
Cohesion: 0.07
Nodes (24): add(), args, astHits, BTN, cache, checks, defCheck(), excerpt() (+16 more)

### Community 71 - "scripts\regras_negocio"
Cohesion: 0.23
Nodes (4): BranchModeTests, DetachedHeadTests, PublishFixture, PushModeTests

### Community 72 - "src\features\analytics\hooks"
Cohesion: 0.10
Nodes (28): LoadBalancingCardProps, TechniqueLoadCardProps, KanbanMetricsBar(), KanbanMetricsBarProps, MetricChip(), AISuggestionDetailsProps, LoadBalancingPanelProps, isValidJob() (+20 more)

### Community 73 - "src\hooks"
Cohesion: 0.09
Nodes (29): ToastActionElement, ToastProps, ClearTokensResult, OAuthStatus, SyncResult, useBitrix24Sync(), useTechnicalSheetMutations(), Action (+21 more)

### Community 74 - "src\test"
Cohesion: 0.08
Nodes (23): convertToCSV(), csvField(), exportInventoryMovementsToCSV(), InventoryMovementExportRow, RFC-4180, sanitizeCsvCell(), exportOEETabledData(), JsPDFWithAutoTable (+15 more)

### Community 75 - "scripts"
Cohesion: 0.10
Nodes (28): arrow(), [baseFile, headFile, outFile = 'dist/bundle-diff.md'], buildDiffMarkdown(), fmt(), indexByChunk(), isDirect, listChunks(), loadReport() (+20 more)

### Community 76 - "src\lib\offline"
Cohesion: 0.15
Nodes (28): MockTable, useOfflineSync(), runSyncPass(), CachedData, CachedJob, CachedMachine, CachedTechnique, clearOfflineQueueStorage() (+20 more)

### Community 77 - "supabase\functions\_shared"
Cohesion: 0.10
Nodes (23): ALLOWED_RANKING_ROLES, RankingResult, Aal, AppRole, AuthContext, AuthenticateOptions, AuthResult, decodeJwtAal() (+15 more)

### Community 78 - "src\features\analytics\hooks"
Cohesion: 0.14
Nodes (23): JobQualityTab(), JobQualityTabProps, QualityHistogram(), QualityHistogramProps, SPCControlChart(), SPCControlChartProps, calculateCapabilityIndices(), detectRunRules() (+15 more)

### Community 79 - "supabase\migrations"
Cohesion: 0.08
Nodes (20): public.inventory_items, public.inventory_movements, public.update_inventory_stock(), tr_update_inventory_stock, public.calculate_days_of_supply(), tr_calculate_days_of_supply, public.rollback_inventory_stock(), tr_rollback_inventory_stock (+12 more)

### Community 80 - "supabase\functions\_shared"
Cohesion: 0.13
Nodes (8): PredictionItem, ScheduleItem, safeImageUrl(), requireCronSecret(), requireUserOrCronSecret(), CORS, escapeHtml(), tpmExecutionAlertWebhookSchema

### Community 81 - "scripts\supabase_snapshot"
Cohesion: 0.19
Nodes (7): function(), migration(), SnapshotFailureMatrixTests, SnapshotFixture, SnapshotHeartbeatHonestyTests, SnapshotSQLRecoveryTests, structural_records()

### Community 82 - "src\lib"
Cohesion: 0.11
Nodes (26): DEFAULT_WIDGETS, layoutSchema, widgetConfigSchema, createEntry(), dedupWindow, enqueue(), enqueuePersist(), errorHistory (+18 more)

### Community 83 - "scripts\rotina"
Cohesion: 0.08
Nodes (26): add, anterior, arvoreMain, au, baseFile, dependenciasCompativeis(), DIA, env (+18 more)

### Community 84 - "scripts\ci"
Cohesion: 0.17
Nodes (26): abrirOuAtualizarIssue(), ADMIN_TOKEN_DEDICADO, assinaturaDe(), baseline, checarActions(), checarBranchProtection(), checarEnvironments(), checarRepo() (+18 more)

### Community 85 - "scripts\inventario"
Cohesion: 0.13
Nodes (24): CAMPO_TODO, chamarApi(), compararEdges(), conferirOrigem(), contarUsoNoCodigo(), edgesNoRepo(), extrairInventario(), LEDGER_TOLERANCIA (+16 more)

### Community 86 - "src\lib\transitions"
Cohesion: 0.12
Nodes (25): PageTransition(), PageTransitionProps, TransitionConfigContext, TransitionConfigContextValue, TransitionConfigProvider(), useTransitionConfig(), useLocalStorage(), blurSlide() (+17 more)

### Community 87 - "scripts\ai-context"
Cohesion: 0.08
Nodes (15): base(), comp(), fails, GERADOR, JS, KEEP, PKG(), scenarios (+7 more)

### Community 88 - "supabase\migrations"
Cohesion: 0.12
Nodes (11): public.notify_tpm_email(), public.get_cron_health(), idx_cron_health_history_captured_at, idx_cron_health_history_job_time, public.cron_health_history, public.snapshot_cron_health(), public.snapshot_cron_health(), public.snapshot_cron_health() (+3 more)

### Community 89 - "supabase\functions\_shared"
Cohesion: 0.12
Nodes (21): RFC-5869, RFC-8188, RFC-8291, isValidPushEndpoint(), PushNotificationRequest, PushResult, PushSubscription, sendWebPush() (+13 more)

### Community 90 - "src\components\navigation"
Cohesion: 0.17
Nodes (21): CommandPaletteAdvanced(), CommandPaletteTriggerAdvanced(), HighlightMatch(), buildAllCommands(), BuildCommandsArgs, buildContextualCommands(), CommandCategory, CommandItemType (+13 more)

### Community 91 - "scripts\autofix"
Cohesion: 0.11
Nodes (25): APPLY, args, baselineAny(), bin(), checkedGit(), COMMIT, eslint(), executable() (+17 more)

### Community 92 - "src\features\maintenance\components"
Cohesion: 0.13
Nodes (18): ChecklistManager(), MachineTimelineProps, MachineTPMTimeline(), formatHours(), formatMinutes(), MTBFMTTRWidget(), reliabilityColors, reliabilityLabels (+10 more)

### Community 93 - "src\features\admin\components\monitoring"
Cohesion: 0.14
Nodes (21): DetalheIndicador(), Indicador, indicadores(), SystemMetricsCard(), tempoDesde(), agora(), estado, minutosAtras() (+13 more)

### Community 94 - "scripts\graphify"
Cohesion: 0.18
Nodes (18): _benchmark(), _cycles(), _dead_code_candidates(), _edge_functions(), enrich(), _journeys(), _matches(), _providers() (+10 more)

### Community 95 - "supabase\migrations"
Cohesion: 0.12
Nodes (17): audit_jobs, audit_log_actor_idx, audit_log_created_idx, audit_log_entity_idx, audit_log_no_delete, audit_log_no_update, public.audit_log, public.verify_audit_chain() (+9 more)

### Community 96 - "src\components\accessibility"
Cohesion: 0.08
Nodes (10): AccessibilityProvider(), AccessibilityProviderProps, LiveRegionContext, LiveRegionContextType, resources, supportedLanguages, TranslationKey, missing (+2 more)

### Community 97 - "scripts"
Cohesion: 0.12
Nodes (19): BASELINE_FILE, collectAny(), decide(), __dirname, findAnyLines(), fmtHits(), isCounted(), isDirect (+11 more)

### Community 98 - "scripts\inventario"
Cohesion: 0.16
Nodes (18): constantesDeString(), ehTeste(), EXTENSOES, extrairChamadas(), extrairImports(), fechoDaPagina(), gerarRotas(), ler() (+10 more)

### Community 99 - "src\hooks\abc"
Cohesion: 0.15
Nodes (20): ABCActivityRatesCardProps, ABCCostBreakdownChartProps, ABCCostPoolsCardProps, ABCJobCostsTableProps, ABCTechniqueChartProps, ABC_ERROR_CONTEXT, ABCActivity, ABCActivityRate (+12 more)

### Community 100 - "src\lib"
Cohesion: 0.11
Nodes (12): OfflineStatusBannerProps, offlineStorage, PendingAction, registerBackgroundSync(), requestPersistentStorage(), SyncMetadata, FakeDatabase, fakeDatabases (+4 more)

### Community 101 - "src\features\analytics\hooks"
Cohesion: 0.13
Nodes (23): KPIAlertsTab, KPIAlertsTabProps, KPIMachinesTab, KPIMachinesTabProps, KPIOperatorsTab, KPIOverviewTab, KPIOverviewTabProps, DEFAULT_TARGETS (+15 more)

### Community 102 - "src\components\settings"
Cohesion: 0.15
Nodes (19): Integration, IntegrationHub(), integrations, NotificationToggle(), SettingsBackupTab(), SettingsBackupTabProps, SettingsGeneralTab(), SettingsNotificationsTab() (+11 more)

### Community 103 - "src\features\packaging\hooks"
Cohesion: 0.23
Nodes (17): PackagingQueueList(), PackagingSlaAlerts(), PackagingStatsCards(), PackagingTaskCard(), PackagingTaskDetail(), SlaBadge(), LiteTask, UntypedSupabase (+9 more)

### Community 104 - "src\lib"
Cohesion: 0.13
Nodes (7): bitrix24Circuit, CircuitBreaker, CircuitBreakerOptions, CircuitBreakerState, CircuitOpenError, CircuitState, externalApiCircuit

### Community 105 - "src\components\layout\sidebar"
Cohesion: 0.14
Nodes (16): NavButton, NavButtonProps, NavItem, NavGroup, NavGroupComponent, NavGroupComponentProps, adminNavItems, ALL_ROLES (+8 more)

### Community 106 - "src\components\operators"
Cohesion: 0.19
Nodes (18): GoalsHistoryCardProps, PeriodGroup, GoalProgressItem(), GoalsSummaryProps, GoalTypeIcon(), OperatorGoalsCardProps, defaultConfig, GoalAlert (+10 more)

### Community 107 - "src\features\admin\hooks"
Cohesion: 0.15
Nodes (18): Result, semColeta, EDGE_CHECK_LABELS, edgeCheckLabel(), edgeCheckSchema, EdgeCheckStatus, edgeCheckStatusSchema, EdgeCheckSummary (+10 more)

### Community 108 - "src\features\packaging\hooks"
Cohesion: 0.10
Nodes (17): CLASSES, DEFAULTS, PackagingSettings, SlaInfo, SlaLevel, SlaTaskInput, UntypedSupabase, HEATMAP_WEEKDAYS (+9 more)

### Community 109 - "src\components\ui"
Cohesion: 0.29
Nodes (14): QuickJobDrawer(), QuickJobFormValues, quickJobSchema, SheetExamples(), KanbanAIAdvisor(), AISuggestionDetails(), SheetContent, SheetContentProps (+6 more)

### Community 110 - "src\components\loading"
Cohesion: 0.12
Nodes (20): AvatarSkeleton(), ButtonLoader(), ButtonLoaderProps, colorMap, DotsLoader(), DotsLoaderProps, InlineLoader(), InlineLoaderProps (+12 more)

### Community 111 - "scripts\autofix"
Cohesion: 0.16
Nodes (16): cli(), fixture(), git(), root, routineFixture(), run(), tsRoot, decide() (+8 more)

### Community 112 - "scripts\ai-context"
Cohesion: 0.15
Nodes (20): baseOf(), byCount(), casosDe(), convencoes, desde(), ehSuporte(), flags, git() (+12 more)

### Community 113 - "scripts\supabase_snapshot"
Cohesion: 0.15
Nodes (4): OfflineConnection, RecordingConnection, SnapshotCatalogContractTests, fake_q()

### Community 114 - "src\features\admin\hooks"
Cohesion: 0.16
Nodes (15): countBy(), CSP_DIRECTIVE_LABELS, CSP_INLINE_SOURCES, CSP_SELECT, CspCounter, cspDirective(), cspDirectiveLabel(), cspPage() (+7 more)

### Community 115 - "src\features\admin\hooks"
Cohesion: 0.19
Nodes (17): deriveCronStatus(), deriveEdgeStatus(), deriveOverallStatus(), OverallStatus, overallStatusSchema, SEVERITY, SystemStatusSummary, systemStatusSummarySchema (+9 more)

### Community 116 - "supabase\functions\_shared"
Cohesion: 0.18
Nodes (13): cspReportSchema, guardedRateLimitPair(), inboundHits, checkRateLimit(), isRateLimitSaturated(), isValidInet(), RateLimitIdentity, RateLimitOptions (+5 more)

### Community 117 - "scripts\ai-context"
Cohesion: 0.13
Nodes (19): allMatches(), changelogTopo, composes, countLines(), dockerfiles, docsRaiz, docTitle(), envExample (+11 more)

### Community 118 - "scripts\ai-context"
Cohesion: 0.12
Nodes (6): fixture(), GERADOR, isolatedFixture(), out, root, w()

### Community 119 - "src\components\ui"
Cohesion: 0.16
Nodes (15): chartConfig, StatusFilter, SyncDetails, SyncHistoryItem, TypeFilter, ChartConfig, ChartContainer, ChartContext (+7 more)

### Community 120 - "src\components\layout"
Cohesion: 0.12
Nodes (18): alignClasses, DesktopOnly(), gapClasses, gridVariantClasses, HideOn(), HideOnProps, justifyClasses, maxWidthClasses (+10 more)

### Community 121 - "src\components\ui"
Cohesion: 0.12
Nodes (17): Bounce, BounceProps, FadeSlide, FadeSlideProps, HoverLiftProps, Pressable, PressableProps, Pulse (+9 more)

### Community 122 - "src\features\maintenance\components"
Cohesion: 0.18
Nodes (14): AdjustmentParameters(), AdjustmentParametersData, AdjustmentParametersProps, Range, ExecutionDetailsModalProps, ExecutionRecordView(), ExecutionRecordViewProps, Label() (+6 more)

### Community 124 - "src\test"
Cohesion: 0.12
Nodes (17): makeChain(), chain, mockDelete, mockEq, mockFrom, mockGetUser, mockGte, mockInsert (+9 more)

### Community 125 - "scripts\ai-context"
Cohesion: 0.18
Nodes (18): aggregate(), anyFile(), camadaDe(), cap(), componentes, dominioDe(), enrich(), grafo (+10 more)

### Community 126 - "src\components\ui"
Cohesion: 0.13
Nodes (16): AchievementBadge, AchievementBadgeProps, CelebrationContext, CelebrationContextType, CelebrationProvider, CelebrationProviderProps, CelebrationToast, CelebrationToastProps (+8 more)

### Community 127 - "src\lib"
Cohesion: 0.18
Nodes (14): dateRangeSchema, paginationSchema, ParseError, ParseResult, safeParse(), safeParseArray(), uuidSchema, mockGetSession (+6 more)

### Community 128 - "supabase\functions\_shared"
Cohesion: 0.21
Nodes (13): buildHtml(), enviarAlertaEmail(), HealthRow, agruparMarcadores(), classifyResendHttp(), classifyResendSend(), decidirRegistroAlerta(), destinatariosPendentes() (+5 more)

### Community 129 - "supabase\migrations"
Cohesion: 0.19
Nodes (14): ensure_single_default_filter(), idx_saved_filters_default, idx_saved_filters_entity_type, idx_saved_filters_user_entity, idx_saved_filters_user_id, public.saved_filters, trigger_saved_filters_updated_at, trigger_single_default_filter (+6 more)

### Community 130 - "scripts\regras_negocio"
Cohesion: 0.20
Nodes (7): entry_file(), git(), main(), parse_dt(), producer_health(), read_manifest(), parse_args()

### Community 131 - "scripts\ci"
Cohesion: 0.12
Nodes (13): AQUI, arquivos, CAMPOS, conteudo, DIR_WF, docs, kpi, KPI_PATH (+5 more)

### Community 132 - "scripts\supabase_snapshot"
Cohesion: 0.20
Nodes (7): db_stats_case(), recovery_case(), run(), SnapshotCallerFreshnessTests, section(), source_freshness_case(), run()

### Community 133 - "src\features\notifications\components"
Cohesion: 0.15
Nodes (14): ProductDesignProvider(), ProductDesignProviderProps, useOnboarding(), toast, ToastContainer(), ToastContainerProps, ToastItem(), ToastManager (+6 more)

### Community 134 - "src\features\analytics\hooks"
Cohesion: 0.12
Nodes (6): EnergyAlert, EnergyConsumption, EnergyStats, EnergyTarget, Resp, UseEnergyOptions

### Community 137 - "src\lib"
Cohesion: 0.27
Nodes (10): escapeHtml(), HTML_ESCAPE_MAP, sanitizeControlChars(), sanitizeInput(), sanitizeText(), sanitizeUrl(), stripTags(), WebhookPayloadSchema (+2 more)

### Community 138 - "supabase\migrations"
Cohesion: 0.21
Nodes (4): public.handle_maintenance_correction_notification(), public.handle_parameter_alert_notification(), tr_maintenance_correction_notification, public.handle_parameter_alert_notification()

### Community 139 - "src\components\ui"
Cohesion: 0.17
Nodes (13): Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext, CarouselOptions (+5 more)

### Community 140 - "src\lib"
Cohesion: 0.36
Nodes (9): ProductionRadarChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, TooltipProps, MachineComparisonPage() (+1 more)

### Community 141 - "src\contexts"
Cohesion: 0.16
Nodes (12): AppRole, Profile, roleColors, roleLabels, UserRole, ACTION_LABELS, ReauthContext, ReauthContextType (+4 more)

### Community 142 - "src\features\packaging\services"
Cohesion: 0.21
Nodes (11): Props, Props, Props, Props, db, PackagingDefectRow, PackagingTaskWithJob, PgBuilder (+3 more)

### Community 143 - "src\lib"
Cohesion: 0.38
Nodes (3): FakeObjectStore, FakeRequest, shouldFail()

### Community 144 - "src\lib"
Cohesion: 0.22
Nodes (5): apiLimiter, authLimiter, RateLimiter, RateLimiterOptions, searchLimiter

### Community 145 - "src\lib"
Cohesion: 0.21
Nodes (11): aggregateScenarioResults(), generateFuzzPayload(), generateScenarios(), MutablePayload, runMassiveSimulation(), ScenarioAggregate, SCENARIOS, SimulationPayload (+3 more)

### Community 146 - "supabase\migrations"
Cohesion: 0.22
Nodes (13): public.abc_activities, public.abc_activity_rates, public.abc_cost_pools, public.abc_job_costs, update_abc_activities_updated_at, update_abc_activity_rates_updated_at, update_abc_cost_pools_updated_at, idx_abc_activities_technique_id (+5 more)

### Community 147 - "scripts\supabase_snapshot"
Cohesion: 0.24
Nodes (3): FakeHttpResponse, ManagementApiRetryTests, urlopen()

### Community 148 - "src\features\analytics\components\oee"
Cohesion: 0.27
Nodes (12): OEEAuditPanelProps, OEEGaugeCard, OEEHeatmap, OEEOverviewTab(), OEEOverviewTabProps, OEERecommendations, OEETrendChart, StudioEfficiencyGrid (+4 more)

### Community 149 - "scripts\inventario"
Cohesion: 0.29
Nodes (10): CARIMBOS, IGNORADOS, limparHistoricoCron(), mudou(), normalizarAlerta(), PADRAO, semCarimbos(), TELEMETRIA (+2 more)

### Community 150 - "scripts"
Cohesion: 0.21
Nodes (10): assertValidUuid(), describe(), isDirect, main(), operatorEmail, operatorPassword, signInWithRetry(), supabase (+2 more)

### Community 152 - "src\components\auth"
Cohesion: 0.23
Nodes (8): checkPasswordBreach(), PasswordCriteria, PasswordStrengthIndicatorProps, sha1(), useDebounce(), useDebouncedState(), useDebounceWithLoading(), useSearchDebounce()

### Community 153 - "src\components\feedback"
Cohesion: 0.18
Nodes (10): colorMap, FeedbackContext, FeedbackContextType, FeedbackOptions, FeedbackProvider(), FeedbackProviderProps, FeedbackToast(), FeedbackToastProps (+2 more)

### Community 154 - "src\features\admin\hooks"
Cohesion: 0.17
Nodes (11): BuildMetrics, CodeQualityMetrics, COMPONENT_METRICS, ComponentMetrics, ExcellenceMetrics, HOOKS, HOOKS_WITH_TESTS, PerformanceMetrics (+3 more)

### Community 155 - "src\hooks"
Cohesion: 0.21
Nodes (11): NetworkInformation, NetworkState, NetworkStatusContext, NetworkStatusContextValue, NetworkStatusIcon(), NetworkStatusIndicatorProps, NetworkStatusProvider(), NetworkStatusProviderProps (+3 more)

### Community 156 - "src\components\ui"
Cohesion: 0.25
Nodes (4): ResizableHandle(), ResizablePanelGroup(), renderGroup(), ResizeObserverStub

### Community 157 - "scripts\ci"
Cohesion: 0.25
Nodes (10): atual, base, bytesAtuais(), bytesNaBase(), CONJUNTO_RAIZ, ehMd(), git(), missing (+2 more)

### Community 158 - "scripts\inventario"
Cohesion: 0.25
Nodes (9): caminhosExistentes(), edges, executarRg(), FDIR, inventario, OUT, rgCount(), rgFiles() (+1 more)

### Community 163 - "src\components\design-system\sections\overview"
Cohesion: 0.25
Nodes (9): confettiColors, ConfettiParticle, confettiShapes, getConfettiShapeStyle(), OverviewStatCard(), OverviewStatCardProps, playConfettiSound(), OverviewSection() (+1 more)

### Community 164 - "src\features\jobs\hooks"
Cohesion: 0.20
Nodes (7): getAllJobsMock, getAllMachinesMock, MACHINE_A, makeWrapper(), renderScheduling(), supabaseTableData, useAuthMock

### Community 165 - "src\features\notifications\hooks"
Cohesion: 0.18
Nodes (9): DEFAULT_CATEGORIES, DEFAULT_DIGEST, DEFAULT_DND, DEFAULT_PREFERENCES, DigestSettings, DNDSchedule, NotificationCategory, NotificationChannel (+1 more)

### Community 166 - "supabase\functions\_shared"
Cohesion: 0.29
Nodes (8): CheckStatus, STATUS_ALIASES, toCheckStatus(), localMidnightToUtc(), OPERATIONAL_TIMEZONE, startOfOperationalDayUtc(), ZonedParts, zonedParts()

### Community 167 - "scripts"
Cohesion: 0.20
Nodes (8): ALLOWED_PACKAGES, failures, idle, minor, rawAudit, res, skipped, usedExemptions

### Community 169 - "src\components\ui"
Cohesion: 0.20
Nodes (3): observers, renderScrollArea(), ResizeObserverStub

### Community 170 - "src\features\packaging\components"
Cohesion: 0.31
Nodes (8): ACTION_META, ENTITY_META, formatVal(), PackagingAuditTimeline(), Props, summarizeChange(), AuditEntry, usePackagingAuditTimeline()

### Community 171 - "src\features\packaging\components"
Cohesion: 0.38
Nodes (8): PackagingDelayParetoCard(), Props, KpiCard(), PackagingQualityDashboard(), PERIODS, usePackagingDelayPareto(), usePackagingQuality(), ComposedChart

### Community 172 - "supabase\functions\external-db-bridge"
Cohesion: 0.22
Nodes (6): ALLOWED_RPCS, ALLOWED_TABLES, buildTelemetryPayload(), classifySeverity(), TelemetryPayload, WRITE_ACTIONS

### Community 173 - "src\test"
Cohesion: 0.28
Nodes (4): connectSrc(), directiveSources(), root, scriptSrc()

### Community 174 - "scripts\ai-context"
Cohesion: 0.28
Nodes (9): aliasesFor(), barrelPuxa(), closure(), componentFile(), ehBarrel(), expoePorFonte(), isAliasSpec(), nomesPorArquivo() (+1 more)

### Community 177 - "src\components\dashboard"
Cohesion: 0.25
Nodes (7): JobLike, MachineLike, OccupancyChart, OccupancyRow, AutoShiftSummary(), useOperatorDashboardData(), OccupancyChart

### Community 178 - "src\components\mobile"
Cohesion: 0.33
Nodes (7): MobilePullToRefresh(), MobilePullToRefreshProps, PullToRefresh(), PullToRefreshProps, usePullToRefresh(), UsePullToRefreshOptions, UsePullToRefreshReturn

### Community 179 - "supabase\migrations"
Cohesion: 0.28
Nodes (4): app_private.runtime_config, app_private.runtime_config_get(), app_private.normalize_functions_base_url(), trg_normalize_functions_base_url

### Community 180 - "src\components\accessibility"
Cohesion: 0.39
Nodes (5): FocusTrap(), FocusTrapProps, FocusTrapOptions, useFocusTrap(), getFocusableElements()

### Community 181 - "src\components\dashboard"
Cohesion: 0.39
Nodes (7): AlertScheduleModal(), AlertScheduleModalProps, Job, jobEndMinutes(), Machine, minutesToTime(), timeToMinutes()

### Community 182 - "src\features\admin\hooks"
Cohesion: 0.39
Nodes (6): computeDrift(), CronP95DailyRow, cronP95DailyRowSchema, CronP95DailySeries, median(), useCronP95Daily()

### Community 183 - "src\lib"
Cohesion: 0.43
Nodes (5): computeDelay(), DEFAULT_OPTIONS, isNetworkRetryable(), RetryOptions, retryWithBackoff()

### Community 184 - "supabase\migrations"
Cohesion: 0.39
Nodes (6): idx_login_lockouts_identifier, idx_login_lockouts_locked_until, public.login_lockouts, update_login_lockouts_updated_at, public.list_login_lockouts(), public.release_login_lockout()

### Community 185 - "src\components\navigation"
Cohesion: 0.62
Nodes (6): flushWrites(), getScrollY(), readMap(), ScrollRestoration(), setScrollY(), writeMap()

### Community 186 - "supabase\migrations"
Cohesion: 0.38
Nodes (5): idx_password_reset_requests_email, idx_password_reset_requests_status, public.password_reset_requests, idx_password_reset_requests_reviewed_by, idx_password_reset_requests_one_pending_per_email

### Community 187 - "scripts\ai-context"
Cohesion: 0.33
Nodes (6): dirOf(), edges, exists(), isCurrentSql(), migDir, workspaces

### Community 188 - "scripts\ai-context"
Cohesion: 0.33
Nodes (6): ehApp(), envUsadas, isSrc(), routeFiles, soFerramenta(), testaDe()

### Community 189 - "src\components\activity"
Cohesion: 0.47
Nodes (5): activityConfig, ActivityEntry(), ActivityLog(), ActivityLogProps, ActivityLogEntry

### Community 190 - "src\contexts"
Cohesion: 0.33
Nodes (5): E2ETestHooks, OfflineSyncContext, OfflineSyncContextType, OfflineSyncProvider(), OfflineSyncProviderProps

### Community 191 - "src\features\admin\types"
Cohesion: 0.33
Nodes (3): AuditEntry, BlockedIP, SecurityEvent

### Community 192 - "src\features\analytics\components\oee"
Cohesion: 0.33
Nodes (6): OEECalculationAuditProps, OEEMachineTableProps, OEERankingGapProps, OEETechniqueComparisonProps, MachineOEE, TechniqueOEE

### Community 193 - "supabase\functions\external-db-bridge"
Cohesion: 0.40
Nodes (3): buildTelemetryPayload(), classifySeverity(), envText

### Community 195 - "supabase\migrations"
Cohesion: 0.60
Nodes (5): idx_technical_conversations_user, idx_technical_messages_conversation, public.technical_conversations, public.technical_messages, update_technical_conversations_updated_at

### Community 196 - "supabase\migrations"
Cohesion: 0.53
Nodes (5): public.new_device_alerts, public.user_devices, user_devices_unique_fingerprint, user_devices_user_id_idx, idx_new_device_alerts_device_id

### Community 197 - "supabase\migrations"
Cohesion: 0.60
Nodes (5): packaging_sla_overrides_client_idx, packaging_sla_overrides_scope_uidx, packaging_sla_overrides_technique_idx, public.packaging_sla_overrides, trg_packaging_sla_overrides_updated_at

### Community 201 - "src\features\analytics\components\oee"
Cohesion: 0.40
Nodes (4): DrilldownItem, LossRecord, OEELossDrilldownProps, PathItem

### Community 202 - "src\hooks"
Cohesion: 0.40
Nodes (3): CRITICAL_ROUTES, RELATED_ROUTES, useRoutePrefetch()

### Community 203 - "supabase\migrations"
Cohesion: 0.50
Nodes (4): public.gamification_settings, public.operator_achievements, public.operator_rankings, update_gamification_settings_updated_at

### Community 204 - "supabase\migrations"
Cohesion: 0.83
Nodes (3): idx_sync_history_started_at, idx_sync_history_status, public.bitrix24_sync_history

### Community 205 - "supabase\migrations"
Cohesion: 0.83
Nodes (3): idx_operator_status_audit_created_at, idx_operator_status_audit_operator_id, public.operator_status_audit

### Community 207 - "src\components\ml"
Cohesion: 0.67
Nodes (3): MLPredictionCardProps, MLRiskDistributionChartProps, MachinePrediction

## Knowledge Gaps
- **1612 isolated node(s):** `GERADOR`, `KEEP`, `TSCONFIG`, `scenarios`, `sqlCases` (+1607 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2404 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **146 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `MainLayout()` connect `src\hooks` to `src\components\calendar`, `src\components\ui`, `src\features\admin\components\security`, `src\components\alerts`, `src\components\ui`?**
  _High betweenness centrality (0.003) - this node is a cross-community bridge._
- **What connects `GERADOR`, `KEEP`, `TSCONFIG` to the rest of the system?**
  _1612 weakly-connected nodes found - possible missing edges._
- **Should `src\components\design-system\sections` be split into smaller, more focused modules?**
  _Cohesion score 0.040910278176831655 - nodes in this community are weakly interconnected._
- **Why does `NotificationIntegrator` connect `src\hooks` to `src\contexts`?**
  _High betweenness centrality (0.001) - this node is a cross-community bridge._
- **Should `src\pages` be split into smaller, more focused modules?**
  _Cohesion score 0.03961220934636068 - nodes in this community are weakly interconnected._
- **Why does `OperatorMachinesIndicator` connect `src\hooks` to `src\contexts`?**
  _High betweenness centrality (0.001) - this node is a cross-community bridge._
- **Should `src\components\calendar` be split into smaller, more focused modules?**
  _Cohesion score 0.03081232492997199 - nodes in this community are weakly interconnected._

## FAST — origem e atualização

- Commit de referência: `e39dcf584703aa76e4033ec9aca86f1d4d1e6f18`; os hashes incluem alterações locais.
- Verifique `npm run graph:check -- --profile all`; atualize com `npm run graph:build -- --profile all`.

## FAST — limites da evidência

- Perfil: `all`; 1459 arquivos elegíveis; 0 sem nó de origem.
- Extração AST local; 0 tokens de API. SQL representa o histórico, não o schema vivo.
- Rótulos derivados das pastas; comunidades não comprovam limites de domínio.
- Imports dinâmicos, bindings e chamadas indiretas podem permanecer incompletos.
- Nós adicionados para resolver endpoints não comprovam a existência do símbolo.

- `extraction.json` preserva a evidência bruta; `graph.json` é a projeção navegável do Graphify.

- `relation-catalog.json` preserva 29523 relações brutas resolvidas e 816 grupos paralelos para revisão.

[graphify] MultiDiGraph edge-collapse diagnostic
input: <in-memory>
input_stage: provided JSON (normal graph.json is post-build)
effective_directed: <direct-call>
nodes: 7564
unverified_code_nodes: 0
raw_edges: 32911
valid_candidate_edges: 29523
missing_endpoint_edges: 0
dangling_endpoint_edges: 827
external_reference_edges: 2561
self_loop_edges: 19
exact_duplicate_edges: 7
directed_unique_endpoint_pairs: 28671
directed_same_endpoint_collapsed_edges: 852
undirected_unique_endpoint_pairs: 28669
undirected_same_endpoint_collapsed_edges: 854
same_endpoint_group_count: 816
relation_variant_groups: 710
source_file_variant_groups: 3
source_location_variant_groups: 97
context_variant_groups: 15
post_build_graph_type: DiGraph
post_build_edges: 31940
producer_suppression_sites: 12
producer_suppression_examples:
  - L2056 seen_ids arity=unknown
  - L2751 seen_ids arity=unknown
  - L2753 seen_doc_refs arity=unknown
  - L3420 seen_ids arity=unknown
  - L3567 seen_ids arity=unknown
  - L5320 seen_keys arity=unknown
  - L5506 seen_keys arity=unknown
  - L10371 seen_ids arity=unknown
examples:
  - src_hooks_useofflinesync_test -> src_hooks_useofflinesync_test_mocktable edges=7 relations=['contains'] locations=['L124', 'L144', 'L165', 'L213', 'L341', 'L489', 'L88'] contexts=['']
  - src_pages_pendingqueue -> src_features_jobs_index edges=5 relations=['imports_from'] locations=['L33', 'L37', 'L45', 'L46', 'L49'] contexts=['import']
  - src_pages_weeklycalendar -> src_features_jobs_index edges=5 relations=['imports_from'] locations=['L22', 'L23', 'L27', 'L28', 'L33'] contexts=['import']
  - supabase_functions_webhook_handler_index_test -> supabase_functions_webhook_handler_index_test_fn edges=5 relations=['contains'] locations=['L23', 'L37', 'L52', 'L66', 'L9'] contexts=['']
  - src_components_dashboard_livemachinestatuspanel -> src_features_production_index edges=4 relations=['imports_from'] locations=['L12', 'L13', 'L14', 'L6'] contexts=['import']
note: normal graph.json is post-build; raw producer loss must be measured earlier.
