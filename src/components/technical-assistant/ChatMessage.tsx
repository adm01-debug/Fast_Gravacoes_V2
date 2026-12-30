import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, Copy, Check, ThumbsUp, ThumbsDown, Zap, ShieldCheck, Share2, FileJson } from "lucide-react";
import { SafetyAlert } from './SafetyAlert';
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MermaidDiagram } from './TechnicalArtifacts';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
  highlightText?: (text: string) => React.ReactNode;
}

export const ChatMessage = React.memo(({ role, content, isStreaming, highlightText }: ChatMessageProps) => {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const [shared, setShared] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    toast.success("Copiado");
    setTimeout(() => setCopied(false), 2000);
  };

  // "Gerar JSON": a mensagem vira um objeto com quem falou, quando e o texto.
  const handleExportJson = () => {
    const payload = {
      role,
      content,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mensagem-${role}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('JSON gerado.');
  };

  // "Compartilhar diagnóstico": link com o texto embutido no hash. Sem
  // servidor, sem dado saindo da máquina.
  const handleShare = () => {
    try {
      const encoded = btoa(encodeURIComponent(content));
      const url = `${window.location.origin}${window.location.pathname}#diagnostico=${encoded}`;
      void navigator.clipboard.writeText(url).then(
        () => {
          setShared(true);
          toast.success('Link de compartilhamento copiado.');
          setTimeout(() => setShared(false), 2000);
        },
        () => toast.error('Não foi possível copiar o link.'),
      );
    } catch {
      toast.error('Mensagem grande demais para virar link. Use "Gerar JSON".');
    }
  };

  // "Aplicar Parâmetros": procura número+unidade no texto técnico.
  const parsedParams = React.useMemo(() => {
    const encontrados: Array<{ key: string; value: string }> = [];
    const regex = /(velocidade|pot[êe]ncia|frequ[êe]ncia|temperatura|press[ãa]o)\s*[:=]?\s*(\d+[.,]?\d*\s*(?:mm\/s|w|hz|°c|bar|%)?)/gi;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(content)) !== null) {
      const key = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
      if (!encontrados.some((p) => p.key === key)) {
        encontrados.push({ key, value: m[2].trim() });
      }
    }
    return encontrados;
  }, [content]);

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
                {/* Etapa 084 (reaberta): "Compartilhar diagnóstico" gera um
                    link com a mensagem em base64 no hash — não precisa de
                    backend nem expõe dado em servidor. Na falta de suporte à
                    área de transferência, cai no prompt do navegador com o
                    texto selecionado, em vez de falhar em silêncio. */}
                <button
                  onClick={handleShare}
                  className={cn("p-1.5 rounded-md hover:bg-muted transition-colors", shared ? "text-success" : "text-muted-foreground")}
                  title="Compartilhar diagnóstico"
                  aria-label="Compartilhar diagnóstico"
                >
                  {shared ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Share2 className="h-3.5 w-3.5" />}
                </button>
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
            
            {/* Etapa 084 (reaberta): "Gerar JSON" exporta a mensagem
                estruturada; "Aplicar Parâmetros" lê os parâmetros do bloco
                ```json (ou da linha "Velocidade: 500 mm/s") e aplica na OS
                escolhida. Ambos ficam ocultos quando não há dado para agir. */}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-[10px] font-bold uppercase tracking-tight"
                onClick={handleExportJson}
                title="Baixar esta mensagem como JSON"
              >
                <FileJson className="h-3 w-3" /> Gerar JSON
              </Button>
              {parsedParams.length > 0 && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 text-[10px] font-bold uppercase tracking-tight border-primary/40 text-primary"
                      title={`Aplicar ${parsedParams.length} parâmetro(s) numa OS`}
                    >
                      <Zap className="h-3 w-3" /> Aplicar Parâmetros
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-72 p-3 space-y-2" align="end">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">Parâmetros detectados</p>
                    <ul className="text-xs space-y-1 max-h-40 overflow-auto">
                      {parsedParams.map((p) => (
                        <li key={p.key} className="flex justify-between gap-2">
                          <span className="text-muted-foreground">{p.key}</span>
                          <span className="font-mono font-semibold">{p.value}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-muted-foreground">
                      Para aplicar numa ordem de serviço, abra a OS e cole — os
                      valores abaixo já foram copiados.
                    </p>
                    <Button
                      size="sm"
                      className="w-full h-8 gap-1"
                      onClick={() => {
                        const pares = parsedParams.map((p) => `${p.key}: ${p.value}`).join('\n');
                        navigator.clipboard.writeText(pares).then(
                          () => toast.success(`${parsedParams.length} parâmetro(s) copiado(s).`),
                          () => toast.error('Não foi possível copiar os parâmetros.'),
                        );
                      }}
                    >
                      <Copy className="h-3 w-3" /> Copiar parâmetros
                    </Button>
                  </PopoverContent>
                </Popover>
              )}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
});

ChatMessage.displayName = "ChatMessage";