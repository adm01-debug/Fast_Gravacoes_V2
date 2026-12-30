import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as RouteSkeletons from './RouteSkeletons';

const ESPERADOS = [
  'DesignSystemSkeleton',
  'PublicTrackingSkeleton',
  'HomeDashboardSkeleton',
  'PendingQueueSkeleton',
  'AlertsDashboardSkeleton',
  'PackagingDashboardSkeleton',
  'PackagingKioskSkeleton',
  'KPIDashboardSkeleton',
  'OEEDashboardSkeleton',
  'SPCDashboardSkeleton',
  'ExecutiveDashboardSkeleton',
  'BIDashboardSkeleton',
  'ReportBuilderSkeleton',
  'ABCCostingDashboardSkeleton',
  'TPMDashboardSkeleton',
  'ManutencaoAutonomaSkeleton',
  'MLPredictionsSkeleton',
  'DigitalTwinSkeleton',
  'OperatorViewSkeleton',
  'OperatorsPageSkeleton',
  'OperatorProductivitySkeleton',
  'MachinesPageSkeleton',
  'EnergyDashboardSkeleton',
  'InventoryPageSkeleton',
  'ScannerPageSkeleton',
  'ShiftHandoverSkeleton',
  'GamificationSkeleton',
  'NotificationsPageSkeleton',
  'SecurityDashboardSkeleton',
  'AuditTrailSkeleton',
  'MasterAPISkeleton',
  'AdminTelemetriaSkeleton',
  'SystemMonitoringSkeleton',
  'SystemStatusSkeleton',
  'SimulationSkeleton',
  'KioskPageSkeleton',
] as const;

const GENERICOS = ['KPIPageSkeleton', 'DashboardPageSkeleton', 'ListPageSkeleton'];

describe('Esqueletos com a forma de cada tela (A.18.57)', () => {
  it.each(ESPERADOS)('%s renderiza blocos de carregamento', (nome) => {
    const Skeleton = (RouteSkeletons as Record<string, unknown>)[nome] as React.ComponentType;
    expect(Skeleton).toBeTypeOf('object');
    const { container } = render(<Skeleton />);
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });

  it('nenhuma rota de AppRoutes usa esqueleto genérico', () => {
    const fonte = readFileSync(resolve(process.cwd(), 'src/routes/AppRoutes.tsx'), 'utf-8');
    for (const generico of GENERICOS) {
      expect(fonte).not.toContain(`<${generico} />`);
    }
    for (const nome of ESPERADOS) {
      expect(fonte).toContain(`<${nome} />`);
    }
  });

  it('o esqueleto de fila mostra os cartoes da grade de pendencias', () => {
    const { container } = render(<RouteSkeletons.PendingQueueSkeleton />);
    expect(container.querySelector('.lg\\:grid-cols-5')).not.toBeNull();
  });

  it('o esqueleto de OEE mostra malha de graficos', () => {
    const { container } = render(<RouteSkeletons.OEEDashboardSkeleton />);
    expect(container.querySelectorAll('.grid-cols-1.lg\\:grid-cols-2').length).toBeGreaterThan(0);
    expect(screen).toBeTruthy();
  });
});