interface FlowStep {
  title: string;
}

/**
 * Rótulo da etapa atual para o breadcrumb: "Nova OS · Etapa 2/3 — Agendamento".
 * Devolve null quando a etapa não existe, para o breadcrumb cair no nome da rota.
 */
export function flowStepLabel(
  steps: ReadonlyArray<FlowStep>,
  step: number,
  flowName = 'Nova OS',
): string | null {
  const current = steps[step];
  if (!current) return null;
  return `${flowName} · Etapa ${step + 1}/${steps.length} — ${current.title}`;
}
