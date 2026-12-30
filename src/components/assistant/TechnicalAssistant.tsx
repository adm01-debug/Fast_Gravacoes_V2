
import { useState, useRef, useEffect } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  Bot,
  Send,
  User,
  Loader2,
  Sparkles,
  Zap,
  Printer,
  Sun,
  Flame,
  Scissors,
  X
} from "lucide-react";
import { showErrorToast } from "@/lib/errorHandling";
import { edgeFunctionFetch } from "@/lib/edgeFunctionFetch";
import { useTechnicalConversations, useTechnicalMessages } from "@/hooks/useTechnicalConversations";
import { Trash2, History, Plus } from "lucide-react";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const techniqueSuggestions = [
  { label: "Fiber Laser", icon: Zap, question: "Quais são os parâmetros ideais para gravar aço inox com Fiber Laser?" },
  { label: "Serigrafia", icon: Printer, question: "Como preparar uma tela de serigrafia têxtil?" },
  { label: "Sublimação", icon: Sun, question: "Qual temperatura e tempo para sublimação em canecas?" },
  { label: "Hot Stamping", icon: Flame, question: "Como funciona o processo de hot stamping?" },
  { label: "DTF", icon: Sparkles, question: "Qual a diferença entre DTF têxtil e DTF UV?" },
  { label: "Corte", icon: Scissors, question: "Como ajustar a pressão da lâmina no plotter de recorte?" },
];

