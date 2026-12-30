import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Send,
  Trash2,
  Webhook,
  XCircle,
} from "lucide-react";

/**
 * Cadastro e acompanhamento dos webhooks do cliente.
 *
 * Antes desta tela o hub mostrava "Webhooks — receba notificações em tempo
 * real" com o selo "Em breve" e nada para clicar. O disparo existe de verdade:
 * trigger em `jobs` enfileira, a função `webhook-dispatch` entrega e assina o
 * corpo com HMAC-SHA256 (migration INT-01).
 */

interface Endpoint {
  id: string;
  nome: string;
  url: string;
  eventos: string[];
  ativo: boolean;
  created_at: string;
}

interface Entrega {
  id: string;
  endpoint_id: string;
  evento: string;
  status: "pendente" | "tentando" | "entregue" | "falhou";
  tentativas: number;
  ultimo_erro: string | null;
  status_code: number | null;
  created_at: string;
}

const EVENTO_PADRAO = "job.status_changed";

const STATUS_ENTREGA: Record<Entrega["status"], { rotulo: string; classe: string; icone: React.ReactNode }> = {
  entregue: { rotulo: "Entregue", classe: "text-emerald-600", icone: <CheckCircle2 className="h-3.5 w-3.5" /> },
  tentando: { rotulo: "Tentando", classe: "text-amber-600", icone: <Clock className="h-3.5 w-3.5" /> },
  pendente: { rotulo: "Na fila", classe: "text-muted-foreground", icone: <Clock className="h-3.5 w-3.5" /> },
  falhou: { rotulo: "Falhou", classe: "text-destructive", icone: <XCircle className="h-3.5 w-3.5" /> },
};

export function WebhooksPanel() {
  const queryClient = useQueryClient();
  const [nome, setNome] = React.useState("");
  const [url, setUrl] = React.useState("");

  const endpointsQuery = useQuery({
    queryKey: ["webhook-endpoints"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("webhook_endpoints")
        .select("id, nome, url, eventos, ativo, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Endpoint[];
    },
    staleTime: 30_000,
  });

  const entregasQuery = useQuery({
    queryKey: ["webhook-deliveries"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("webhook_deliveries")
        .select("id, endpoint_id, evento, status, tentativas, ultimo_erro, status_code, created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as Entrega[];
    },
    staleTime: 15_000,
  });

  const recarregar = () => {
    queryClient.invalidateQueries({ queryKey: ["webhook-endpoints"] });
    queryClient.invalidateQueries({ queryKey: ["webhook-deliveries"] });
  };

  const criar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("webhook_endpoints").insert({
        nome: nome.trim(),
        url: url.trim(),
        eventos: [EVENTO_PADRAO],
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNome("");
      setUrl("");
      toast.success("Webhook cadastrado. O próximo evento será enviado para esse endereço.");
      recarregar();
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "";
      toast.error(msg || "Não foi possível cadastrar o webhook.");
    },
  });

  const alternar = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase.from("webhook_endpoints").update({ ativo }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: recarregar,
    onError: () => toast.error("Não foi possível alterar o webhook."),
  });

  const remover = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("webhook_endpoints").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Webhook removido.");
      recarregar();
    },
    onError: () => toast.error("Não foi possível remover o webhook."),
  });

  const testar = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("webhook-dispatch", { body: {} });
      if (error) throw error;
      return data as { entregas?: number; entregues?: number };
    },
    onSuccess: (d) => {
      const total = d?.entregas ?? 0;
      const ok = d?.entregues ?? 0;
      toast.success(
        total === 0
          ? "Nada na fila: nenhum evento aguardando envio agora."
          : `${ok} de ${total} entrega(s) feita(s). Veja o resultado abaixo.`,
      );
      recarregar();
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "";
      toast.error(msg || "Falha ao disparar a fila de webhooks.");
    },
  });

  const urlValida = (() => {
    const t = url.trim();
    if (!t) return false;
    try {
      return new URL(t).protocol === "https:";
    } catch {
      return false;
    }
  })();

  const endpoints = endpointsQuery.data ?? [];
  const entregas = entregasQuery.data ?? [];
  const falhasRecentes = entregas.filter((e) => e.status === "falhou").length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Webhook className="h-4 w-4" /> Webhooks
        </CardTitle>
        <CardDescription>
          Envie os eventos do sistema para um endereço seu (ERP, planilha, n8n)
          e acompanhe se estão chegando.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="webhook-nome">Nome</Label>
            <Input
              id="webhook-nome"
              value={nome}
              placeholder="ERP do cliente"
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="webhook-url">Endereço (https)</Label>
            <Input
              id="webhook-url"
              value={url}
              placeholder="https://exemplo.com/webhook"
              onChange={(e) => setUrl(e.target.value)}
            />
            {url.trim() !== "" && !urlValida && (
              <p className="text-xs text-destructive">Informe um endereço https válido.</p>
            )}
          </div>
          <Button
            onClick={() => criar.mutate()}
            disabled={!nome.trim() || !urlValida || criar.isPending}
          >
            Cadastrar
          </Button>
        </div>

        {endpoints.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum webhook cadastrado ainda.
          </p>
        ) : (
          <ul className="space-y-2">
            {endpoints.map((ep) => {
              const ultima = entregas.find((d) => d.endpoint_id === ep.id);
              return (
                <li
                  key={ep.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm">{ep.nome}</p>
                    <p className="text-xs text-muted-foreground truncate">{ep.url}</p>
                    {ultima && (
                      <p className={`text-xs flex items-center gap-1 mt-1 ${STATUS_ENTREGA[ultima.status].classe}`}>
                        {STATUS_ENTREGA[ultima.status].icone}
                        Última: {STATUS_ENTREGA[ultima.status].rotulo}
                        {ultima.status_code ? ` (HTTP ${ultima.status_code})` : ""}
                        {ultima.ultimo_erro ? ` — ${ultima.ultimo_erro}` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={ep.ativo}
                      aria-label={`Ativar ${ep.nome}`}
                      onCheckedChange={(ativo) => alternar.mutate({ id: ep.id, ativo })}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover ${ep.nome}`}
                      onClick={() => remover.mutate(ep.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => testar.mutate()}
            disabled={testar.isPending}
          >
            <Send className="h-3.5 w-3.5 mr-1.5" />
            Enviar pendentes agora
          </Button>
          {falhasRecentes > 0 && (
            <Badge variant="outline" className="gap-1 text-destructive">
              <AlertTriangle className="h-3 w-3" />
              {falhasRecentes} entrega(s) com falha
            </Badge>
          )}
          <span className="text-xs text-muted-foreground">
            Todo envio vai assinado em <code>X-Fast-Signature</code> (sha256) para o
            destinatário conferir a origem.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
