import { readdirSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import jsxA11y from "eslint-plugin-jsx-a11y";

// Catraca de `no-restricted-syntax`. A regra só aceita UMA configuração por
// arquivo (a última vence e apaga as anteriores), então todo seletor novo entra
// aqui, com a lista dos arquivos já limpos, e a união é montada abaixo.
const CATRACAS = [
  {
    // A.20.135: `select('*')` traz coluna que ninguém lê e esconde a dependência.
    selector: "CallExpression[callee.property.name='select'][arguments.0.value='*']",
    message: "Liste as colunas em vez de select('*').",
    files: [
      "src/features/analytics/hooks/useExecutiveDashboard.ts",
      "src/features/inventory/services/traceabilityService.ts",
      "src/features/maintenance/hooks/useTPMData.ts",
      "src/features/production/services/machinesService.ts",
      "src/features/production/services/operatorsService.ts",
      "src/hooks/abc/useABCData.ts",
      "src/hooks/technical-sheets/useTechnicalSheetsQueries.ts",
      "src/hooks/useGamification.ts",
    ],
  },
  {
    // AT.80: `const { data } = await supabase...` sem `error` transforma falha em "vazio".
    selector:
      "VariableDeclarator:has(AwaitExpression Identifier[name='supabase']) > ObjectPattern:has(Property[key.name='data']):not(:has(Property[key.name='error']))",
    message: "Leia também o `error` (ou use unwrap de @/lib/unwrap).",
    files: [
      "src/components/operator/PreProductionChecklist.tsx",
      "src/hooks/shift-handover/useShiftHandoverQueries.ts",
      "src/hooks/technical-sheets/useTechnicalSheetsQueries.ts",
      "src/hooks/useGamification.ts",
    ],
  },
];

const seletoresPorArquivo = new Map();
for (const { selector, message, files } of CATRACAS) {
  for (const file of files) {
    const seletores = seletoresPorArquivo.get(file) ?? [];
    seletoresPorArquivo.set(file, [...seletores, { selector, message }]);
  }
}
const catracas = [...seletoresPorArquivo].map(([file, seletores]) => ({
  files: [file],
  rules: { "no-restricted-syntax": ["error", ...seletores] },
}));

// A.22.72 / A.22b.29 / A.22b.30 / A.18b.97 — fronteiras entre features e camadas.
// `no-restricted-imports` tem um dono só: este bloco. Em flat config o último bloco que casa com o
// arquivo substitui as opções da regra, por isso cada bloco repete a lista completa do que vale
// para aqueles arquivos.
const FEATURES = readdirSync(new URL("./src/features", import.meta.url), { withFileTypes: true })
  .filter((item) => item.isDirectory())
  .map((item) => item.name);

// Features fechadas: fora delas, só o barril `@/features/<nome>` (vale também nos testes).
const FEATURES_FECHADAS = ["inventory", "crm"];
const fechadas = (dona) =>
  FEATURES_FECHADAS.filter((f) => f !== dona).map((f) => ({
    group: [`**/features/${f}/*`],
    message: `Importe de @/features/${f}.`,
  }));

const semTelas = {
  regex: "^@/pages(/|$)",
  message: "Componentes, hooks e features não importam telas de src/pages.",
};
const uiSemDominio = {
  regex: "^@/(features|pages)(/|$)",
  message: "src/components/ui é primitivo visual: não importa features nem telas.",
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

const regraDeImports = (files, patterns, ignores = []) => ({
  files,
  ignores,
  rules: { "no-restricted-imports": ["error", { patterns }] },
});
// As demais fronteiras não valem em testes; estes ficam só com as features fechadas.
const restringirImports = (files, patterns, dona) =>
  regraDeImports(files, [...patterns, ...fechadas(dona)], ["**/*.{test,spec}.{ts,tsx}", "src/test/**"]);

const fronteiras = [
  regraDeImports(["src/**/*.{ts,tsx}", "tests/**/*.{ts,tsx}"], fechadas()),
  ...FEATURES_FECHADAS.map((f) => regraDeImports([`src/features/${f}/**/*.{ts,tsx}`], fechadas(f))),
  restringirImports(["src/{components,hooks}/**/*.{ts,tsx}"], [semTelas]),
  restringirImports(["src/components/ui/**/*.{ts,tsx}"], [uiSemDominio]),
  ...FEATURES.flatMap((feature) => {
    const proprias = [semProprioBarrel(feature), semTelas];
    const baseline = (BASELINE_ENTRE_FEATURES[feature] ?? []).map((arquivo) => `src/features/${feature}/${arquivo}`);
    return [
      restringirImports(
        [`src/features/${feature}/**/*.{ts,tsx}`],
        [semInteriorDeOutraFeature(feature), ...proprias],
        feature,
      ),
      ...(baseline.length ? [restringirImports(baseline, proprias, feature)] : []),
    ];
  }),
];

// ADR 0003: nestas tabelas, `.select()` sem teto é cortado no max-rows do
// PostgREST sem erro nenhum, e o número da tela sai errado calado.
const TABELAS_COM_TETO = new Set(["jobs", "maintenance_records", "audit_log", "inventory_items"]);
const METODOS_COM_TETO = new Set(["range", "limit", "single", "maybeSingle"]);

/** Métodos encadeados a partir de `no`: `no.a(x).b(y)` devolve a(x) e b(y). */
function encadeados(no) {
  const chamadas = [];
  let atual = no;
  while (atual.parent) {
    const pai = atual.parent;
    if (pai.type === "TSAsExpression" || pai.type === "TSNonNullExpression") {
      atual = pai;
    } else if (pai.type === "MemberExpression" && pai.object === atual && pai.parent.type === "CallExpression") {
      chamadas.push({ nome: pai.property.name, args: pai.parent.arguments });
      atual = pai.parent;
    } else {
      break;
    }
  }
  return { chamadas, fim: atual };
}

/** `range`/`limit`/`single` ou filtro por id (a própria linha ou o registro pai). */
function limita({ nome, args }) {
  if (METODOS_COM_TETO.has(nome)) return true;
  return (nome === "eq" || nome === "in") && /(^|_)id$/.test(String(args[0]?.value ?? ""));
}

/** Uso dentro de `if`/`switch`/ternário não garante teto em todo caminho. */
function condicional(no) {
  for (let atual = no; atual.parent; atual = atual.parent) {
    if (/^(IfStatement|SwitchCase|ConditionalExpression|LogicalExpression)$/.test(atual.parent.type)) return true;
    if (/Function/.test(atual.parent.type)) return false;
  }
  return false;
}

/** Identificador que recebe a expressão (`const q = …` ou `q = …`), se houver. */
function destinoDe(expressao) {
  const pai = expressao.parent;
  const alvo =
    pai.type === "VariableDeclarator" ? pai.id : pai.type === "AssignmentExpression" ? pai.left : null;
  return alvo?.type === "Identifier" ? alvo : null;
}

/** A consulta guardada em variável (ou em outra derivada dela) recebe o teto depois? */
function limitadaDepois(context, destino, visitadas = new Set()) {
  let escopo = destino ? context.sourceCode.getScope(destino) : null;
  while (escopo && !escopo.set.has(destino.name)) escopo = escopo.upper;
  const variavel = escopo?.set.get(destino.name);
  if (!variavel || visitadas.has(variavel)) return false;
  visitadas.add(variavel);
  return variavel.references.some(({ identifier }) => {
    if (condicional(identifier)) return false;
    const { chamadas, fim } = encadeados(identifier);
    return chamadas.some(limita) || limitadaDepois(context, destinoDe(fim), visitadas);
  });
}

const selectComTeto = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      semTeto:
        "select em '{{tabela}}' sem teto: use fetchAllRows (.order + .range), .limit, .single, head:true ou filtro por id (ADR 0003).",
    },
  },
  create(context) {
    return {
      "CallExpression[callee.property.name='select']"(no) {
        const origem = no.callee.object;
        if (origem.type !== "CallExpression" || origem.callee.property?.name !== "from") return;
        const tabela = origem.arguments[0]?.value;
        if (!TABELAS_COM_TETO.has(tabela)) return;

        const soContagem = no.arguments[1]?.properties?.some((p) => p.key?.name === "head" && p.value.value === true);
        const { chamadas, fim } = encadeados(no);
        if (soContagem || chamadas.some(limita) || limitadaDepois(context, destinoDe(fim))) return;

        context.report({ node: no, messageId: "semTeto", data: { tabela } });
      },
    };
  },
};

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
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/test/**",
      "**/*.{test,spec}.{ts,tsx}",
      // Exceções: arquivos em trabalho de outra PR; tirar daqui ao corrigir.
      "src/components/digital-twin/FactoryFloorMap.tsx", // #1255, #1071
      "src/features/admin/hooks/useDataExport.ts", // ramo fix-auditoria-servidor
      "src/features/production/hooks/useOEE.ts", // #1204, #1247, #1250
    ],
    plugins: { local: { rules: { "select-com-teto": selectComTeto } } },
    rules: { "local/select-com-teto": "error" },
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
  ...catracas,
);

