import { useEffect, useState } from "react";

/**
 * Indica se a aba do navegador está visível.
 *
 * Etapa 154 (A.19.17): painéis de monitoramento ficavam consultando o banco
 * a cada 30 s–5 min mesmo com a aba em segundo plano — num painel de parede
 * com várias abas abertas isso vira consulta ociosa. Quem faz polling com
 * `refetchInterval` usa este valor em `enabled`.
 *
 * Sem `document` (SSR/teste sem DOM) devolve `true`: nunca suprimir por falta
 * de informação.
 */
export function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState<boolean>(() =>
    typeof document === "undefined" ? true : document.visibilityState !== "hidden",
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onChange = () => setVisible(document.visibilityState !== "hidden");
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  return visible;
}
