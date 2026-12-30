/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Zap, Printer, Sun, Flame, Sparkles, Scissors, LayoutPanelLeft } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTechnicalConversations, useTechnicalMessages, TechnicalMessage } from "@/hooks/useTechnicalConversations";
import { isToday, isThisWeek, isThisMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ConversationSidebar } from "@/components/technical-assistant/ConversationSidebar";
import { ChatArea } from "@/components/technical-assistant/ChatArea";
import { TechnicalTelemetryPanel } from "@/components/technical-assistant/TechnicalTelemetryPanel";
import { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { edgeFunctionFetch } from "@/lib/edgeFunctionFetch";
import { createSseDataReader } from "@/lib/sseDataReader";
import { exportConversationPdf, nomeDoArquivoRelatorioSPC } from "@/lib/assistantReportPdf";
import type { DocumentoAnalisado } from "@/components/technical-assistant/lerDocumento";
import { OfflineOverlay, useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useSaudeAssistente } from "@/hooks/useSaudeAssistente";

const techniqueSuggestions = [
  { label: "Fiber Laser", icon: Zap, question: "Quais são os parâmetros ideais para gravar aço inox com Fiber Laser?" },
  { label: "Serigrafia", icon: Printer, question: "Como preparar uma tela de serigrafia têxtil?" },
  { label: "Sublimação", icon: Sun, question: "Qual temperatura e tempo para sublimação em canecas?" },
  { label: "Hot Stamping", icon: Flame, question: "Como funciona o processo de hot stamping?" },
  { label: "DTF", icon: Sparkles, question: "Qual a diferença entre DTF têxtil e DTF UV?" },
  { label: "Corte", icon: Scissors, question: "Como ajustar a pressão da lâmina no plotter de recorte?" },
];

const TechnicalAssistantPage = () => {
  const { conversations, isLoading: loadingConversations, createConversation, updateConversationTitle, deleteConversation } = useTechnicalConversations();
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const { messages, isLoading: loadingMessages, addMessage } = useTechnicalMessages(selectedConversationId);
  const [localMessages, setLocalMessages] = useState<TechnicalMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(true);

  const filteredConversations = useMemo(() => {
    return conversations.filter(conv => {
      if (searchQuery.trim() && !conv.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (dateFilter !== "all") {
        const convDate = new Date(conv.updated_at);
        switch (dateFilter) {
          case "today": if (!isToday(convDate)) return false; break;
          case "week": if (!isThisWeek(convDate, { locale: ptBR })) return false; break;
          case "month": if (!isThisMonth(convDate)) return false; break;
          case "older": if (isThisMonth(convDate)) return false; break;
        }
      }
      return true;
    });
  }, [conversations, searchQuery, dateFilter]);

  useEffect(() => { if (!isStreaming) setLocalMessages(messages); }, [messages, isStreaming]);

  const handleNewConversation = async () => {
    try {
      const result = await createConversation.mutateAsync("Nova conversa");
      setSelectedConversationId(result.id);
      setLocalMessages([]);
    } catch { toast.error("Erro ao criar conversa"); }
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteConversation.mutateAsync(id);
      if (selectedConversationId === id) { setSelectedConversationId(null); setLocalMessages([]); }
      toast.success("Conversa excluída");
    } catch { toast.error("Erro ao excluir conversa"); }
  };

  const saveTitle = async (id: string) => {
    try { await updateConversationTitle.mutateAsync({ id, title: editTitle }); setEditingId(null); }
    catch { toast.error("Erro ao atualizar título"); }
  };

  // A.11.29: `customKnowledge` e' o canal de contexto extra da função
  // (até 20 mil caracteres) e estava sem uso. O documento anexado manda
  // por ali; o texto da conversa continua igual.
  const streamChat = async (
    userMessages: { role: string; content: string }[],
    documento?: DocumentoAnalisado | null,
    diagnostico?: boolean,
  ) => {
    const resp = await edgeFunctionFetch("technical-assistant", {
      method: "POST",
      body: JSON.stringify({
        messages: userMessages,
        ...(documento
          ? { customKnowledge: `DOCUMENTO ANEXADO: ${documento.nome}\n\n${documento.conteudo}` }
          : {}),
        // A.11.31: o toggle "Diagnostic Mode" so trocava className. Agora ele
        // chega a funcao e muda o roteiro da resposta.
        ...(diagnostico ? { modo: 'diagnostico' } : {}),
      }),
    });
    if (!resp.ok || !resp.body) {
      // A.11.47: a mensagem da edge ("sem provedor de IA") se perdia atras de
      // um texto generico. Propaga o que a funcao disse, sem vazar detalhe tecnico.
      const corpo = (await resp.json().catch(() => ({}))) as { error?: string };
      throw new Error(corpo.error || "Falha ao conectar com o assistente");
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let assistantContent = "";

    // N44: so eventos SSE completos chegam ao parse (ver sseDataReader).
    const aplicarEvento = (jsonStr: string) => {
      try {
        const parsed = JSON.parse(jsonStr);
        const content = parsed.choices?.[0]?.delta?.content;
        if (!content) return;
        assistantContent += content;
        setLocalMessages(prev => {
          const last = prev[prev.length - 1];
          if (last?.role === "assistant" && last.id.startsWith('temp-')) {
            return [...prev.slice(0, -1), { ...last, content: assistantContent }];
          }
          return [...prev, { id: 'temp-assistant-' + Date.now(), conversation_id: selectedConversationId ?? '', role: "assistant", content: assistantContent, created_at: new Date().toISOString() }];
        });
      } catch {
        // Evento malformado do provedor: ignora so ele, sem derrubar o stream.
      }
    };
    const leitorSse = createSseDataReader(aplicarEvento);

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      leitorSse.push(decoder.decode(value, { stream: true }));
    }
    leitorSse.flush();
    return assistantContent;
  };

  const sendMessage = async (text?: string, documento?: DocumentoAnalisado | null, diagnostico?: boolean) => {
    const messageText = text || input.trim() || (documento ? `Analise o documento anexado: ${documento.nome}` : '');
    if (!messageText || !selectedConversationId) return;
    
    if (localMessages.length === 0) {
      const generatedTitle = messageText.length > 30 ? messageText.slice(0, 30) + "..." : messageText;
      updateConversationTitle.mutate({ id: selectedConversationId, title: generatedTitle });
    }

    const userMsg: TechnicalMessage = { 
      id: 'temp-user-' + Date.now(), 
      conversation_id: selectedConversationId, 
      role: "user", 
      content: messageText, 
      created_at: new Date().toISOString() 
    };
    
    setLocalMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsStreaming(true);
    
    try {
      await addMessage.mutateAsync({ role: "user", content: messageText });
      const assistantResponse = await streamChat(
        [...localMessages, userMsg].map(m => ({ role: m.role, content: m.content })),
        documento,
        diagnostico,
      );
      await addMessage.mutateAsync({ role: "assistant", content: assistantResponse });
    } catch (erro) {
      // A.11.47: o catch engolia a causa e mostrava "Erro no processamento",
      // entao "sem chave do provedor" nao chegava ao usuario nem ao suporte.
      const detalhe = erro instanceof Error ? erro.message : "";
      toast.error(
        detalhe.includes("IA")
          ? detalhe
          : "Erro no processamento. O assistente pode estar sem resposta; tente novamente em instantes.",
      );
    } finally { 
      setIsStreaming(false); 
    }
  };

  const { isOnline } = useNetworkStatus();
<<<<<<< HEAD
  const { saude } = useSaudeAssistente();
  const iaFora = isOnline && (saude === 'sem-provedor' || saude === 'indisponivel');
  const statusOk = isOnline && !iaFora;
=======
  // A.11.47/A.11.48: status do assistente vem do health real da edge, nao do
  // simples fato de o navegador ter rede.
  const { saude: saudeAssistente } = useSaudeAssistente();
  const assistenteOk = isOnline && saudeAssistente === 'operacional';
  const rotuloStatusAssistente = !isOnline
    ? "Status: Offline"
    : saudeAssistente === 'verificando'
      ? "Status: Verificando"
      : saudeAssistente === 'sem-provedor'
        ? "IA Indisponível"
        : assistenteOk
          ? "Status: Online"
          : "Status: Instável";
  const detalheStatusAssistente = !isOnline
    ? "Sem conexão com o servidor"
    : saudeAssistente === 'verificando'
      ? "Checando o assistente"
      : saudeAssistente === 'sem-provedor'
        ? "Provedor de IA não configurado"
        : assistenteOk
          ? "Sincronizado com SPC"
          : "Assistente sem resposta";
>>>>>>> origin/main

  return (
    <MainLayout>
      <div className="flex flex-col h-[calc(100vh-8rem)] gap-4 animate-in fade-in duration-500">
        {/* Sem rede o assistente nao alcanca a edge function: o aviso fixo
            "Status: Online" era mentira e a pergunta ficava sem resposta. */}
        <OfflineOverlay />
        {/* A.18.38: a pagina nao tinha h1 — o assistente aparecia sem titulo
            para leitor de tela. */}
        <h1 className="sr-only">Assistente Técnico</h1>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
<<<<<<< HEAD
            <Badge variant="outline" className={cn("text-[11px] font-black uppercase tracking-widest", statusOk ? "text-primary border-primary/30 bg-primary/10" : "text-destructive border-destructive/40 bg-destructive/10")}>
              {iaFora ? "Status: IA indisponível" : isOnline ? "Status: Online" : "Status: Offline"}
            </Badge>
            <div className="flex items-center gap-1.5">
              <span className={cn("w-2 h-2 rounded-full", statusOk ? "bg-success motion-safe:animate-pulse" : "bg-destructive")} aria-hidden="true"></span>
              {/* A.11.47: o texto diz so o que foi medido: rede do navegador e
                  resposta do assistente (useSaudeAssistente). */}
              <span className="text-[11px] font-bold text-muted-foreground uppercase">{saude === 'sem-provedor' && isOnline ? "Provedor de IA não configurado" : iaFora ? "Assistente sem resposta" : isOnline ? "Conexão com a internet ativa" : "Sem conexão com a internet"}</span>
=======
            <Badge variant="outline" className={cn("text-[11px] font-black uppercase tracking-widest", assistenteOk ? "text-primary border-primary/30 bg-primary/10" : "text-destructive border-destructive/40 bg-destructive/10")}>
              {rotuloStatusAssistente}
            </Badge>
            <div className="flex items-center gap-1.5">
              <span className={cn("w-2 h-2 rounded-full", assistenteOk ? "bg-success motion-safe:animate-pulse" : "bg-destructive")} aria-hidden="true"></span>
              {/* A.11.47: o rotulo fixo antigo afirmava sincronia com o servidor
                  sem checar nada. O texto agora diz so o que o navegador sabe:
                  se ha conexao de rede. A.11.48: e quando ha rede, diz tambem
                  se o assistente respondeu de fato. */}
              <span className="text-[11px] font-bold text-muted-foreground uppercase">{detalheStatusAssistente}</span>
>>>>>>> origin/main
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              className="h-8 text-[10px] font-black uppercase tracking-widest gap-2 bg-background/50 backdrop-blur-sm border-primary/20 hover:bg-primary/5 group"
              disabled={!selectedConversationId || localMessages.length === 0}
              title={!selectedConversationId || localMessages.length === 0 ? 'Selecione uma conversa com mensagens' : 'Baixar o relatorio desta conversa em PDF'}
              onClick={async () => {
                const conversa = conversations.find((c) => c.id === selectedConversationId);
                try {
                  await exportConversationPdf({
                    title: conversa?.title ?? 'Conversa tecnica',
                    messages: localMessages,
                  });
                  toast.success("Relatório SPC gerado", {
                    description: "Download iniciado: " + nomeDoArquivoRelatorioSPC(conversa?.title),
                  });
                } catch (erro) {
                  toast.error("Não foi possível gerar o relatório", {
                    description: erro instanceof Error ? erro.message : "Erro desconhecido",
                  });
                }
              }}            >
              <Printer className="h-3.5 w-3.5 text-primary group-hover:scale-110 transition-transform" />
              Exportar SPC
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              className={cn("h-8 text-[10px] font-black uppercase tracking-widest gap-2", showTelemetry && "text-primary bg-primary/5")}
              onClick={() => setShowTelemetry(!showTelemetry)}
            >
              <LayoutPanelLeft className="h-3.5 w-3.5" />
              {showTelemetry ? "Ocultar Telemetria" : "Mostrar Telemetria"}
            </Button>
          </div>
        </div>
        <div className="flex flex-1 gap-0 min-h-0 overflow-hidden rounded-2xl border border-border/50 bg-card shadow-2xl">
          <ConversationSidebar
            conversations={filteredConversations}
            selectedId={selectedConversationId}
            isLoading={loadingConversations}
            searchQuery={searchQuery}
            dateFilter={dateFilter}
            editingId={editingId}
            editTitle={editTitle}
            isCreating={createConversation.isPending}
            onSearchChange={setSearchQuery}
            onDateFilterChange={setDateFilter}
            onSelect={setSelectedConversationId}
            onNew={handleNewConversation}
            onDelete={handleDeleteConversation}
            onStartEdit={(id, title, e) => { e.stopPropagation(); setEditingId(id); setEditTitle(title); }}
            onSaveEdit={saveTitle}
            onCancelEdit={() => setEditingId(null)}
            onEditTitleChange={setEditTitle}
          />
          <div className="flex-1 flex flex-col min-w-0">
            <ChatArea
            selectedConversationId={selectedConversationId}
            messages={localMessages}
            isStreaming={isStreaming}
            isLoadingMessages={loadingMessages}
            input={input}
            onInputChange={setInput}
            onSend={sendMessage}
            onNewConversation={handleNewConversation}
            isCreating={createConversation.isPending}
            suggestions={techniqueSuggestions}
            saudeAssistente={saudeAssistente}
            />
          </div>

          <AnimatePresence>
            {showTelemetry && (
              <motion.div 
                initial={{ opacity: 0, x: 100, width: 0 }}
                animate={{ opacity: 1, x: 0, width: 288 }}
                exit={{ opacity: 0, x: 100, width: 0 }}
                className="hidden xl:flex flex-col"
              >
                <TechnicalTelemetryPanel />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </MainLayout>
  );
};

export default TechnicalAssistantPage;