import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, Copy, Check, ThumbsUp, ThumbsDown, Zap, ShieldCheck, Share2, FileJson, FileText, Wrench } from "lucide-react";
import { Link } from "react-router-dom";
import { SafetyAlert } from './SafetyAlert';
import { VoiceFeedbackButton } from '@/components/voice/VoiceCommands';
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MermaidDiagram, ParameterTable } from './TechnicalArtifacts';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { extrairParametros } from '@/components/technical-assistant/diagnosticParameters';
import { extrairMencoesDeOS, extrairMencoesDeMaquina } from '@/components/technical-assistant/jobMentions';
import { fichaCitada, parametrosForaDaFaixa, type FichaComLimites } from './parameterLimits';
import { jobDeepLinkUrl } from '@/hooks/useJobDeepLink';
import { useUpdateJob } from '@/features/jobs/hooks/useJobs';

interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
  highlightText?: (text: string) => React.ReactNode;
  /** OS abertas: destino possivel para os parametros da resposta. */
  jobs?: Array<{ id: string; order_number: string; notes?: string | null }>;
<<<<<<< HEAD
  /** A.11.18: voto ja gravado para esta mensagem (null = sem voto). */
  rating?: 'up' | 'down' | null;
  /** A.11.18: grava o voto; sem isso (mensagem ainda sem id) fica so na tela. */
  onAvaliar?: (rating: 'up' | 'down') => void;
}

