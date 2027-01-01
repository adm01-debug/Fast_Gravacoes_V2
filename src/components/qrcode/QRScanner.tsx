import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { logger } from "@/lib/logger";
import {
  Camera,
  CameraOff,
  Play,
  Pause,
  CheckCircle2,
  Loader2,
  QrCode,
  ExternalLink,
  Boxes,
  AlertTriangle,
  UserCheck
} from "lucide-react";
import { useScanFeedback } from "@/hooks/use-scan-feedback";
import { useOperationGuard } from '@/hooks/use-operation-guard';
import { format } from 'date-fns';
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/features/auth";
import { useOfflineSyncContext } from "@/contexts/OfflineSyncContext";
import { parseQrPayload } from "./qrPayload";
import { scannerJobLink } from "./scanner-links";

interface ScannedJob {
  id: string;
  order_number: string;
  product: string;
  client: string;
  status: string;
  technique_id: string;
  quantity: number;
  produced_quantity: number | null;
}

// A.6.32 — a etiqueta de estoque (`{type:'inventory'}`, gerada por
// QRLabelModal e BatchQRLabelModal) era recusada como "QR Code inválido":
// o sistema gerava uma etiqueta que ele mesmo não sabia ler.
interface ScannedInventoryItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  current_stock: number;
  min_stock_level: number;
  location: string | null;
  is_active: boolean;
}

// A.9.70 â€” a etiqueta de lote (`{type:'LOT'}`, gerada por LotQRCode) tambem
// era recusada como "QR Code invalido": o sistema imprimia uma etiqueta que
// ele mesmo nao sabia ler. Le-se do banco (nao do payload) para refletir
// status/quantidade atuais, nao os impressos no momento da etiqueta.
interface ScannedLot {
  id: string;
  lot_number: string;
  product_name: string;
  quantity: number;
  produced_quantity: number;
  status: string;
  production_date: string;
}

// A.8.59 / A.8.60 — o cracha gerado por OperatorQRBadgeDialog
// (`{id: user_id, name, type:'operator_badge'}`) tambem era recusado como
// "QR Code invalido". O leitor passa a identificar o operador e registrar a
// leitura; o cracha nao pertence a nenhuma OS.
// A.8.60: qualquer sentinela de `job_id` quebrava o insert na FK
// `qr_scan_history_job_id_fkey` (o UUID nulo nao existe em `jobs`). A migration
// `20261222130000_a8_60_qr_scan_cracha_sem_os.sql` permite `job_id` nulo para
// `action = 'badge_checkin'`, entao a leitura de cracha e gravada sem OS.
const BADGE_SCAN_JOB_ID: string | null = null;
interface ScannedOperator {
  userId: string;
  name: string;
  role: string | null;
  isActive: boolean;
  scannedAt: string;
  /** A.8.60: so afirma "registrada" quando o banco confirmou a gravacao. */
  leituraGravada: boolean;
}

