import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth';
import { logger } from '@/lib/logger';

/**
 * A.11.18: o 👍/👎 das respostas do assistente tecnico era apenas estado de tela
 * (ChatMessage.tsx mudava a cor e nada era gravado). Agora o voto fica em
 * `technical_message_feedback`, um por operador por mensagem, e volta marcado
 * quando a conversa e reaberta.
 */
export type AvaliacaoResposta = 'up' | 'down';

export interface VotoResposta {
  message_id: string;
  rating: AvaliacaoResposta;
}

const QUERY_KEY = 'technical-message-feedback';

export const useTechnicalMessageFeedback = (conversationId: string | null) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;

  const { data: feedbacks = [] } = useQuery({
    queryKey: [QUERY_KEY, conversationId, userId],
    queryFn: async () => {
      if (!conversationId || !userId) return [];

      const { data, error } = await supabase
        .from('technical_message_feedback')
        .select('message_id, rating, technical_messages!inner(conversation_id)')
        .eq('technical_messages.conversation_id', conversationId)
        .eq('user_id', userId);

      if (error) {
        // Sem os votos salvos a conversa continua utilizavel: so registra.
        logger.warn('Falha ao carregar avaliacoes das respostas', error, 'useTechnicalMessageFeedback');
        return [];
      }

      return (data ?? []).map((linha) => ({
        message_id: linha.message_id as string,
        rating: linha.rating as AvaliacaoResposta,
      })) satisfies VotoResposta[];
    },
    enabled: Boolean(conversationId && userId),
    staleTime: 60_000,
  });

  const votos = new Map(feedbacks.map((voto) => [voto.message_id, voto.rating]));

  const votar = useMutation({
    mutationFn: async ({ messageId, rating }: { messageId: string; rating: AvaliacaoResposta }) => {
      if (!userId) throw new Error('Sessao ausente: entre novamente para avaliar a resposta.');

      const { error } = await supabase
        .from('technical_message_feedback')
        .upsert(
          {
            message_id: messageId,
            user_id: userId,
            rating,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'message_id,user_id' },
        );

      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
    },
    onError: (error) => {
      logger.warn('Falha ao gravar avaliacao da resposta', error, 'useTechnicalMessageFeedback');
    },
  });

  return { votos, votar };
};