export const ChatMessage = React.memo(({ role, content, isStreaming, highlightText, jobs, rating, onAvaliar }: ChatMessageProps) => {
=======
  /** Faixas reais das fichas tecnicas (A.11.44): vencem o limite citado no texto. */
  fichas?: FichaComLimites[];
  /** Maquinas cadastradas: citacao do nome/codigo vira link para a maquina. */
  machines?: Array<{ id: string; name: string; code?: string | null }>;
}

export const ChatMessage = React.memo(({ role, content, isStreaming, highlightText, jobs, fichas, machines }: ChatMessageProps) => {
>>>>>>> origin/main
  const [copied, setCopied] = useState(false);
  // Etapa 303: confirmacao visual do compartilhamento (a acao existia sem sinal).
  const [shared, setShared] = useState(false);
  // A.11.18: o voto salvo no banco manda; o estado local cobre o clique antes
  // da resposta do servidor e as mensagens que ainda nao tem id.
  const [feedbackLocal, setFeedbackLocal] = useState<'up' | 'down' | null>(null);
  const feedback = rating ?? feedbackLocal;
  const avaliarResposta = (nota: 'up' | 'down') => {
    setFeedbackLocal(nota);
    onAvaliar?.(nota);
  };
  const [targetJobId, setTargetJobId] = useState('');
  // A.11.30: depois de assumir ou ignorar, o alerta nao reaparece a cada render.
  const [riscoResolvido, setRiscoResolvido] = useState(false);
  const updateJob = useUpdateJob();
  // So oferece o que existe de fato: parametro reconhecido na resposta e alguma
  // OS aberta para receber a anotacao.
  const parametros = useMemo(
    () => (role === 'assistant' ? extrairParametros(content) : []),
    [content, role],
  );
  const canApplyParameters = parametros.length > 0 && (jobs?.length ?? 0) > 0;

  // A.11.5: OS existentes citadas na resposta viram link para o detalhe; numero
  // que nao corresponde a nenhuma OS aberta continua sendo texto.
  const mencoesOS = useMemo(
    () => (role === 'assistant' ? extrairMencoesDeOS(content, jobs ?? []) : []),
    [content, jobs, role],
  );

  // A.11.5: mesma ideia para maquina citada pelo nome ou codigo.
  const mencoesMaquina = useMemo(
    () => (role === 'assistant' ? extrairMencoesDeMaquina(content, machines ?? []) : []),
    [content, machines, role],
  );

  // Alerta de seguranca so quando o modelo cita um valor E uma referencia
  // explicita no mesmo texto ("limite", "maximo", "referencia"). Sem essa
  // comparacao no texto nao ha como afirmar que algo excedeu limite.
  const parametrosDeRisco = useMemo(() => {
    if (role !== 'assistant') return [] as Array<{ nome: string; valor: string; referencia: string }>;
    // A.11.44: quando a resposta trata de uma ficha cadastrada, as faixas reais
    // de `settings_ranges` mandam; o limite que a IA escreveu no texto nao basta.
    const ficha = fichaCitada(content, fichas ?? []);
    if (ficha) return parametrosForaDaFaixa(parametros, ficha);
    const achados: Array<{ nome: string; valor: string; referencia: string }> = [];
    const referenciaRe = /(?:limite|m[aá]ximo|m[aá]xima|refer[eê]ncia)\s*[^\n\d]{0,40}(\d+(?:[.,]\d+)?)\s*(mm\/s|°C|rpm|bar|Hz|MPa|psi|%)/i;
    const ref = referenciaRe.exec(content);
    if (!ref) return achados;
    const referencia = `${ref[1]}\u00a0${ref[2]}`;
    for (const p of parametros) {
      const valorNum = Number(p.valor.replace(',', '.'));
      const refNum = Number(ref[1].replace(',', '.'));
      // So compara grandezas da mesma unidade: "12 s" nao excede "limite 8 bar".
      const mesmaUnidade = !p.unidade || p.unidade.toLowerCase() === ref[2].toLowerCase();
      if (mesmaUnidade && Number.isFinite(valorNum) && Number.isFinite(refNum) && valorNum > refNum) {
        achados.push({
          nome: p.unidade ? `${p.nome} (${p.unidade})` : p.nome,
          valor: `${p.valor}${p.unidade ? ' ' + p.unidade : ''}`,
          referencia,
        });
      }
    }
    return achados;
  }, [content, fichas, parametros, role]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    toast.success("Copiado");
    setTimeout(() => setCopied(false), 2000);
  };

  /**
   * JSON do diagnostico, no formato que o time de TI usa para abrir chamado:
   * papel, data, texto e, quando existem, o diagrama e as tabelas citadas.
   */
  const buildDiagnosticJson = () => {
    const blocos = Array.from(content.matchAll(/```(\w+)?\n?([\s\S]*?)```/g)).map((m) => ({
      linguagem: m[1] || 'texto',
      conteudo: m[2].trim(),
    }));
    return {
      tipo: 'diagnostico-tecnico',
      gerado_em: new Date().toISOString(),
      papel: role,
      conteudo: content,
      blocos,
      // Parametros citados como "nome: valor" sao os que o botao Aplicar usa.
      parametros: extrairParametros(content),
    };
  };

  const handleExportJson = () => {
    const json = JSON.stringify(buildDiagnosticJson(), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `diagnostico-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("JSON do diagnóstico gerado");
  };

  // Grava os parametros nas observacoes da OS escolhida: ficam visiveis no
  // detalhe da OS e no apontamento, onde o operador confirma na maquina.
  const handleApplyParameters = async (motivo?: string) => {
    if (!canApplyParameters) return;
    const job = jobs?.find((item) => item.id === targetJobId) ?? jobs?.[0];
    if (!job) return;

    const carimbo = new Date().toLocaleString('pt-BR');
    const bloco = parametros
      .map((item) => `- ${item.nome}: ${item.valor}${item.unidade ? ' ' + item.unidade : ''}`)
      .join('\n');
    const entrada =
      `[Parametros sugeridos pelo assistente em ${carimbo}]\n${bloco}` +
      '\nConfirme a altera\u00e7\u00e3o na m\u00e1quina antes de salvar.' +
      (motivo ? `\n${motivo}` : '');
    const notes = job.notes ? `${job.notes}\n\n${entrada}` : entrada;

    try {
      await updateJob.mutateAsync({ jobId: job.id, data: { notes } });
      toast.success(
        parametros.length === 1
          ? `Parametro anotado na OS ${job.order_number}: ${parametros[0].nome} = ${parametros[0].valor}`
          : `${parametros.length} parametros anotados na OS ${job.order_number}`,
        { description: 'Confirme a altera\u00e7\u00e3o na m\u00e1quina antes de salvar.' },
      );
    } catch {
      toast.error('Nao foi possivel anotar os parametros na OS. Tente de novo.');
    }
  };

  // A.11.30: "Assumir a altera\u00e7\u00e3o" s\u00f3 mostrava um toast \u2014 o aceite n\u00e3o ficava
  // registrado em lugar nenhum. Quem autoriza um valor acima da refer\u00eancia
  // precisa estar rastre\u00e1vel, ent\u00e3o o aceite vai para as observa\u00e7\u00f5es da OS
  // pelo mesmo caminho dos par\u00e2metros.
  const handleAssumeRisk = async () => {
    const destino = jobs?.find((item) => item.id === targetJobId) ?? jobs?.[0];
    const motivo = parametrosDeRisco[0]
      ? `Risco assumido: ${parametrosDeRisco[0].nome} = ${parametrosDeRisco[0].valor}` +
        ` (referencia citada: ${parametrosDeRisco[0].referencia.replace(/\u00a0/g, ' ')}).`
      : undefined;
    setRiscoResolvido(true);
    if (!destino) {
      toast.success('Aceite registrado nesta conversa. Nenhuma OS aberta para anotar.', {
        description: 'Abra a OS da m\u00e1quina para deixar o aceite rastre\u00e1vel.',
      });
      return;
    }
    await handleApplyParameters(motivo);
  };

  const handleShare = async () => {
    const resumo = `Diagnóstico técnico — FAST Gravações\n${new Date().toLocaleString('pt-BR')}\n\n${content}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Diagnóstico técnico', text: resumo });
        setShared(true);
        setTimeout(() => setShared(false), 2000);
        return;
      }
      await navigator.clipboard.writeText(resumo);
      setShared(true);
      setTimeout(() => setShared(false), 2000);

      toast.success("Diagnóstico copiado para compartilhar");
    } catch (erro) {
      // Fechar a folha de compartilhamento do sistema cai aqui e nao e erro.
      if ((erro as Error)?.name !== 'AbortError') toast.error("Não foi possível compartilhar");
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "flex gap-4 w-full mb-6",
        role === "user" ? "flex-row-reverse" : "flex-row"
      )}
    >
      <motion.div 
        whileHover={{ scale: 1.05 }}
        className={cn(
          "flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center shadow-lg transition-all",
          role === "assistant" 
            ? "bg-gradient-to-br from-primary via-purple-600 to-blue-600 text-primary-foreground ring-2 ring-primary/20" 
            : "bg-muted text-muted-foreground border border-border/50"
        )}
      >
        {role === "assistant" ? <Bot className="h-5 w-5" /> : <User className="h-5 w-5" />}
      </motion.div>
      
      <div className={cn(
        "relative flex flex-col gap-2 max-w-[85%]",
        role === "user" ? "items-end" : "items-start"
      )}>
        {role === "assistant" && (
          <div className="flex items-center gap-2 px-1 mb-1">
            <span className="text-[10px] font-bold tracking-wider text-primary uppercase">Elite Assistant</span>
            <ShieldCheck className="h-3 w-3 text-primary/60" />
          </div>
        )}

        <div className={cn(
          "px-5 py-4 rounded-2xl text-sm leading-relaxed border transition-all shadow-sm",
          role === "user" 
            ? "bg-primary text-primary-foreground rounded-tr-none border-primary/20" 
            : "bg-card border-border/50 text-card-foreground rounded-tl-none hover:border-primary/30"
        )}>
          {role === "assistant" ? (
            <>
            <div className="prose prose-sm dark:prose-invert max-w-none break-words">
              <ReactMarkdown 
                remarkPlugins={[remarkGfm]}
                components={{
                  code({ inline, className, children, ...props }: { inline?: boolean; className?: string; children?: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
                    const match = /language-(\w+)/.exec(className || '');
                    const codeContent = String(children).replace(/\n$/, '');
                    if (!inline && match && match[1] === 'mermaid') {
                      return <MermaidDiagram chart={codeContent} />;
                    }
                    // Tabela/CSV vindo do modelo (bloco ```table ou ```csv): a
                    // ParameterTable le uma linha por registro e separa por pipe,
                    // entao so entra o conteudo que ela consegue montar.
                    if (!inline && match && (match[1] === 'table' || match[1] === 'csv')) {
                      return <ParameterTable data={codeContent} />;
                    }
                    return <code className={className} {...props}>{children}</code>;
                  }
                }}
              >
                {content}
              </ReactMarkdown>
              {(parametrosDeRisco.length > 0 && !riscoResolvido) && (
                <div className="mt-4">
                  <SafetyAlert
                    parameter={parametrosDeRisco[0].nome}
                    suggestedValue={parametrosDeRisco[0].valor}
                    limit={parametrosDeRisco[0].referencia}
                    onConfirm={() => { void handleAssumeRisk(); }}
                    onCancel={() => { setRiscoResolvido(true); toast.info('Sugestao ignorada'); }}
                  />
                </div>
              )}
            </div>
            {(mencoesOS.length > 0 || mencoesMaquina.length > 0 || parametros.length > 0) && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {mencoesOS.map((mencao) => (
                  <Link
                    key={mencao.jobId}
                    to={jobDeepLinkUrl('/kanban', mencao.jobId)}
                    title={`Abrir a OS ${mencao.orderNumber}`}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-[11px] font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    OS {mencao.orderNumber}
                  </Link>
                ))}
                {mencoesMaquina.map((mencao) => (
                  <Link
                    key={mencao.machineId}
                    to={`/machines?maquina=${encodeURIComponent(mencao.nome)}`}
                    title={`Abrir a m?quina ${mencao.nome}`}
                    className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[11px] font-bold text-foreground/80 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Wrench className="h-3 w-3" aria-hidden="true" />
                    {mencao.nome}
                    {mencao.codigo ? ` (${mencao.codigo})` : ''}
                  </Link>
                ))}
                {parametros.map((parametro) => (
                  <span
                    key={`${parametro.nome}-${parametro.valor}`}
                    className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground"
                  >
                    {parametro.nome}: {parametro.valor}
                    {parametro.unidade ? ` ${parametro.unidade}` : ''}
                  </span>
                ))}
              </div>
            )}
            </>
          ) : (
            <p className="whitespace-pre-wrap font-medium">
              {highlightText ? highlightText(content) : content}
            </p>
          )}
        </div>

        {role === "assistant" && !isStreaming && (
          <div className="flex items-center justify-between w-full mt-2 px-1">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-muted/30 p-1 rounded-lg border border-border/50 backdrop-blur-sm">
                <button onClick={handleCopy} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground" title="Copiar resposta">
                  {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
                <button onClick={() => { void handleShare(); }} className={cn("p-1.5 rounded-md hover:bg-muted transition-colors", shared ? "text-success" : "text-muted-foreground")} title="Compartilhar diagnóstico" aria-label="Compartilhar diagnóstico">{shared ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Share2 className="h-3.5 w-3.5" />}</button>
                {/* Operador com as maos ocupadas ouve a resposta. */}
                <VoiceFeedbackButton text={content} />

                <div className="w-px h-3 bg-border/50 mx-0.5" />
                <button
                  onClick={() => avaliarResposta('up')}
                  aria-pressed={feedback === 'up'}
                  aria-label="Marcar resposta como util"
                  title="Resposta util"
                  className={cn("p-1.5 rounded-md hover:bg-muted transition-colors", feedback === 'up' ? "text-success bg-success/10" : "text-muted-foreground")}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => avaliarResposta('down')}
                  aria-pressed={feedback === 'down'}
                  aria-label="Marcar resposta como incorreta"
                  title="Resposta incorreta"
                  className={cn("p-1.5 rounded-md hover:bg-muted transition-colors", feedback === 'down' ? "text-red-500 bg-red-500/10" : "text-muted-foreground")}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            
            <div className="flex gap-2">
              <Button onClick={handleExportJson} size="sm" variant="outline" className="h-7 text-[11px] font-black uppercase tracking-widest gap-1.5 bg-primary/5 border-primary/20 text-primary hover:bg-primary/10 transition-all">
                <FileJson className="h-3 w-3" />
                Gerar JSON
              </Button>
              {/* Etapa 084: so aparece com parametro reconhecido e OS aberta para
                  receber a anotacao; sem isso o rotulo prometeria acao inexistente. */}
              {canApplyParameters && (
                <>
                  <select
                    aria-label="Ordem de servico que recebe os parametros"
                    value={targetJobId}
                    onChange={(e) => setTargetJobId(e.target.value)}
                    className="h-7 rounded-md border border-border/50 bg-background px-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {(jobs ?? []).map((item) => (
                      <option key={item.id} value={item.id}>{item.order_number}</option>
                    ))}
                  </select>
                  <Button
                    onClick={() => { void handleApplyParameters(); }}
                    disabled={updateJob.isPending}
                    size="sm"
                    className="h-7 text-[11px] font-black uppercase tracking-widest gap-1.5 shadow-lg shadow-primary/10 transition-all hover:scale-105 active:scale-95"
                  >
                    <Zap className="h-3 w-3" />
                    {updateJob.isPending ? 'Anotando...' : 'Aplicar Parametros'}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
});

ChatMessage.displayName = "ChatMessage";