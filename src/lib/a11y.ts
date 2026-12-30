import type { KeyboardEvent } from "react";

/**
 * Helper for making a non-semantic element (div/span) keyboard-accessible when
 * used as a clickable target. Returns props that satisfy jsx-a11y rules
 * (click-events-have-key-events + no-static-element-interactions).
 *
 * Usage:
 *   <div {...clickableProps(handleClick)} className="...">...</div>
 */
export function clickableProps<T extends HTMLElement = HTMLDivElement>(
  onActivate: (event: KeyboardEvent<T> | React.MouseEvent<T>) => void,
  options: { role?: string; disabled?: boolean; label?: string } = {}
) {
  const { role = "button", disabled = false, label } = options;
  return {
    role,
    tabIndex: disabled ? -1 : 0,
    "aria-disabled": disabled || undefined,
    "aria-label": label,
    onClick: (e: React.MouseEvent<T>) => {
      if (disabled) return;
      onActivate(e);
    },
    onKeyDown: (e: KeyboardEvent<T>) => {
      if (disabled) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onActivate(e);
      }
    },
  } as const;
}

/**
 * A.18.115: forma falada para o leitor de tela.
 *
 * `OS 1023` é lido como "ó és mil e vinte e três"; `14:30` como "catorze
 * dois pontos trinta". O `aria-label` destes cartões passa a usar a forma
 * falada, mantendo o texto visual intacto.
 */
export function toSpoken(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const texto = String(value).trim();
  if (!texto) return "";

  // Horário `HH:MM` → "14 horas e 30 minutos".
  const horario = texto.match(/^(\d{1,2}):(\d{2})$/);
  if (horario) {
    const [, horas, minutos] = horario;
    if (minutos === "00") return `${horas} horas`;
    if (minutos === "30") return `${horas} e meia`;
    return `${horas} horas e ${minutos} minutos`;
  }

  // Número de OS sem separador: "2048" → "2 0 4 8" (dígito por dígito, que é
  // como o usuário confere a ordem de serviço). Demais números ficam como
  // estão, para não destrinchar quantidade, código de máquina ou data.
  if (/^\d{2,}$/.test(texto)) {
    return texto.split("").join(" ");
  }

  return texto;
}

/** Frase pronta para o `aria-label` do cartão de job. */
export function rotuloFaladoDoJob(job: { order_number?: string | number | null; client?: string | null }): string {
  const os = toSpoken(job.order_number);
  const cliente = (job.client ?? "").trim();
  return os ? `Abrir job OS ${os}${cliente ? ` de ${cliente}` : ""}` : `Abrir job${cliente ? ` de ${cliente}` : ""}`;
}