export const QRScanner = () => {
  const { user } = useAuth();
  const { isOnline, recordQRScanOffline, updateJobOffline, getCachedJobs } = useOfflineSyncContext();
  // A.8.28/A.8.58: retorno tatil + toast unificado para quem le o QR
  const scanFeedback = useScanFeedback();
  const [isScanning, setIsScanning] = useState(false);
  const [scannedJob, setScannedJob] = useState<ScannedJob | null>(null);
  const [scannedItem, setScannedItem] = useState<ScannedInventoryItem | null>(null);
  const [scannedLot, setScannedLot] = useState<ScannedLot | null>(null);
  const [scannedOperator, setScannedOperator] = useState<ScannedOperator | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  // A.18.136: sem isso, sair no meio da leitura deixava o registro pela metade.
  useOperationGuard(isLoading || actionLoading);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // A.8.60: devolve o resultado do insert para quem precisa saber se gravou.
  // E417: carimbo unico por leitura. O QR leitor dispara o mesmo codigo varias
  // vezes por segundo e a leitura sem OS (cracha) nao tem chave no servidor.
  // Guardar o id aqui, por leitura, faz o reenvio repetir sem duplicar.
  // Um carimbo por leitura de OS: enquanto o mesmo QR code estiver na frente
  // da camera, as repeticoes reaproveitam o id. Leitura sem OS (cracha) nao
  // tem chave estavel no servidor e nao se repete em rajada ? cada leitura
  // gera o proprio id, senao a segunda batida do mesmo cracha sobrescreveria
  // a primeira e apareceria como reenvio.
  const carimbosRef = useRef(new Map<string, string>());
  const recordScan = async (jobId: string | null, action: string): Promise<{ error: unknown }> => {
    if (!user?.id) return { error: new Error('Sessao sem usuario') };
    try {
      const deviceInfo = navigator.userAgent;
      // Offline devolve { error: null }; online devolve o resultado do insert.
      let carimbo: string | undefined;
      if (jobId) {
        const chaveCarimbo = `${jobId}:${action}`;
        carimbo = carimbosRef.current.get(chaveCarimbo);
        if (!carimbo) {
          carimbo = crypto.randomUUID();
          carimbosRef.current.set(chaveCarimbo, carimbo);
        }
      }
      const resultado = await recordQRScanOffline(jobId, user.id, action, deviceInfo, undefined, carimbo) as { error?: unknown } | null | undefined;
      return { error: resultado?.error ?? null };
    } catch (error) {
      logger.warn('Falha ao registrar leitura de QR offline', error, 'QRScanner');
      return { error };
    }
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch((e) => logger.debug('Parada do scanner no cleanup', e, 'QRScanner'));
      }
    };
  }, []);

  const startScanner = async () => {
    try {
      if (!containerRef.current) return;
      scannerRef.current = new Html5Qrcode("qr-reader", {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false
      });
      await scannerRef.current.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 },
        onScanSuccess,
        () => {}
      );
      setIsScanning(true);
    } catch {
      scanFeedback.scanRejected("Não foi possível acessar a câmera", "Libere a câmera no navegador ou digite o código manualmente.");
    }
  };

  const stopScanner = async () => {
    try {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop();
      }
      setIsScanning(false);
    } catch (error) {
      logger.warn('Falha ao parar o leitor de QR', error, 'QRScanner');
    }
  };

  const onScanSuccess = async (decodedText: string) => {
    try {
      // JobQRCode emite a URL `${origin}/track?q=<orderNumber>&j=<jobId>`;
      // o formato legado é JSON {"type":"job","id":...}.
      // `j=` tem prioridade: identifica o job exato. `q=` (QRs antigos) cai
      // na busca por order_number, que pode casar com mais de um job.
      const payload = parseQrPayload(decodedText);

      if (payload.kind === 'invalid') {
        scanFeedback.scanRejected("QR Code não reconhecido", "Aponte para a etiqueta do job ou para o crachá do operador.");
        return;
      }

      if (payload.kind === 'operator_badge' && payload.id) {
        const operatorId = payload.id;
        await stopScanner();
        setIsLoading(true);
        // `profiles` nao tem role/cargo: papel e situacao ficam em
        // `user_roles`, a mesma fonte de useOperators.ts:21-64.
        const { data: perfil, error } = await supabase
          .from("profiles")
          .select("id, full_name")
          .eq("id", operatorId)
          .maybeSingle();
        if (error) throw error;
        if (!perfil) {
          scanFeedback.scanRejected("Crachá não encontrado", "Confira se o operador está cadastrado e ativo.");
          setIsLoading(false);
          return;
        }
        const { data: vinculos } = await supabase
          .from("user_roles")
          .select("role, is_active")
          .eq("user_id", operatorId);
        const vinculo = vinculos?.find((v) => v.is_active !== false) ?? vinculos?.[0] ?? null;
        // Falha ao gravar a trilha nao pode esconder a identificacao:
        // o cracha mostra o operador mesmo se o registro falhar. A.8.60: grava
        // antes de exibir e so afirma "registrada" se o banco confirmou.
        const registro = await recordScan(BADGE_SCAN_JOB_ID, "badge_checkin");
        const leituraGravada = registro.error === null;
        setScannedOperator({
          userId: perfil.id,
          name: perfil.full_name ?? payload.name ?? "Operador",
          role: vinculo?.role ?? null,
          isActive: (vinculo?.is_active ?? true) !== false,
          scannedAt: new Date().toISOString(),
          leituraGravada,
        });
        scanFeedback.scanAccepted(`Operador ${perfil.full_name ?? ''} identificado!`.trim(), "Confirme as ações disponíveis na tela.");
        setIsLoading(false);
        return;
      }

      if (payload.kind === 'inventory' && payload.id) {
        const inventoryItemId = payload.id;
        await stopScanner();
        setIsLoading(true);
        const { data: item, error } = await supabase
          .from("inventory_items")
          .select("id, name, category, unit, current_stock, min_stock_level, location, is_active")
          .eq("id", inventoryItemId)
          .maybeSingle();
        if (error) throw error;
        if (!item) {
          scanFeedback.scanRejected("Item de estoque não encontrado", "O código lido não corresponde a nenhum insumo cadastrado.");
          setIsLoading(false);
          return;
        }
        if (!item.is_active) {
          scanFeedback.scanRejected(`Item ${item.name} está desativado no estoque`, "Reative o item antes de movimentá-lo.");
          setIsLoading(false);
          return;
        }
        setScannedItem(item);
        scanFeedback.scanAccepted(`Item ${item.name} identificado!`);
        setIsLoading(false);
        return;
      }

      if (payload.kind === 'lot' && payload.id) {
        const lotId = payload.id;
        await stopScanner();
        setIsLoading(true);
        const { data: lot, error } = await supabase
          .from("production_lots")
          .select("id, lot_number, product_name, quantity, produced_quantity, status, production_date")
          .eq("id", lotId)
          .is("deleted_at", null)
          .maybeSingle();
        if (error) throw error;
        if (!lot) {
          scanFeedback.scanRejected("Lote não encontrado", "O código lido não corresponde a nenhum lote ativo.");
          setIsLoading(false);
          return;
        }
        setScannedLot(lot);
        scanFeedback.scanAccepted(`Lote ${lot.lot_number} identificado!`);
        setIsLoading(false);
        return;
      }

      const jobId: string | null = payload.kind === 'job_id' ? (payload.id ?? null) : null;
      const orderNumber: string | null = payload.kind === 'job_order' ? (payload.orderNumber ?? null) : null;

      await stopScanner();
      setIsLoading(true);

      let job;
      if (isOnline) {
        if (jobId) {
          const { data: res, error } = await supabase.from("jobs").select("*").eq("id", jobId).maybeSingle();
          if (error) throw error;
          job = res;
        } else {
          // order_number não é único: dois jobs podem dividir o mesmo
          // pedido. QR legado ambíguo é rejeitado em vez de escolher um.
          const { data: res, error } = await supabase
            .from("jobs")
            .select("*")
            .eq("order_number", orderNumber ?? "")
            .order("created_at", { ascending: false })
            .limit(2);
          if (error) throw error;
          if (res && res.length > 1) {
            // QR legado sem `j=` é ambíguo: escolher um job arbitrário
            // poderia levar o operador a iniciar/pausar o job errado.
            scanFeedback.scanRejected(`Pedido ${orderNumber} tem ${res.length}+ jobs`, "Escaneie a etiqueta da máquina (com j=) ou selecione o job manualmente.");
            setIsLoading(false);
            return;
          }
          job = res?.[0] ?? null;
        }
      } else {
        const cached = getCachedJobs() as unknown as ScannedJob[];
        if (jobId) {
          job = cached.find(j => j.id === jobId);
        } else {
          const matches = cached.filter(j => j.order_number === orderNumber);
          if (matches.length > 1) {
            scanFeedback.scanRejected(`Pedido ${orderNumber} tem ${matches.length}+ jobs`, "Sem desambiguação offline; selecione o job manualmente.");
            setIsLoading(false);
            return;
          }
          job = matches[0] ?? null;
        }
      }

      if (!job) {
        scanFeedback.scanRejected("Job não encontrado", "O QR lido não corresponde a nenhum job desta fábrica.");
        setIsLoading(false);
        return;
      }

      setScannedJob(job);
      await recordScan(job.id, 'view');
      scanFeedback.scanAccepted(`Job ${job.order_number} identificado!`, "Escolha iniciar, pausar ou finalizar abaixo.");
    } catch {
      scanFeedback.scanRejected("Erro ao processar QR Code", "Tente novamente; se persistir, avise o supervisor.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateStatus = async (status: string, action: string) => {
    if (!scannedJob) return;
    setActionLoading(true);
    try {
      const { error: updateError } = await updateJobOffline(scannedJob.id, {
        status,
        ...(status === "production" ? { actual_start_time: new Date().toISOString() } : {}),
        ...(status === "finished" ? { actual_end_time: new Date().toISOString() } : {})
      });
      // Etapa 283 — transicao invalida (ex.: OS ja concluida) volta como erro;
      // antes o toast de sucesso aparecia de qualquer jeito.
      if (updateError) throw updateError;
      await recordScan(scannedJob.id, action);
      setScannedJob({ ...scannedJob, status });
      scanFeedback.scanAccepted(status === "production" ? "Produção iniciada!" : status === "paused" ? "Produção pausada!" : "Produção finalizada!");
    } catch (error) {
      scanFeedback.scanRejected("Não foi possível atualizar o status", error instanceof Error ? error.message : undefined);
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
      queue: { label: "Na Fila", variant: "secondary" },
      scheduled: { label: "Agendado", variant: "outline" },
      production: { label: "Em Produção", variant: "default" },
      paused: { label: "Pausado", variant: "destructive" },
      finished: { label: "Finalizado", variant: "secondary" },
    };
    const config = statusConfig[status] || { label: status, variant: "secondary" as const };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  return (
    <Card className="w-full max-w-md mx-auto glass-card border-border/50">
      <CardHeader><CardTitle className="flex items-center gap-2"><QrCode className="h-5 w-5 text-primary" />Scanner de Produção</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {scannedOperator ? (
          <div className="space-y-4">
            <div className="p-4 bg-muted/30 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium flex items-center gap-2"><UserCheck className="h-4 w-4" />Crachá de operador</span>
                {scannedOperator.isActive
                  ? <Badge variant="secondary">Ativo</Badge>
                  : <Badge variant="destructive">Inativo</Badge>}
              </div>
              <p className="text-sm text-foreground font-medium">{scannedOperator.name}</p>
              <p className="text-xs text-muted-foreground">{scannedOperator.role || 'Sem papel cadastrado'}</p>
              <p className="text-xs text-muted-foreground pt-2 border-t border-border/50">
                {scannedOperator.leituraGravada
                  ? `Leitura registrada às ${format(new Date(scannedOperator.scannedAt), 'HH:mm:ss')}`
                  : 'Leitura não gravada: o registro do crachá falhou e vai ser reenviado quando a conexão voltar'}
              </p>
            </div>
            <Button onClick={() => { setScannedOperator(null); startScanner(); }} variant="outline" className="w-full">
              <QrCode className="h-4 w-4 mr-2" />Escanear Outro
            </Button>
          </div>
        ) : scannedItem ? (
          <div className="space-y-4">
            <div className="p-4 bg-muted/30 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium flex items-center gap-2"><Boxes className="h-4 w-4" />Estoque</span>
                {scannedItem.current_stock <= scannedItem.min_stock_level
                  ? <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" />Abaixo do mínimo</Badge>
                  : <Badge variant="secondary">Estoque ok</Badge>}
              </div>
              <p className="text-sm text-foreground font-medium">{scannedItem.name}</p>
              <p className="text-xs text-muted-foreground">{scannedItem.category} · {scannedItem.unit}</p>
              <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/50">
                <span>Saldo: {scannedItem.current_stock} {scannedItem.unit}</span>
                <span>Mínimo: {scannedItem.min_stock_level} {scannedItem.unit}</span>
              </div>
              {scannedItem.location && (
                <p className="text-xs text-muted-foreground">Local: {scannedItem.location}</p>
              )}
              {/* A pagina de estoque exige permissao inventory:read; quem nao
                  tem continua vendo saldo pela etiqueta, sem link que quebra. */}
              <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
                <Link to={`/inventory?q=${encodeURIComponent(scannedItem.name)}`}>
                  <ExternalLink className="h-3 w-3 mr-1" />
                  Abrir o item no estoque
                </Link>
              </Button>
            </div>
            <Button onClick={() => { setScannedItem(null); startScanner(); }} variant="outline" className="w-full">
              <QrCode className="h-4 w-4 mr-2" />Escanear Outro
            </Button>
          </div>
        ) : scannedLot ? (
          <div className="space-y-4">
            <div className="p-4 bg-muted/30 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Lote: {scannedLot.lot_number}</span>
                <Badge variant="secondary">{scannedLot.status}</Badge>
              </div>
              <p className="text-sm text-foreground font-medium">{scannedLot.product_name}</p>
              <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/50">
                <span>Quantidade: {scannedLot.quantity}</span>
                <span>Produzido: {scannedLot.produced_quantity || 0}</span>
              </div>
              <p className="text-xs text-muted-foreground">Produção: {scannedLot.production_date}</p>
              <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
                <Link to="/traceability">
                  <ExternalLink className="h-3 w-3 mr-1" />
                  Abrir rastreabilidade
                </Link>
              </Button>
            </div>
            <Button onClick={() => { setScannedLot(null); startScanner(); }} variant="outline" className="w-full">
              <QrCode className="h-4 w-4 mr-2" />Escanear Outro
            </Button>
          </div>
        ) : !scannedJob ? (
          <>
            <div ref={containerRef} id="qr-reader" className="w-full aspect-square bg-muted/50 rounded-lg overflow-hidden relative">
              {!isScanning && (<div className="absolute inset-0 flex flex-col items-center justify-center gap-4"><Camera className="h-16 w-16 text-muted-foreground/50" /><p className="text-sm text-muted-foreground">Clique para iniciar o scanner</p></div>)}
            </div>
            {isLoading && (<div className="flex items-center justify-center gap-2 py-4"><Loader2 className="h-5 w-5 animate-spin" /><span className="text-sm">Buscando job...</span></div>)}
            <Button onClick={isScanning ? stopScanner : startScanner} className="w-full" variant={isScanning ? "destructive" : "default"}>
              {isScanning ? (<><CameraOff className="h-4 w-4 mr-2" />Parar Scanner</>) : (<><Camera className="h-4 w-4 mr-2" />Iniciar Scanner</>)}
            </Button>
          </>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-muted/30 rounded-lg space-y-2">
              <div className="flex items-center justify-between"><span className="text-sm font-medium">OS: {scannedJob.order_number}</span>{getStatusBadge(scannedJob.status)}</div>
              <p className="text-sm text-foreground font-medium">{scannedJob.product}</p>
              <p className="text-sm text-muted-foreground">{scannedJob.client}</p>
              <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/50"><span>Quantidade: {scannedJob.quantity}</span><span>Produzido: {scannedJob.produced_quantity || 0}</span></div>
              {/* A.6.6: o link levava a /kanban?os=..., que so preenchia a busca
                  e obrigava o operador a achar o cartao de novo. O endereco
                  canonico do detalhe (?modal=job&id=) e consumido pelo
                  KanbanBoard via useJobDeepLink, entao o QR abre a OS direto. */}
              <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
                <Link to={scannerJobLink(scannedJob)}>
                  <ExternalLink className="h-3 w-3 mr-1" />
                  Abrir a OS no quadro
                </Link>
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {['queue', 'scheduled'].includes(scannedJob.status) ? (
                <Button onClick={() => handleUpdateStatus("production", "start")} disabled={actionLoading} className="col-span-2">{actionLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Play className="h-4 w-4 mr-2" />}Iniciar Produção</Button>
              ) : scannedJob.status === "production" ? (
                <><Button onClick={() => handleUpdateStatus("paused", "pause")} variant="outline" disabled={actionLoading}>{actionLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Pause className="h-4 w-4 mr-2" />}Pausar</Button>
                  <Button onClick={() => handleUpdateStatus("finished", "finish")} disabled={actionLoading}>{actionLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}Finalizar</Button></>
              ) : scannedJob.status === "paused" ? (
                <Button onClick={() => handleUpdateStatus("production", "resume")} disabled={actionLoading} className="col-span-2">{actionLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Play className="h-4 w-4 mr-2" />}Retomar Produção</Button>
              ) : scannedJob.status === "finished" ? (
                <div className="col-span-2 flex items-center justify-center gap-2 py-3 text-green-500"><CheckCircle2 className="h-5 w-5" /><span className="font-medium">Produção Finalizada</span></div>
              ) : null}
            </div>
            <Button onClick={() => { setScannedJob(null); startScanner(); }} variant="outline" className="w-full"><QrCode className="h-4 w-4 mr-2" />Escanear Outro</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
