import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { endpointDeSync } from "./syncEndpoints";
import { CalendarClock, Play, Trash2 } from "lucide-react";

/**
 * Agenda a sincronização com sistemas externos.
 *
 * O hub mostrava "Sincronização Automática — sync agendado" com o selo
 * "Em breve". Agora a tela grava a agenda e o job real no pg_cron
 * (migration INT-02), que chama a função de sync no horário escolhido.
 */

/**
 * Nomes gravados em `sync_agendamentos`. O legado `bitrix24` permanece no tipo
 * porque agendamentos antigos ainda são listados para remoção.
 */
type Integracao = "cadastros" | "erp" | "bitrix24";
type Horario = "15min" | "1hora" | "6horas" | "diario";

/**
 * `agendavel: false` = continua aparecendo na lista de agendamentos ja gravados
 * (para o dono rodar ou remover), mas nao se oferece mais para agendar de novo.
 */
const INTEGRACOES: { id: Integracao; nome: string; agendavel: boolean }[] = [
  // Desligado: o CRM/negócios agora é o módulo nativo `crm_negocios`.
  { id: "bitrix24", nome: "Bitrix24 (descontinuado)", agendavel: false },
  {
    id: "cadastros",
    nome: "Cadastros (Singu, Promo Gifts, DP)",
    agendavel: true,
  },
  // Nome legado do mesmo sync: antes de 20261217021000 a agenda "ERP API"
  // chamava `/erp-api?action=jobs`, que so devolvia a documentacao da API.
  { id: "erp", nome: "ERP API (espelho de cadastros)", agendavel: false },
];

const AGENDAVEIS = INTEGRACOES.filter((i) => i.agendavel);

const HORARIOS: { id: Horario; nome: string }[] = [
  { id: "15min", nome: "A cada 15 minutos" },
  { id: "1hora", nome: "A cada hora" },
  { id: "6horas", nome: "A cada 6 horas" },
  { id: "diario", nome: "Todo dia às 6h" },
];

interface Agendamento {
  id: string;
  integracao: Integracao;
  descricao_horario: string;
  ativo: boolean;
  ultima_execucao: string | null;
  ultimo_resultado: string | null;
}

const quando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR") : "Nunca rodou";

export function SyncSchedulePanel() {
  const queryClient = useQueryClient();
  const [integracao, setIntegracao] = React.useState<Integracao>("cadastros");
  const [horario, setHorario] = React.useState<Horario>("1hora");

  const agendaQuery = useQuery({
    queryKey: ["sync-agendamentos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sync_agendamentos")
        .select("id, integracao, descricao_horario, ativo, ultima_execucao, ultimo_resultado")
        .order("criado_em", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Agendamento[];
    },
    staleTime: 30_000,
  });

  const recarregar = () => queryClient.invalidateQueries({ queryKey: ["sync-agendamentos"] });

  const agendar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("agendar_sync", {
        p_integracao: integracao,
        p_horario: horario,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Sync agendado. Vai rodar sozinho no horário escolhido.");
      recarregar();
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "";
      toast.error(msg || "Não foi possível agendar o sync.");
    },
  });

  const remover = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("remover_agendamento_sync", { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Agendamento removido.");
      recarregar();
    },
    onError: () => toast.error("Não foi possível remover o agendamento."),
  });

  const rodarAgora = useMutation({
    mutationFn: async (id: Integracao) => {
      const fn = endpointDeSync(id);
      if (!fn) throw new Error("Integração desativada: o Bitrix24 foi substituído pelo CRM nativo.");
      const { error } = await supabase.functions.invoke(fn, { method: "POST", body: {} });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Sincronização disparada agora.");
      recarregar();
    },
    onError: (e: unknown) => {
      // `supabase.functions.invoke` devolve "Edge Function returned a non-2xx
      // status code" em qualquer 5xx: texto técnico, em inglês e sem causa. O
      // título fica em PT-BR e a mensagem crua vira detalhe, para diagnóstico.
      const msg = e instanceof Error ? e.message : "";
      toast.error("Não foi possível disparar a sincronização.", {
        description: msg || undefined,
      });
    },
  });

  const agenda = agendaQuery.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarClock className="h-4 w-4" /> Sincronização Automática
        </CardTitle>
        <CardDescription>
          Escolha de quanto em quanto tempo o sistema busca os dados sozinho.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <span className="text-sm font-medium">Sistema</span>
            <Select value={integracao} onValueChange={(v) => setIntegracao(v as Integracao)}>
              <SelectTrigger aria-label="Sistema a sincronizar">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AGENDAVEIS.map((i) => (
                  <SelectItem key={i.id} value={i.id}>{i.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <span className="text-sm font-medium">Frequência</span>
            <Select value={horario} onValueChange={(v) => setHorario(v as Horario)}>
              <SelectTrigger aria-label="Frequência da sincronização">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HORARIOS.map((h) => (
                  <SelectItem key={h.id} value={h.id}>{h.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => agendar.mutate()} disabled={agendar.isPending}>
            Agendar
          </Button>
        </div>

        {agenda.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nada agendado: a sincronização só acontece quando você aperta o botão.
          </p>
        ) : (
          <ul className="space-y-2">
            {agenda.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
              >
                <div>
                  <p className="font-medium text-sm">
                    {INTEGRACOES.find((i) => i.id === a.integracao)?.nome ?? a.integracao}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {a.descricao_horario}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Última vez: {quando(a.ultima_execucao)}
                    {a.ultimo_resultado ? ` — ${a.ultimo_resultado}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => rodarAgora.mutate(a.integracao)}
                    disabled={rodarAgora.isPending || !endpointDeSync(a.integracao)}
                    title={!endpointDeSync(a.integracao) ? "Integração desativada: use o CRM nativo" : undefined}
                  >
                    <Play className="h-3.5 w-3.5 mr-1.5" /> Rodar agora
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remover agendamento"
                    onClick={() => remover.mutate(a.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
