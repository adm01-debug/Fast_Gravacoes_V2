import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, Copy, Check, ThumbsUp, ThumbsDown, Zap, ShieldCheck, Share2, FileJson } from "lucide-react";
import { SafetyAlert } from './SafetyAlert';
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MermaidDiagram } from './TechnicalArtifacts';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';

interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
  highlightText?: (text: string) => React.ReactNode;
}

/**
 * Extrai pares "Nome: valor" citados na resposta tecnica (ex: "Velocidade
 * sugerida: 800 mm/s", "Temperatura **210 °C**"). É heurística de leitura:
 * não inventa parâmetro que não esteja escrito na própria resposta.
 */
export function extrairParametros(texto: string): Array<{ nome: string; valor: string }> {
  const achados: Array<{ nome: string; valor: string }> = [];
  const vistos = new Set<string>();
  // \u00b0 fica em String.raw porque o parser nao aceita o caractere solto na regex.
  const re = new RegExp(String.raw`^[\s>*\-\d.*_]*([A-Za-z\u00c0-\u017f][A-Za-z\u00c0-\u017f0-9 /-]{2,30}?)\s*(?::|=)\s*\**\s*([\d.,]+\s*(?:mm/s|mm|cm|m/s|s|ms|min|h|rpm|\u00b0C|%|bar|MPa|N|g|kg|ml|L))\b`, 'gim');
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto)) !== null) {
    const nome = m[1].replace(/^\**|\**$/g, '').trim();
    const chave = nome.toLowerCase();
    if (!nome || vistos.has(chave)) continue;
    vistos.add(chave);
    achados.push({ nome, valor: m[2].replace(/\s+/g, ' ').trim() });
  }
  return achados;
}

export const ChatMessage = React.memo(({ role, content, isStreaming, highlightText }: ChatMessageProps) => {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);

  // Parametros citados na resposta (ex: "Velocidade: 800 mm/s"): a resposta
  // tecnica vira um bloco aplicavel em vez de so texto na tela.
  const parametros = useMemo(
    () => extrairParametros(role === 'assistant' ? content : ''),
    [role, content],
  );

  const baixarJson = () => {
    const dados = {
      geradoEm: new Date().toISOString(),
      mensagem: content,
      parametros: parametros.map(({ nome, valor }) => ({ nome, valor })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `parametros-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('JSON gerado', { description: `${parametros.length} parâmetro(s) exportado(s)` });
  };

  const compartilharDiagnostico = async () => {
    const texto = `Diagn\u00f3stico t\u00e9cnico \u2014 ${new Date().toLocaleString('pt-BR')}\n\n${content}`;
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string }) => Promise<void> };
    try {
      if (nav.share) {
        await nav.share({ title: 'Diagn\u00f3stico t\u00e9cnico', text: texto });
        return;
      }
      await navigator.clipboard.writeText(texto);
      toast.success('Diagn\u00f3stico copiado', { description: 'Cole onde quiser compartilhar.' });
    } catch {
      toast.error('N\u00e3o foi poss\u00edvel compartilhar o diagn\u00f3stico');
    }
  };

  const aplicarParametros = () => {
    const linhas = [
      `Parametros extraidos da resposta tecnica (${new Date().toLocaleString('pt-BR')}):`,
      ...parametros.map(({ nome, valor }) => `- ${nome}: ${valor}`),
    ].join('\n');
    navigator.clipboard.writeText(linhas);
    toast.success('Parâmetros copiados', {
      description: 'Cole na ficha da OS; nada foi alterado no banco por esta tela.',
    });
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
                <button onClick={compartilharDiagnostico} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground" title="Compartilhar diagnóstico"><Share2 className="h-3.5 w-3.5" /></button>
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
            
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={baixarJson}
                disabled={parametros.length === 0}
                title={parametros.length === 0
                  ? 'A resposta não cita nenhum parâmetro no formato "Nome: valor"'
                  : `Baixar ${parametros.length} parâmetro(s) em JSON`}
                className="h-7 text-[9px] font-black uppercase tracking-widest gap-1.5 bg-primary/5 border-primary/20 text-primary hover:bg-primary/10 transition-all"
              >
                <FileJson className="h-3 w-3" />
                Gerar JSON
              </Button>
              <Button
                size="sm"
                onClick={aplicarParametros}
                disabled={parametros.length === 0}
                title={parametros.length === 0
                  ? 'A resposta não cita nenhum parâmetro'
                  : 'Copiar os parâmetros citados para colar na ficha da OS'}
                className="h-7 text-[9px] font-black uppercase tracking-widest gap-1.5 shadow-lg shadow-primary/10 transition-all hover:scale-105 active:scale-95"
              >
                <Zap className="h-3 w-3" />
                Aplicar Parâmetros
              </Button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
});

ChatMessage.displayName = "ChatMessage";