interface TechnicalAssistantProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TechnicalAssistant = ({ isOpen, onClose }: TechnicalAssistantProps) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  // A.11.9: o chat flutuante vivia em estado local — fechar a janela ou
  // recarregar a pagina apagava a conversa inteira. As conversas e mensagens
  // agora ficam nas tabelas technical_conversations / technical_messages, as
  // mesmas que a pagina do assistente usa.
  // `null` = ainda nao escolheu: usa a conversa mais recente salva. Assim o
  // painel reabre com o historico e nao com a tela de boas-vindas.
  const [conversationId, setConversationId] = useState<string | null>(null);
  // "Nova conversa" precisa zerar a tela sem cair de volta na mais recente.
  const [novaConversa, setNovaConversa] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const { conversations, createConversation, deleteConversation } = useTechnicalConversations();

  const conversaAtiva = novaConversa ? conversationId : (conversationId ?? conversations[0]?.id ?? null);
  const { messages: mensagensSalvas, addMessage } = useTechnicalMessages(conversaAtiva);

  // As mensagens da conversa carregada substituem a tela local assim que
  // chegam (ajuste no render, nao em efeito).
  const [salvasAplicadas, setSalvasAplicadas] = useState(mensagensSalvas);
  if (salvasAplicadas !== mensagensSalvas) {
    setSalvasAplicadas(mensagensSalvas);
    setMessages(mensagensSalvas.map((m) => ({ role: m.role, content: m.content })));
  }

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const streamChat = async (userMessages: Message[]): Promise<string> => {
    const resp = await edgeFunctionFetch("technical-assistant", {
      method: "POST",
      body: JSON.stringify({ messages: userMessages }),
    });

    if (resp.status === 429) {
      throw new Error("Limite de requisições excedido. Aguarde um momento.");
    }
    if (resp.status === 402) {
      throw new Error("Créditos esgotados. Contate o administrador.");
    }
    if (!resp.ok || !resp.body) {
      throw new Error("Falha ao conectar com o assistente");
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let textBuffer = "";
    // Use an array accumulator to avoid mutating a `let` variable inside a
    // closure — the React Compiler requires local variables used in closures to
    // be treated as immutable values.
    const contentChunks: string[] = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      textBuffer += decoder.decode(value, { stream: true });

      let newlineIndex: number;
      while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
        let line = textBuffer.slice(0, newlineIndex);
        textBuffer = textBuffer.slice(newlineIndex + 1);

        if (line.endsWith("\r")) line = line.slice(0, -1);
        if (line.startsWith(":") || line.trim() === "") continue;
        if (!line.startsWith("data: ")) continue;

        const jsonStr = line.slice(6).trim();
        if (jsonStr === "[DONE]") break;

        try {
          const parsed = JSON.parse(jsonStr);
          const content = parsed.choices?.[0]?.delta?.content as string | undefined;
          if (content) {
            contentChunks.push(content);
            const assistantContent = contentChunks.join("");
            setMessages(prev => {
              const last = prev[prev.length - 1];
              if (last?.role === "assistant") {
                return prev.map((m, i) =>
                  i === prev.length - 1 ? { ...m, content: assistantContent } : m
                );
              }
              return [...prev, { role: "assistant", content: assistantContent }];
            });
          }
        } catch {
          textBuffer = line + "\n" + textBuffer;
          break;
        }
      }
    }
    return contentChunks.join("");
  };

  const sendMessage = async (text?: string) => {
    const messageText = text || input.trim();
    if (!messageText) return;

    const userMsg: Message = { role: "user", content: messageText };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInput("");
    setIsLoading(true);

    try {
      // Grava antes de chamar a IA: se a resposta falhar, a pergunta do usuario
      // nao se perde ao fechar o painel.
      let idConversa = conversaAtiva;
      if (!idConversa) {
        const criada = await createConversation.mutateAsync(messageText.slice(0, 30));
        idConversa = criada.id;
        setNovaConversa(true);
        setConversationId(criada.id);
      }
      await addMessage.mutateAsync({ role: 'user', content: messageText });

      const resposta = await streamChat(updatedMessages);
      if (resposta && idConversa) {
        await addMessage.mutateAsync({ role: 'assistant', content: resposta });
      }
    } catch (error) {
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro ao processar mensagem');
      // Remove the failed assistant message if any
      setMessages(prev => {
        if (prev[prev.length - 1]?.role === "assistant" && !prev[prev.length - 1].content) {
          return prev.slice(0, -1);
        }
        return prev;
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <Card className="w-full max-w-2xl h-[80vh] flex flex-col glass-card border-border/50">
        <CardHeader className="pb-3 border-b border-border/50">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-gradient-to-br from-primary/20 to-purple-500/20">
                <Bot className="h-5 w-5 text-primary" />
              </div>
              Assistente Técnico IA
              <Badge variant="secondary" className="ml-2">Beta</Badge>
            </CardTitle>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowHistory((v) => !v)}
                title="Conversas anteriores"
                aria-label="Conversas anteriores"
              >
                <History className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => { setNovaConversa(true); setConversationId(null); setMessages([]); }}
                title="Nova conversa"
                aria-label="Nova conversa"
              >
                <Plus className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Tire dúvidas sobre técnicas de gravação, máquinas, insumos e processos
          </p>
          {showHistory && (
            <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-border/50 divide-y divide-border/40">
              {conversations.length === 0 ? (
                <p className="p-3 text-xs text-muted-foreground">Nenhuma conversa salva ainda.</p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    className={`flex items-center gap-2 px-3 py-2 text-sm ${c.id === conversaAtiva ? 'bg-primary/10' : ''}`}
                  >
                    <button
                      type="button"
                      className="flex-1 truncate text-left hover:underline"
                      onClick={() => { setNovaConversa(true); setConversationId(c.id); setShowHistory(false); }}
                    >
                      {c.title}
                      <span className="ml-2 text-[10px] text-muted-foreground">
                        {new Date(c.updated_at).toLocaleDateString('pt-BR')}
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      aria-label={`Excluir conversa ${c.title}`}
                      onClick={async () => {
                        await deleteConversation.mutateAsync(c.id);
                        if (c.id === conversaAtiva) { setNovaConversa(true); setConversationId(null); setMessages([]); }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          )}
        </CardHeader>

        <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
          <ScrollArea className="flex-1 p-4" ref={scrollRef}>
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="text-center py-8">
                  <div className="p-4 rounded-full bg-gradient-to-br from-primary/10 to-purple-500/10 w-fit mx-auto mb-4">
                    <Sparkles className="h-8 w-8 text-primary" />
                  </div>
                  <h3 className="text-lg font-medium text-foreground mb-2">
                    Como posso ajudar?
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Sou especialista em técnicas de gravação e personalização.
                    Pergunte sobre Fiber Laser, Serigrafia, Sublimação, DTF, Tampografia e muito mais!
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {techniqueSuggestions.map((suggestion, index) => (
                    <Button
                      key={index}
                      variant="outline"
                      className="h-auto py-3 px-4 justify-start text-left hover:bg-primary/5"
                      onClick={() => sendMessage(suggestion.question)}
                    >
                      <suggestion.icon className="h-4 w-4 mr-2 flex-shrink-0" />
                      <span className="text-xs">{suggestion.label}</span>
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((message, index) => (
                  <div
                    key={index}
                    className={`flex gap-3 ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {message.role === "assistant" && (
                      <div className="p-2 rounded-lg bg-primary/20 h-fit">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] p-3 rounded-lg ${
                        message.role === "user"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted/50 text-foreground"
                      }`}
                    >
                      <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    </div>
                    {message.role === "user" && (
                      <div className="p-2 rounded-lg bg-muted h-fit">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}
                {isLoading && messages[messages.length - 1]?.role === "user" && (
                  <div className="flex gap-3">
                    <div className="p-2 rounded-lg bg-primary/20 h-fit">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                    <div className="bg-muted/50 p-3 rounded-lg">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                  </div>
                )}
              </div>
            )}
          </ScrollArea>

          <div className="p-4 border-t border-border/50">
            <div className="flex gap-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Digite sua dúvida técnica..."
                className="min-h-[44px] max-h-32 resize-none"
                disabled={isLoading}
              />
              <Button
                onClick={() => sendMessage()}
                disabled={isLoading || !input.trim()}
                className="shrink-0"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
