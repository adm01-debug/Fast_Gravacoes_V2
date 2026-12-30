import type { PackagingSettings } from './usePackagingSettings';
import type { PackagingSlaOverride } from './usePackagingSlaOverrides';

export type SlaScope = 'client+technique' | 'client' | 'technique' | 'global';

export interface ResolvedSla {
  settings: PackagingSettings;
  matched: PackagingSlaOverride | null;
  scope: SlaScope;
}

/**
 * Resolves the most-specific active SLA settings for a given job context.
 * Priority: client + technique > client > technique > global.
 *
 * N22: vivia dentro de usePackagingSlaOverrides.ts, duplicada inline em
 * computeSla -- e o import circular entre os dois hooks impedia reusar. Aqui
 * fica a unica implementacao; os dois lados importam daqui.
 */
export function resolveEffectiveSlaSettings(
  ctx: { technique_id?: string | null; client?: string | null },
  globalSettings: PackagingSettings,
  overrides: PackagingSlaOverride[] | undefined | null,
): ResolvedSla {
  if (!overrides || overrides.length === 0) {
    return { settings: globalSettings, matched: null, scope: 'global' };
  }
  const clientLc = ctx.client?.trim().toLowerCase() ?? null;
  const techId = ctx.technique_id ?? null;
  const active = overrides.filter((o) => o.is_active);

  const byClientAndTech = active.find(
    (o) => o.technique_id === techId && o.client && o.client.toLowerCase() === clientLc,
  );
  const byClient = !byClientAndTech
    ? active.find((o) => o.technique_id === null && o.client && o.client.toLowerCase() === clientLc)
    : null;
  const byTech = !byClientAndTech && !byClient
    ? active.find((o) => o.client === null && o.technique_id === techId)
    : null;

  const matched = byClientAndTech ?? byClient ?? byTech ?? null;
  if (!matched) return { settings: globalSettings, matched: null, scope: 'global' };

  const settings: PackagingSettings = {
    ...globalSettings,
    sla_triage_hours: matched.sla_triage_hours,
    sla_packaging_hours: matched.sla_packaging_hours,
    sla_total_hours: matched.sla_total_hours,
    warning_threshold_pct: matched.warning_threshold_pct,
  };
  const scope: SlaScope = byClientAndTech ? 'client+technique' : byClient ? 'client' : 'technique';
  return { settings, matched, scope };
}
