import { useState, useEffect, useRef, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { useAuth } from '@/features/auth';
import { MessageCircle, Send, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { logger } from '@/lib/logger';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

interface ChatMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  message: string;
  channel: string;
  created_at: string;
}

interface QuickChatProps {
  channel?: string;
  compact?: boolean;
}

export function QuickChat({ channel = 'general', compact = false }: QuickChatProps) {
  const { user, profile } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // A.8.61: `.limit(100)` com `ascending: true` devolvia as 100 mensagens MAIS
  // ANTIGAS do canal — quem entrava num chat movimentado via o comeco da
  // conversa e nunca a ultima. Agora carrega as 100 mais recentes (ordem
  // decrescente no banco, invertida na tela) e o botao "Carregar anteriores"
  // pagina para tras.
  const PAGE_SIZE = 100;

  const loadLatest = useCallback(async () => {
    const { data, error } = await supabase
      .from('chat_messages')
      .select('*')
      .eq('channel', channel)
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE);
    if (error) {
      logger.error('Falha ao carregar mensagens do chat', error);
      return;
    }
    const pagina = (data ?? []) as ChatMessage[];
    setMessages([...pagina].reverse());
    setHasMore(pagina.length === PAGE_SIZE);
  }, [channel]);

  const loadOlder = useCallback(async () => {
    if (isLoadingMore || messages.length === 0) return;
    setIsLoadingMore(true);
    const { data, error } = await supabase
      .from('chat_messages')
      .select('*')
      .eq('channel', channel)
      .lt('created_at', messages[0].created_at)
      .order('created_at', { ascending: false })
      .limit(PAGE_SIZE);
    setIsLoadingMore(false);
    if (error) {
      logger.error('Falha ao carregar mensagens anteriores', error);
      return;
    }
    const anteriores = ((data ?? []) as ChatMessage[]).reverse();
    setMessages((prev) => [...anteriores, ...prev]);
    setHasMore(anteriores.length === PAGE_SIZE);
  }, [channel, isLoadingMore, messages]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount de fonte externa (Supabase); reexecuta ao trocar de canal.
    void loadLatest();
  }, [loadLatest]);

  // Canal compartilhado (registry): trocar de canal no seletor nao reinicia
  // a conexao inteira, e o mesmo canal nao e aberto duas vezes na tela.
  useRealtimeChannel(
    `chat-${channel}`,
    [{ event: 'INSERT', table: 'chat_messages', filter: `channel=eq.${channel}` }],
    (payload) => {
      setMessages(prev => [...prev, payload.new as ChatMessage]);
    },
  );

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = useCallback(async () => {
    if (!newMessage.trim() || !user || isSending) return;
    setIsSending(true);
    try {
      await supabase.from('chat_messages').insert({
        sender_id: user.id,
        sender_name: profile?.full_name || 'Usuário',
        message: newMessage.trim(),
        channel,
      });
      setNewMessage('');
    } catch (err) {
      logger.error('Falha ao enviar mensagem do chat', err, 'QuickChat');
      toast.error('Não foi possível enviar a mensagem');
    } finally {
      setIsSending(false);
    }
  }, [newMessage, user, profile, channel, isSending]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <Card className="glass-card flex flex-col" style={{ height: compact ? '300px' : '450px' }}>
      <CardHeader className="pb-2 shrink-0">
        <CardTitle className="text-base flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-primary" />
          Chat Rápido
          <Badge variant="secondary" className="text-xs ml-auto gap-1">
            <Users className="h-3 w-3" />
            {channel === 'general' ? 'Geral' : channel}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col min-h-0 pb-3">
        {/* Messages */}
        <ScrollArea className="flex-1 mb-2" ref={scrollRef}>
          <div className="space-y-2 pr-2">
            {hasMore && (
              <div className="text-center pb-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs"
                  onClick={() => void loadOlder()}
                  disabled={isLoadingMore}
                >
                  {isLoadingMore ? 'Carregando...' : 'Carregar mensagens anteriores'}
                </Button>
              </div>
            )}
            {messages.length === 0 && (
              <div className="text-center text-muted-foreground text-sm py-8">
                <MessageCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>Nenhuma mensagem ainda</p>
                <p className="text-xs">Envie a primeira!</p>
              </div>
            )}
            {messages.map(msg => {
              const isMe = msg.sender_id === user?.id;
              return (
                <div key={msg.id} className={cn('flex flex-col', isMe ? 'items-end' : 'items-start')}>
                  <div className={cn(
                    'max-w-[80%] px-3 py-2 rounded-lg text-sm',
                    isMe
                      ? 'bg-primary text-primary-foreground rounded-br-none'
                      : 'bg-muted rounded-bl-none'
                  )}>
                    {!isMe && (
                      <p className="text-xs font-semibold mb-0.5 opacity-80">{msg.sender_name}</p>
                    )}
                    <p>{msg.message}</p>
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-0.5 px-1">
                    {format(new Date(msg.created_at), 'HH:mm', { locale: ptBR })}
                  </span>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        {/* Input */}
        <div className="flex gap-2 shrink-0">
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Digite uma mensagem..."
            className="text-sm"
            disabled={!user}
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!newMessage.trim() || isSending}
            className="shrink-0" aria-label={'Enviar mensagem'}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
