import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Database, RefreshCw, Search, ExternalLink } from "lucide-react";

/**
 * Cadastros que NÃO pertencem a este sistema.
 *
 * Cliente, fornecedor, transportadora, produto/personalização e colaborador
 * têm a fonte em outro sistema (Singu V2, Promo Gifts V4, Departamento
 * Pessoal V3). O Fast_Gravacoes_V2 guarda só um espelho somente leitura — um
 * cadastro editável aqui criaria duas verdades sobre o mesmo fornecedor.
 * Alteração se faz na origem; o sync traz de volta (migration G20).
 */

export type OrigemCadastro =
  | "singu_empresas"
  | "singu_contatos"
  | "promo_produtos"
  | "dp_colaboradores";

const ORIGENS: {
  id: OrigemCadastro;
  nome: string;
  fonte: string;
  papel?: string;
}[] = [
  { id: "singu_empresas", nome: "Clientes, fornecedores e transportadoras", fonte: "Singu V2" },
  { id: "singu_contatos", nome: "Contatos das empresas", fonte: "Singu V2" },
  { id: "promo_produtos", nome: "Produtos e personalizações", fonte: "Promo Gifts V4" },
  { id: "dp_colaboradores", nome: "Colaboradores da Promo Brindes", fonte: "Departamento Pessoal V3" },
];

interface RegistroEspelho {
  id: string;
  nome: string | null;
  documento: string | null;
  papeis: string[];
  atualizado_em: string | null;
}

const dataCurta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR") : "—";

export function CadastrosEspelhoPanel() {
  const queryClient = useQueryClient();
  const [origem, setOrigem] = React.useState<OrigemCadastro>("singu_empresas");
  const [termo, setTermo] = React.useState("");

  const lista = useQuery({
    queryKey: ["cadastros-espelho", origem, termo],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("buscar_cadastro_espelho", {
        p_origem: origem,
        p_termo: termo || null,
        p_limite: 100,
      });
      if (error) throw error;
      return (data ?? []) as RegistroEspelho[];
    },
    staleTime: 60_000,
  });

  const sincronizar = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("erp-api/cadastros/snapshot", {
        method: "POST",
        body: {},
      });
      if (error) throw error;
      return data as { resultados?: Record<string, { gravados: number; erro?: string }> };
    },
    onSuccess: (data) => {
      const partes = Object.entries(data.resultados ?? {});
      const ok = partes.filter(([, r]) => !r.erro).reduce((s, [, r]) => s + r.gravados, 0);
      const falhas = partes.filter(([, r]) => r.erro);
      if (falhas.length > 0) {
        toast.warning(
          `Espelho atualizado com ${ok} registro(s). ${falhas.length} origem(ns) não responderam: ` +
            falhas.map(([o]) => o).join(", "),
        );
      } else {
        toast.success(`Espelho atualizado — ${ok} registro(s).`);
      }
      queryClient.invalidateQueries({ queryKey: ["cadastros-espelho"] });
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "";
      toast.error(msg || "Não foi possível atualizar o espelho agora.");
    },
  });

  const origemAtual = ORIGENS.find((o) => o.id === origem);
  const registros = lista.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Database className="h-4 w-4" /> Cadastros espelhados
        </CardTitle>
        <CardDescription>
          Cliente, fornecedor, transportadora, produto e colaborador são cadastrados no sistema de
          origem — aqui só aparece a cópia atualizada. Para alterar, mude lá e sincronize.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {ORIGENS.map((o) => (
            <Button
              key={o.id}
              type="button"
              size="sm"
              variant={origem === o.id ? "default" : "outline"}
              onClick={() => setOrigem(o.id)}
            >
              {o.nome}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Buscar por nome ou documento"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              aria-label="Buscar cadastro espelhado"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => sincronizar.mutate()}
            disabled={sincronizar.isPending}
          >
            <RefreshCw className={sincronizar.isPending ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            Sincronizar com {origemAtual?.fonte}
          </Button>
        </div>

        {lista.isError ? (
          <p className="text-sm text-destructive">
            Não foi possível ler o espelho agora. O cadastro oficial continua no {origemAtual?.fonte}.
          </p>
        ) : lista.isLoading ? (
          <Skeleton className="h-28 w-full" />
        ) : registros.length === 0 ? (
          <EmptyState
            icon={<Database className="h-8 w-8" />}
            title="Nada espelhado ainda"
            description={`Clique em "Sincronizar com ${origemAtual?.fonte}" para trazer os cadastros.`}
          />
        ) : (
          <div className="divide-y rounded-md border">
            {registros.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                <span className="font-medium">{r.nome ?? "(sem nome)"}</span>
                {r.documento && (
                  <span className="text-xs text-muted-foreground">{r.documento}</span>
                )}
                {r.papeis.map((p) => (
                  <Badge key={p} variant="secondary" className="text-[10px] uppercase">
                    {p}
                  </Badge>
                ))}
                <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                  <ExternalLink className="h-3 w-3" />
                  {origemAtual?.fonte} · {dataCurta(r.atualizado_em)}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}