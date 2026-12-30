import { memo } from 'react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CardSkeleton,
  ChartSkeleton,
  FormSkeleton,
  HeaderSkeleton,
<<<<<<< HEAD
=======
  KanbanSkeleton,
>>>>>>> 71f8fb7006 (feat(loading): esqueletos com a forma de cada tela em todas as rotas (A.18.57))
  ListSkeleton,
  PageSkeleton,
  StatsCardSkeleton,
  TableSkeleton,
  TimelineSkeleton,
} from './SkeletonLibrary';

type TipoGrafico = 'bar' | 'line' | 'pie';

const LinhaStats = memo(({ n, cols = 'grid-cols-2 md:grid-cols-4' }: { n: number; cols?: string }) => (
  <div className={cn('grid gap-4', cols)}>
    {Array.from({ length: n }).map((_, i) => <StatsCardSkeleton key={i} />)}
  </div>
));

const Abas = memo(({ n = 4 }: { n?: number }) => (
  <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-muted/50 w-fit">
    {Array.from({ length: n }).map((_, i) => <Skeleton key={i} className="h-9 w-28 rounded-lg" />)}
  </div>
));

const Filtros = memo(({ campos = 2 }: { campos?: number }) => (
  <div className="flex flex-wrap items-center gap-2">
    {Array.from({ length: campos }).map((_, i) => <Skeleton key={i} className="h-10 w-36 rounded-lg" />)}
    <Skeleton className="h-10 w-24 rounded-lg" />
  </div>
));

const CardGrafico = memo(({ tipo = 'bar', className }: { tipo?: TipoGrafico; className?: string }) => (
  <CardSkeleton hasHeader lines={0} className={className}>
    <ChartSkeleton type={tipo} />
  </CardSkeleton>
));

const GradeCards = memo(({ n, cols = 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3', linhas = 2, className }: { n: number; cols?: string; linhas?: number; className?: string }) => (
  <div className={cn('grid gap-4', cols, className)}>
    {Array.from({ length: n }).map((_, i) => <CardSkeleton key={i} hasHeader lines={linhas} />)}
  </div>
));

/** A.18.57: galeria de componentes (swatches, botoes, formularios). */
export const DesignSystemSkeleton = memo(() => (
  <PageSkeleton>
    <div className="space-y-3 mb-6">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
    </div>
    <Abas n={8} />
    <div className="grid gap-4 md:grid-cols-2 mt-6">
      <GradeCards n={6} cols="grid-cols-2" linhas={1} />
      <CardSkeleton hasHeader lines={0}><FormSkeleton fields={4} /></CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: acompanhamento publico de pedido — codigo, status e linha do tempo. */
export const PublicTrackingSkeleton = memo(() => (
  <PageSkeleton>
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-12 w-12 rounded-xl" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-48" />
      </div>
      <CardSkeleton hasHeader lines={0}>
        <Skeleton className="h-12 w-full rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2">
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}
          </div>
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
          </div>
        </div>
      </CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: painel inicial — dois blocos de indicadores, abas e grafico com lista lateral. */
export const HomeDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={4} />
      <LinhaStats n={4} />
      <Abas n={4} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8"><CardGrafico tipo="line" /></div>
        <div className="lg:col-span-4"><CardSkeleton hasHeader><ListSkeleton items={4} hasAvatar /></CardSkeleton></div>
      </div>
      <GradeCards n={3} />
    </div>
  </PageSkeleton>
));

/** A.18.57: fila de pendencias — indicadores, filtros e grade de cartoes. */
export const PendingQueueSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={4} />
      <Filtros campos={4} />
      <GradeCards n={10} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-5" linhas={2} />
    </div>
  </PageSkeleton>
));

/** A.18.57: alertas — filtros e grade de cartoes de alerta. */
export const AlertsDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={2} />
      <GradeCards n={6} cols="grid-cols-1 lg:grid-cols-2" linhas={3} />
    </div>
  </PageSkeleton>
));

/** A.18.57: embalagem — abas de etapas e painel em tres colunas. */
export const PackagingDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-1 p-1 rounded-xl bg-muted/50">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9 rounded-lg" />)}
      </div>
      <LinhaStats n={3} cols="grid-cols-1 md:grid-cols-3" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2"><CardSkeleton hasHeader><ListSkeleton items={5} hasAction /></CardSkeleton></div>
        <CardSkeleton hasHeader lines={4} />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: quiosque de embalagem — estacoes em grade com acao grande. */
export const PackagingKioskSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <li key={i}>
          <CardSkeleton hasHeader lines={0}>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          </CardSkeleton>
        </li>
      ))}
    </ul>
  </PageSkeleton>
));

/** A.18.57: painel de KPIs — indicadores, abas por metrica e graficos. */
export const KPIDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={2} />
      <LinhaStats n={4} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1 p-1 rounded-xl bg-muted/50">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-9 rounded-lg" />)}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <CardGrafico tipo="bar" />
        <CardGrafico tipo="line" />
      </div>
      <TableSkeleton rows={5} columns={5} />
    </div>
  </PageSkeleton>
));

