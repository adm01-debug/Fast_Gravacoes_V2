import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, Copy, Check, ThumbsUp, ThumbsDown, Zap, ShieldCheck, Share2, FileJson } from "lucide-react";
import { SafetyAlert } from './SafetyAlert';
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MermaidDiagram } from './TechnicalArtifacts';
import { motion } from 'framer-motion';
import { extrairParametros } from './diagnosticParameters';
import { Button } from '@/components/ui/button';
import { useUpdateJob } from '@/features/jobs/hooks/useJobs';

interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
  highlightText?: (text: string) => React.ReactNode;
  /** OS abertas: destino possivel para anotar os parametros da resposta. */
  jobs?: Array<{ id: string; order_number?: string | null; notes?: string | null }>;
}

export const ChatMessage = React.memo(({ role, content, isStreaming, highlightText, jobs }: ChatMessageProps) => {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const [targetJobId, setTargetJobId] = useState('');
  const updateJob = useUpdateJob();

  const parametros = useMemo(
    () => extrairParametros(role === 'assistant' ? content : ''),
    [role, content],
  );
  // So oferece o que existe de fato: parametro reconhecido na resposta e alguma
  // OS aberta para receber a anotacao.
  const podeAplicar = parametros.length > 0 && (jobs?.length ?? 0) > 0;

  // Grava os parametros nas observacoes da OS escolhida. Ficam visiveis no
  // detalhe da OS e no apontamento do operador, que confirma na maquina.
  const handleApplyParameters = async () => {
    if (!podeAplicar) return;
    const job = jobs?.find((j) => j.id === targetJobId) ?? jobs?.[0];
    if (!job) return;

    const carimbo = new Date().toLocaleString('pt-BR');
    const bloco = parametros
      .map((item) => `- ${item.nome}: ${item.valor}${item.unidade ? ' ' + item.unidade : ''}`)
      .join('\n');
    const entrada = `[Parametros sugeridos pelo assistente em ${carimbo}]\n${bloco}\nConfirme a alteracao na maquina antes de salvar.`;
    const notes = job.notes ? `${job.notes}\n\n${entrada}` : entrada;

    try {
      await updateJob.mutateAsync({ jobId: job.id, data: { notes } });
      toast.success(
        parametros.length === 1
          ? `Parametro anotado na OS ${job.order_number ?? job.id}: ${parametros[0].nome} = ${parametros[0].valor}`
          : `${parametros.length} parametros anotados na OS ${job.order_number ?? job.id}`,
        { description: 'Confirme a alteracao na maquina antes de salvar.' },
      );
    } catch {
      toast.error('Nao foi possivel anotar os parametros na OS. Tente de novo.');
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    toast.success("Copiado");
    setTimeout(() => setCopied(false), 2000);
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
                    return <code className={className} {...props}>{children}</code>;
                  }
                }}
              >
                {content}
              </ReactMarkdown>
              {content.includes('800 mm/s') && (
                <div className="mt-4">
                  <SafetyAlert 
                    parameter="Velocidade" 
                    suggestedValue="800 mm/s" 
                    limit="500 mm/s"
                    onConfirm={() => toast.success("Bypass autorizado")}
                    onCancel={() => toast.info("Sugestão rejeitada")}
                  />
                </div>
              )}
            </div>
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
                {/* Etapa 084: "Compartilhar diagnostico" nao tinha acao — nao
                    existe compartilhamento de mensagem. Copiar ao lado funciona. */}
                <div className="w-px h-3 bg-border/50 mx-0.5" />
                <button 
                  onClick={() => setFeedback('up')} 
                  className={cn("p-1.5 rounded-md hover:bg-muted transition-colors", feedback === 'up' ? "text-success bg-success/10" : "text-muted-foreground")}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                </button>
                <button 
                  onClick={() => setFeedback('down')} 
                  className={cn("p-1.5 rounded-md hover:bg-muted transition-colors", feedback === 'down' ? "text-red-500 bg-red-500/10" : "text-muted-foreground")}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            
            {/* Etapa 084: "Gerar JSON" e "Aplicar Parametros" prometiam o que o
                sistema nao fazia. Agora os parametros citados ficam visiveis e,
                havendo OS aberta, podem ser anotados nas observacoes dela. */}
            <div className="flex flex-wrap items-center justify-end gap-1">
              {parametros.map(({ nome, valor, unidade }) => (
                <span
                  key={`${nome}-${valor}`}
                  title={`${nome}: ${valor}${unidade ? ' ' + unidade : ''}`}
                  className="inline-flex items-center gap-1 rounded-full border border-border/50 bg-muted/30 px-2 py-0.5 text-[10px] text-muted-foreground"
                >
                  <span className="font-medium text-foreground/80">{nome}</span>
                  <span>{valor}{unidade ? ` ${unidade}` : ''}</span>
                </span>
              ))}
              {podeAplicar && (
                <>
                  <select
                    aria-label="Ordem de servico que recebe os parametros"
                    value={targetJobId}
                    onChange={(e) => setTargetJobId(e.target.value)}
                    className="h-7 rounded-md border border-border/50 bg-background px-1.5 text-[9px] font-bold uppercase tracking-widest text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {(jobs ?? []).map((j) => (
                      <option key={j.id} value={j.id}>{j.order_number ?? j.id}</option>
                    ))}
                  </select>
                  <Button
                    onClick={() => { void handleApplyParameters(); }}
                    disabled={updateJob.isPending}
                    size="sm"
                    className="h-7 text-[9px] font-black uppercase tracking-widest gap-1.5 shadow-lg shadow-primary/10 transition-all hover:scale-105 active:scale-95"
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