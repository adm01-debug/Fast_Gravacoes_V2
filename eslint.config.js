import { readdirSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import jsxA11y from "eslint-plugin-jsx-a11y";

// A.22.72 / A.22b.29 — fronteiras entre features e camadas, com `no-restricted-imports` do core.
// Em flat config o último bloco que casa com o arquivo substitui as opções da regra: por isso
// cada bloco repete a lista completa do que vale para aqueles arquivos. Testes ficam de fora.
const FEATURES = readdirSync(new URL("./src/features", import.meta.url), { withFileTypes: true })
  .filter((item) => item.isDirectory())
  .map((item) => item.name);

const semTelas = {
  regex: "^@/pages(/|$)",
  message: "Componentes, hooks e features não importam telas de src/pages.",
};
const uiSemDominio = {
  regex: "^@/(features|pages)(/|$)",
  message: "src/components/ui é primitivo visual: não importa features nem telas.",
};
// A.22b.30 — de fora de features/inventory só se importa o barrel.
const semInteriorDoEstoque = {
  regex: "^@/features/inventory/(?!index$)",
  message: "Importe o estoque por '@/features/inventory' (exponha no index.ts o que faltar).",
};
const semProprioBarrel = (feature) => ({
  regex: `^@/features/${feature}(/index)?$`,
  message: "Dentro da própria feature, importe o arquivo direto: o barrel próprio fecha ciclo.",
});
const semInteriorDeOutraFeature = (feature) => ({
  regex: `^(@/features/|(\\.\\./){2,})(?!${feature}/)(${FEATURES.join("|")})/((components|constants|hooks|services|utils|lib|types)/|permissions$)`,
  message: "Importe outra feature pelo barrel '@/features/<nome>', não por um arquivo interno.",
});

// Arquivos que já importavam o interior de outra feature quando a regra entrou.
// A lista só encolhe: não acrescente arquivo, exponha no barrel da feature usada.
const BASELINE_ENTRE_FEATURES = {
  admin: [
    "components/monitoring/BackupFreshnessCard.tsx",
    "components/monitoring/CronEmailPreferenceCard.tsx",
    "components/security/PushNotificationSettings.tsx",
    "hooks/useOrphanedDataDetection.ts",
    "hooks/useSecurityEvents.ts",
  ],
  analytics: [
    "components/oee/HyperInsights.tsx",
    "components/oee/OEEAuditPanel.tsx",
    "components/oee/OEEBenchmarkTooltip.tsx",
    "components/oee/OEEMachineTable.tsx",
    "components/oee/OEEOverviewTab.tsx",
    "components/oee/OEEStudiosTab.tsx",
    "hooks/useBottleneckPrediction.ts",
    "hooks/useEnergy.ts",
    "lib/oeeReportExport.ts",
  ],
  auth: [
    "components/AuthProvider.tsx",
  ],
  crm: [
    "services/crmService.ts",
  ],
  inventory: [
    "components/inventory-page/InventoryHistoryTable.tsx",
  ],
  jobs: [
    "hooks/useAutoBufferPromotion.ts",
    "hooks/useKanbanDragDrop.ts",
    "hooks/useSchedulingConflicts.ts",
    "hooks/useSchedulingData.ts",
    "hooks/useSmartSequencingWithActions.ts",
  ],
  maintenance: [
    "components/AutonomousChecklistTemplatesManager.tsx",
    "components/MaintenanceExecutionModal.tsx",
    "hooks/useSensorReadings.ts",
  ],
  notifications: [
    "hooks/useEfficiencyNotifications.ts",
    "hooks/useMLPredictionNotifications.ts",
    "hooks/useNotifications.ts",
    "hooks/useTPMNotifications.ts",
  ],
  production: [
    "hooks/useOEE.ts",
    "hooks/useOEEAlerts.ts",
  ],
};

const restringirImports = (files, patterns) => ({
  files,
  ignores: ["**/*.{test,spec}.{ts,tsx}", "src/test/**"],
  rules: { "no-restricted-imports": ["error", { patterns }] },
});

const fronteiras = [
  restringirImports(["src/**/*.{ts,tsx}"], [semInteriorDoEstoque]),
  restringirImports(["src/{components,hooks}/**/*.{ts,tsx}"], [semTelas, semInteriorDoEstoque]),
  restringirImports(["src/components/ui/**/*.{ts,tsx}"], [uiSemDominio]),
  ...FEATURES.flatMap((feature) => {
    const proprias = [semProprioBarrel(feature), semTelas, ...(feature === "inventory" ? [] : [semInteriorDoEstoque])];
    const baseline = (BASELINE_ENTRE_FEATURES[feature] ?? []).map((arquivo) => `src/features/${feature}/${arquivo}`);
    return [
      restringirImports([`src/features/${feature}/**/*.{ts,tsx}`], [semInteriorDeOutraFeature(feature), ...proprias]),
      ...(baseline.length ? [restringirImports(baseline, proprias)] : []),
    ];
  }),
];

// A.22b.69 — tamanho de tela: src/pages não passa de 300 linhas. As que já passavam ficam com o
// teto no tamanho que tinham (ou no da PR então aberta que as alterava). A lista só encolhe:
// não acrescente tela nem aumente teto, extraia componentes.
const TETO_DAS_TELAS = {
  AuthPage: 395,
  BIDashboard: 398,
  CrmPipelinePage: 683,
  DailyCalendar: 461,
  EnergyDashboard: 428,
  ExecutiveDashboard: 360,
  Index: 587,
  InstallAppPage: 312,
  InventoryPage: 510,
  KPIDashboard: 502,
  KanbanBoard: 746,
  KioskPage: 348,
  LogisticsPage: 673,
  MLPredictionsDashboard: 334,
  MachineComparisonPage: 380,
  MachinesPage: 402,
  MonthlyCalendar: 319,
  NewJobPage: 785,
  OEEDashboard: 798,
  OperatorHistoryPage: 323,
  OperatorsPage: 418,
  PackagingDashboard: 419,
  PendingQueue: 768,
  PublicTrackingPage: 347,
  ReportBuilderPage: 406,
  SPCDashboard: 582,
  SecurityDashboard: 319,
  ShiftHandoverPage: 518,
  SimulationDashboard: 331,
  SystemMonitoringPage: 524,
  TechnicalAssistantPage: 331,
  TraceabilityPage: 589,
  WeeklyCalendar: 587,
};

const limiteDeLinhas = (files, max) => ({
  files,
  ignores: ["**/*.{test,spec}.tsx"],
  rules: { "max-lines": ["error", { max }] },
});

const tamanhoDasTelas = [
  limiteDeLinhas(["src/pages/**/*.tsx"], 300),
  ...Object.entries(TETO_DAS_TELAS).map(([tela, max]) => limiteDeLinhas([`src/pages/${tela}.tsx`], max)),
];

export default tseslint.config(
  { ignores: ["dist", "coverage", "scripts"] },
  {
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      jsxA11y.flatConfigs.recommended,
    ],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Critical: keep as errors
      "react-hooks/rules-of-hooks": "error",
      "no-debugger": "error",
      // eslint-plugin-react-hooks v7 ships the React Compiler heuristic rules
      // enabled as errors in its `recommended` config. This project does not use
      // the React Compiler, and these rules are advisory/heuristic (prone to
      // false positives). Surface them as warnings — consistent with the policy
      // below of downgrading noisy pre-existing patterns — so genuine issues stay
      // visible without blocking CI. `rules-of-hooks` above remains an error.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/incompatible-library": "warn",
      // Downgrade noisy pre-existing violations to warnings
      "no-console": "warn",
      "no-case-declarations": "warn",
      "no-empty": "warn",
      "no-useless-catch": "warn",
      "no-useless-escape": "warn",
      "prefer-const": "warn",
      "@typescript-eslint/no-require-imports": "warn",
      // 🏆 Milestone 10/10: baseline `any` = 0 no src/. Travar regressões.
      "@typescript-eslint/no-explicit-any": "error",
      // Reduzir uso de non-null assertion (`!`) — força narrowing explícito
      "@typescript-eslint/no-non-null-assertion": "warn",
      // AT.81: baseline de código morto (import/variável sem uso) travado por
      // `scripts/check-unused-baseline.mjs` (npm run quality:unused). A regra
      // fica `off` aqui para o lint diário não inundar; o gate conta as
      // ocorrências via override e reprova qualquer aumento.
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/explicit-function-return-type": "off",
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/ban-ts-comment": "warn",
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      // jsx-a11y: keep as warnings (large pre-existing codebase)
      "jsx-a11y/click-events-have-key-events": "warn",
      "jsx-a11y/no-static-element-interactions": "warn",
      "jsx-a11y/no-noninteractive-element-interactions": "warn",
      "jsx-a11y/label-has-associated-control": "warn",
      "jsx-a11y/anchor-is-valid": "warn",
      "jsx-a11y/anchor-has-content": "warn",
      "jsx-a11y/heading-has-content": "warn",
      "jsx-a11y/no-autofocus": "warn",
      "jsx-a11y/interactive-supports-focus": "warn",
      "jsx-a11y/no-noninteractive-tabindex": "warn",
      "jsx-a11y/role-has-required-aria-props": "warn",
      "jsx-a11y/aria-props": "warn",
      // A.22.30: botão-ícone sem rótulo acessível passa despercebido hoje. Não
      // basta o default: a regra marcava `<td>`/`<th>` de tabelas (o conteúdo
      // de texto fica aninhado, fora do `depth` padrão) e enchia o lint de
      // falso positivo. `depth: 3` reconhece texto descendente e as células
      // saem da lista de controles.
      "jsx-a11y/control-has-associated-label": [
        "warn",
        {
          depth: 3,
          ignoreElements: ["audio", "canvas", "embed", "input", "textarea", "tr", "td", "th", "video"],
        },
      ],
    },
  },
  {
    files: ["src/lib/logger.ts"],
    rules: {
      "no-console": "off",
    },
  },
  {
    files: ["src/test/**", "tests/**", "**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "**/*.spec.tsx"],
    rules: {
      "no-console": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
  {
    // Supabase edge functions run on Deno: `console` is the standard logging
    // mechanism, payloads are loosely typed, and `Deno.env.get(...)!` is the
    // idiomatic pattern for required secrets validated at boot.
    files: ["supabase/functions/**/*.ts"],
    rules: {
      "no-console": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
  {
    // shadcn/ui primitives and React Context providers intentionally co-export
    // components alongside hooks/variants/context objects. This is the
    // library-recommended pattern and doesn't harm Fast Refresh in practice.
    files: [
      "src/components/ui/**/*.{ts,tsx}",
      "src/contexts/**/*.{ts,tsx}",
      "src/components/accessibility/AccessibilityProvider.tsx",
      "src/components/feedback/FeedbackProvider.tsx",
      "src/components/onboarding/**/*.tsx",
      "src/components/shortcuts/**/*.tsx",
      "src/components/voice/**/*.tsx",
      "src/components/alerts/AlertCard.tsx",
      "src/components/alerts/AlertJobCard.tsx",
      "src/components/activity/ActivityLog.tsx",
      "src/components/auth/PasswordStrengthIndicator.tsx",
      "src/components/feedback/CelebrationMoment.tsx",
      "src/components/mobile/SwipeActions.tsx",
      "src/components/navigation/FavoritesManager.tsx",
      "src/features/auth/hooks/**/*.{ts,tsx}",
      "src/features/admin/components/audit/HistoryPeriodFilter.tsx",
      "src/features/notifications/components/ToastWithUndo.tsx",
      "src/hooks/useNetworkStatus.tsx",
    ],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  ...fronteiras,
  ...tamanhoDasTelas,
);