/** A.18.57: OEE — filtros, quatro indicadores, abas e malha de graficos. */
export const OEEDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={3} />
      <LinhaStats n={4} />
      <Abas n={5} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardGrafico tipo="line" />
        <CardGrafico tipo="bar" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CardGrafico tipo="pie" />
        <CardGrafico tipo="bar" />
        <CardGrafico tipo="line" />
      </div>
      <LinhaStats n={4} />
    </div>
  </PageSkeleton>
));

/** A.18.57: CEP — cartas de controle, resumo e tabelas de amostras/alertas. */
export const SPCDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={4} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2"><CardGrafico tipo="line" /></div>
        <CardSkeleton hasHeader><ListSkeleton items={4} hasAction /></CardSkeleton>
      </div>
      <LinhaStats n={4} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <TableSkeleton rows={6} columns={5} />
        <TableSkeleton rows={4} columns={4} />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: painel executivo — filtros de periodo, indicadores e graficos. */
export const ExecutiveDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={4} />
      <LinhaStats n={4} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardGrafico tipo="line" />
        <CardGrafico tipo="bar" />
      </div>
      <CardSkeleton hasHeader><ListSkeleton items={5} hasAction /></CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: BI — indicadores, graficos e tabela de detalhamento. */
export const BIDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={2} />
      <LinhaStats n={4} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardGrafico tipo="line" />
        <CardGrafico tipo="bar" />
      </div>
      <TableSkeleton rows={7} columns={6} />
    </div>
  </PageSkeleton>
));

/** A.18.57: montador de relatorios — campos a esquerda, previa e tabela a direita. */
export const ReportBuilderSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
      <CardSkeleton hasHeader lines={0}><FormSkeleton fields={6} /></CardSkeleton>
      <div className="lg:col-span-3 space-y-6">
        <CardGrafico tipo="bar" />
        <TableSkeleton rows={6} columns={5} />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: custeio ABC — indicadores, abas e rateio por centro. */
export const ABCCostingDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={4} />
      <Abas n={3} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2"><CardGrafico tipo="pie" /></div>
        <CardSkeleton hasHeader><ListSkeleton items={5} hasAction /></CardSkeleton>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TableSkeleton rows={5} columns={4} />
        <TableSkeleton rows={5} columns={4} />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: TPM — cinco indicadores, abas de pilares e paineis em grade. */
export const TPMDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={5} cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-5" />
      <Abas n={5} />
      <GradeCards n={3} />
      <LinhaStats n={4} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardGrafico tipo="bar" />
        <CardGrafico tipo="pie" />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: manutencao autonoma — lista de rotinas do operador. */
export const ManutencaoAutonomaSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={2} />
      <GradeCards n={6} cols="grid-cols-1 lg:grid-cols-2" linhas={3} />
    </div>
  </PageSkeleton>
));

/** A.18.57: previsoes de ML — indicadores, abas e cartoes de modelos. */
export const MLPredictionsSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={2} />
      <LinhaStats n={5} cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-5" />
      <Abas n={4} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CardGrafico tipo="line" />
        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} hasHeader lines={2} />)}
        </div>
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: gemeo digital — planta em destaque e painel lateral de estado. */
export const DigitalTwinSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
      <div className="lg:col-span-3 space-y-6">
        <CardGrafico tipo="line" />
        <LinhaStats n={3} cols="grid-cols-1 md:grid-cols-3" />
      </div>
      <CardSkeleton hasHeader><ListSkeleton items={5} hasAvatar /></CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: visao do operador — tarefas em destaque e graficos de produtividade. */
export const OperatorViewSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={2} cols="grid-cols-1 md:grid-cols-2" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CardGrafico tipo="bar" />
        <CardGrafico tipo="line" />
      </div>
      <GradeCards n={3} />
    </div>
  </PageSkeleton>
));

/** A.18.57: operadores — abas e cartoes de operador. */
export const OperatorsPageSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Abas n={3} />
      <GradeCards n={6} cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" linhas={3} />
    </div>
  </PageSkeleton>
));

/** A.18.57: produtividade — indicadores, abas, ranking e graficos. */
export const OperatorProductivitySkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={2} />
      <LinhaStats n={4} />
      <Abas n={3} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CardSkeleton hasHeader><ListSkeleton items={5} hasAvatar hasAction /></CardSkeleton>
        <div className="lg:col-span-2"><CardGrafico tipo="bar" /></div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardGrafico tipo="line" />
        <CardGrafico tipo="bar" />
      </div>
      <GradeCards n={3} />
    </div>
  </PageSkeleton>
));

/** A.18.57: maquinas — indicadores, abas e lista de equipamentos. */
export const MachinesPageSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={3} cols="grid-cols-1 md:grid-cols-3" />
      <Abas n={2} />
      <CardSkeleton hasHeader><ListSkeleton items={6} hasAvatar hasAction /></CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: energia — indicadores, medidores e graficos de consumo. */
export const EnergyDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={3} />
      <LinhaStats n={4} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <CardGrafico tipo="pie" />
        <CardGrafico tipo="bar" />
        <CardGrafico tipo="line" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <CardSkeleton hasHeader lines={3} />
        <CardSkeleton hasHeader lines={3} />
        <CardSkeleton hasHeader lines={3} />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: estoque — abas, filtros, grade de itens e resumo lateral. */
export const InventoryPageSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Abas n={4} />
      <Filtros campos={2} />
      <GradeCards n={6} cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" linhas={3} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CardSkeleton hasHeader lines={3} />
        <CardSkeleton hasHeader lines={3} />
        <CardSkeleton hasHeader lines={3} />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: leitor de QR — abas e area da camera. */
export const ScannerPageSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="mx-auto max-w-xl space-y-6">
      <div className="grid w-full grid-cols-3 gap-1 p-1 rounded-xl bg-muted/50">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-9 rounded-lg" />)}
      </div>
      <div className="mx-auto aspect-square w-full max-w-sm rounded-2xl">
        <Skeleton className="h-full w-full rounded-2xl" />
      </div>
      <CardSkeleton hasHeader><ListSkeleton items={3} hasAction /></CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: passagem de turno — indicadores, abas e cartoes de registro. */
export const ShiftHandoverSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={4} />
      <Abas n={3} />
      <GradeCards n={9} cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" linhas={3} />
    </div>
  </PageSkeleton>
));

/** A.18.57: gamificacao — podio, abas, medalhas e ranking. */
export const GamificationSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <GradeCards n={3} cols="grid-cols-1 lg:grid-cols-3" linhas={3} />
      <Abas n={3} />
      <GradeCards n={6} cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" linhas={2} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2"><CardSkeleton hasHeader><ListSkeleton items={6} hasAvatar hasAction /></CardSkeleton></div>
        <CardSkeleton hasHeader lines={4} />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: notificacoes — resumo, filtros por tipo e lista. */
export const NotificationsPageSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={3} cols="grid-cols-1 md:grid-cols-3" />
      <Filtros campos={2} />
      <div className="grid w-full grid-cols-3 sm:grid-cols-6 gap-1 p-1 rounded-xl bg-muted/50">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9 rounded-lg" />)}
      </div>
      <CardSkeleton hasHeader><ListSkeleton items={6} hasAvatar hasAction /></CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: seguranca — cinco indicadores, abas e paineis em duas colunas. */
export const SecurityDashboardSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={5} cols="grid-cols-2 md:grid-cols-5" />
      <Abas n={5} />
      <GradeCards n={6} cols="grid-cols-1 md:grid-cols-2" linhas={3} />
    </div>
  </PageSkeleton>
));

/** A.18.57: trilha de auditoria — filtros, resumo e registro com linha do tempo. */
export const AuditTrailSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Abas n={4} />
      <Filtros campos={3} />
      <LinhaStats n={3} cols="grid-cols-1 md:grid-cols-3" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2"><TableSkeleton rows={8} columns={5} /></div>
        <TimelineSkeleton rows={6} />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: chaves de API — cartoes de acesso, abas e endpoints. */
export const MasterAPISkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <GradeCards n={4} cols="grid-cols-1 md:grid-cols-2" linhas={2} />
      <Abas n={2} />
      <TableSkeleton rows={6} columns={4} />
    </div>
  </PageSkeleton>
));

/** A.18.57: telemetria — abas, indicadores, cartoes e graficos. */
export const AdminTelemetriaSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Abas n={4} />
      <LinhaStats n={4} />
      <GradeCards n={3} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <CardGrafico tipo="line" />
        <CardGrafico tipo="bar" />
      </div>
    </div>
  </PageSkeleton>
));

/** A.18.57: monitoramento — indicadores de servico, grafico, abas e grade de rotinas. */
export const SystemMonitoringSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <LinhaStats n={5} cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-5" />
      <CardGrafico tipo="line" />
      <Abas n={2} />
      <GradeCards n={4} cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-4" linhas={2} />
      <CardSkeleton hasHeader><ListSkeleton items={5} hasAvatar hasAction /></CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: status do sistema — banner geral, servicos e disponibilidade. */
export const SystemStatusSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <CardSkeleton hasHeader lines={0}>
        <Skeleton className="h-10 w-48 rounded-full" />
      </CardSkeleton>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} hasHeader lines={2} />)}
      </div>
      <LinhaStats n={4} />
    </div>
  </PageSkeleton>
));

/** A.18.57: simulacao — controles de cenario e graficos de resultado. */
export const SimulationSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <Filtros campos={3} />
      <LinhaStats n={4} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardGrafico tipo="line" />
        <CardGrafico tipo="bar" />
      </div>
      <CardSkeleton hasHeader><ListSkeleton items={4} hasAction /></CardSkeleton>
    </div>
  </PageSkeleton>
));

/** A.18.57: quiosque — estacoes em cartoes grandes e barra de acoes. */
export const KioskPageSkeleton = memo(() => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div className="space-y-6">
      <GradeCards n={6} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" linhas={3} />
      <div className="flex gap-2">
        <Skeleton className="h-11 w-40 rounded-lg" />
        <Skeleton className="h-11 w-32 rounded-lg" />
      </div>
    </div>
  </PageSkeleton>
));