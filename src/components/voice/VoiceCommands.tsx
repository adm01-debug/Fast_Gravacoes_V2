/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useEffect, useCallback, useRef, forwardRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Volume2, Loader2, X, MessageCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  acaoDeBusca,
  acaoDeCriarOrdem,
  podeAcessarRota,
  respostaDeEficienciaDeMaquina,
  respostaDeJobsEmProducao,
  resolverDestinoDeVoz,
} from '@/lib/comandosDeVoz';

interface VoiceCommand {
  pattern: RegExp;
  action: (matches: RegExpMatchArray) => void;
  description: string;
}

interface UseVoiceCommandsOptions {
  commands: VoiceCommand[];
  continuous?: boolean;
  language?: string;
  onTranscript?: (transcript: string) => void;
}

export function useVoiceCommands({
  commands,
  continuous = false,
  language = 'pt-BR',
  onTranscript,
}: UseVoiceCommandsOptions) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isSupported, setIsSupported] = useState(false);
  interface SpeechRecognitionResult {
    isFinal: boolean;
    [index: number]: { transcript: string };
  }
  interface SpeechRecognitionEventLike {
    resultIndex: number;
    results: SpeechRecognitionResult[];
  }
  interface SpeechRecognitionErrorEventLike {
    error?: string;
    message?: string;
  }
  interface SpeechRecognitionInstance {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    onresult: ((event: SpeechRecognitionEventLike) => void) | null;
    onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  }
  type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRecognitionAPI = w.SpeechRecognition || w.webkitSpeechRecognition;
    setIsSupported(!!SpeechRecognitionAPI);

    if (SpeechRecognitionAPI) {
      recognitionRef.current = new SpeechRecognitionAPI();
      recognitionRef.current.continuous = continuous;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = language;

      recognitionRef.current.onresult = (event: SpeechRecognitionEventLike) => {
        const current = event.resultIndex;
        const result = event.results[current];
        const transcriptText = result[0].transcript.toLowerCase();

        setTranscript(transcriptText);
        onTranscript?.(transcriptText);

        if (result.isFinal) {
          // Match commands
          for (const command of commands) {
            const matches = transcriptText.match(command.pattern);
            if (matches) {
              command.action(matches);
              break;
            }
          }
        }
      };

      recognitionRef.current.onerror = () => {
        setIsListening(false);
        toast({
          title: 'Erro no reconhecimento de voz',
          description: 'Não foi possível processar sua voz.',
          variant: 'destructive',
        });
      };

      recognitionRef.current.onend = () => {
        if (!continuous) {
          setIsListening(false);
        }
      };
    }

    return () => {
      recognitionRef.current?.stop();
    };
  }, [commands, continuous, language, onTranscript, toast]);

  const startListening = useCallback(() => {
    if (!recognitionRef.current) return;
    setTranscript('');
    recognitionRef.current.start();
    setIsListening(true);
  }, []);

  const stopListening = useCallback(() => {
    if (!recognitionRef.current) return;
    recognitionRef.current.stop();
    setIsListening(false);
  }, []);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  return {
    isListening,
    transcript,
    isSupported,
    startListening,
    stopListening,
    toggleListening,
  };
}

// Voice Button Component
export const VoiceButton = forwardRef<HTMLDivElement, {
  onCommand?: (transcript: string) => void;
  className?: string;
}>(function VoiceButton({
  onCommand,
  className,
}, _ref) {
  const [showFeedback, setShowFeedback] = useState(false);
  const [lastCommand, setLastCommand] = useState('');
  const { speak } = useVoiceFeedback();
  const navigate = useNavigate();
  const { role } = useAuth();
  // A.18b.138: a resposta de "quantos jobs em produção" era o número fixo 8.
  // A contagem sai do banco na hora do comando (o botão de voz aparece em 12
  // telas; carregar o painel inteiro do operador em todas elas seria caro).
  const contagemEmProducao = useQuery({
    queryKey: ['voice', 'jobs-em-producao'],
    enabled: false,
    staleTime: 15_000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('jobs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'production');
      if (error) throw error;
      return count ?? 0;
    },
  });

  const commands: VoiceCommand[] = [
    {
      pattern: /(?:ir para|abrir|navegar para) (.+)/i,
      action: (matches) => {
        const destino = resolverDestinoDeVoz(matches[1]);
        if (!destino) {
          setLastCommand(`Não encontrei a tela "${matches[1]}". Diga "ajuda" para ver os comandos.`);
          return;
        }
        if (!podeAcessarRota(destino, role)) {
          setLastCommand(`A tela ${destino.label} é restrita ao seu perfil.`);
          return;
        }
        navigate(destino.path);
        setLastCommand(`Abrindo ${destino.label}.`);
        onCommand?.(`navigate:${destino.path}`);
      },
      description: 'Navegar para uma página',
    },
    {
      pattern: /(?:buscar|pesquisar|procurar) (.+)/i,
      action: (matches) => {
        const query = matches[1];
        const acao = acaoDeBusca(query, role);
        if (acao.aviso) {
          setLastCommand(acao.aviso);
        } else if (acao.path) {
          navigate(acao.path);
          setLastCommand(`Mostrando as ordens com "${query.trim()}".`);
        } else {
          setLastCommand(`Buscando: ${query}`);
        }
        onCommand?.(`search:${query}`);
      },
      description: 'Buscar algo',
    },
    {
      pattern: /(?:criar|novo|adicionar) (.+)/i,
      action: (matches) => {
        const item = matches[1];
        const acao = acaoDeCriarOrdem(role);
        if (acao.aviso) {
          setLastCommand(acao.aviso);
        } else if (acao.path) {
          navigate(acao.path);
          setLastCommand('Abrindo o formulário de nova ordem.');
        } else {
          setLastCommand(`Criando: ${item}`);
        }
        onCommand?.(`create:${item}`);
      },
      description: 'Criar novo item',
    },
    {
      pattern: /(?:qual a eficiência da máquina|status da máquina) (.+)/i,
      action: (matches) => {
        const machine = matches[1];
        // A.18b.138: a resposta era "92% de eficiência e nenhum alerta" fixos.
        setLastCommand(respostaDeEficienciaDeMaquina(machine));
        onCommand?.(`query:efficiency:${machine}`);
      },
      description: 'Consultar status de máquina',
    },
    {
      pattern: /(?:quantos jobs|o que tem) em produção/i,
      action: () => {
        void contagemEmProducao
          .refetch()
          .then(({ data, error }) => {
            if (error || data === undefined) {
              setLastCommand('Não consegui consultar as OS em produção agora.');
              return;
            }
            setLastCommand(respostaDeJobsEmProducao(data));
          });
        onCommand?.('query:jobs_in_production');
      },
      description: 'Consultar jobs ativos',
    },
    {
      pattern: /(?:ativar mapa de carga|ver carga)/i,
      action: () => {
        // O mapa de carga vive no Gêmeo Digital, restrito a coordenação.
        const destino = resolverDestinoDeVoz('mapa de carga');
        if (destino && podeAcessarRota(destino, role)) {
          navigate(destino.path);
          setLastCommand('Abrindo o mapa de carga no gêmeo digital.');
        } else {
          setLastCommand('O mapa de carga fica no Gêmeo Digital, restrito à coordenação e gerência.');
        }
        onCommand?.('heatmap:load');
      },
      description: 'Ativar mapa de carga',
    },
    {
      pattern: /(?:ativar mapa térmico|ver temperatura)/i,
      action: () => {
        // Não existe leitura de temperatura por máquina no sistema; diz a
        // verdade em vez de afirmar que ligou uma visão inexistente.
        setLastCommand('O sistema ainda não registra temperatura por máquina.');
        onCommand?.('heatmap:temp');
      },
      description: 'Ativar mapa térmico',
    },
    {
      pattern: /(?:ajuda|help|comandos)/i,
      action: () => {
        setShowFeedback(true);
      },
      description: 'Mostrar ajuda',
    },
  ];

  const { isListening, transcript, isSupported, toggleListening } = useVoiceCommands({
    commands,
    onTranscript: (t) => {
      if (t.length > 0) {
        setShowFeedback(true);
      }
    },
  });

  useEffect(() => {
    if (!isListening && showFeedback) {
      const timer = setTimeout(() => setShowFeedback(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [isListening, showFeedback]);

  useEffect(() => {
    if (lastCommand && !isListening) {
      const timer = setTimeout(() => speak(lastCommand), 500);
      return () => clearTimeout(timer);
    }
  }, [lastCommand, isListening, speak]);

  if (!isSupported) return null;

  return (
    <div className={cn('relative', className)}>
      <Button
        size="icon"
        variant={isListening ? 'default' : 'outline'}
        aria-label={isListening ? 'Parar comando de voz' : 'Ativar comando de voz'}
        aria-pressed={isListening}
        onClick={toggleListening}
        className={cn(
          'relative transition-all',
          isListening && 'motion-safe:animate-pulse'
        )}
      >
        {isListening ? (
          <Mic className="h-4 w-4" />
        ) : (
          <MicOff className="h-4 w-4" />
        )}

        {isListening && (
          <motion.div
            className="absolute inset-0 rounded-md border-2 border-primary"
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          />
        )}
      </Button>

      <AnimatePresence>
        {showFeedback && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute bottom-full mb-2 right-0 w-64 bg-card border rounded-xl shadow-lg p-4 z-50"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium flex items-center gap-2">
                {isListening ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Ouvindo...
                  </>
                ) : (
                  <>
                    <MessageCircle className="h-4 w-4" />
                    Comando
                  </>
                )}
              </span>
              <button onClick={() => setShowFeedback(false)} aria-label="Fechar feedback de voz">
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>

            {transcript && (
              <p className="text-sm text-muted-foreground italic mb-2">
                "{transcript}"
              </p>
            )}

            {lastCommand && (
              <p className="text-sm text-chart-2">
                {lastCommand}
              </p>
            )}

            {!transcript && !lastCommand && (
              <div className="text-xs text-muted-foreground space-y-1">
                <p>Comandos disponíveis:</p>
                <ul className="list-disc list-inside">
                  <li>"Ir para [página]"</li>
                  <li>"Buscar [termo]"</li>
                  <li>"Criar [item]"</li>
                </ul>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

// Voice Feedback (Text-to-Speech)
export function useVoiceFeedback() {
  const speak = useCallback((text: string, options?: { lang?: string; rate?: number; pitch?: number; volume?: number }) => {
    if (!window.speechSynthesis) return;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = options?.lang || 'pt-BR';
    utterance.rate = options?.rate || 1;
    utterance.pitch = options?.pitch || 1;
    utterance.volume = options?.volume || 1;

    window.speechSynthesis.speak(utterance);
  }, []);

  const stop = useCallback(() => {
    window.speechSynthesis?.cancel();
  }, []);

  return { speak, stop };
}

// Voice Feedback Button
export function VoiceFeedbackButton({ text }: { text: string }) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const { speak, stop } = useVoiceFeedback();

  const handleClick = () => {
    if (isSpeaking) {
      stop();
      setIsSpeaking(false);
    } else {
      speak(text);
      setIsSpeaking(true);

      // Reset after speaking
      const duration = (text.length / 10) * 1000;
      setTimeout(() => setIsSpeaking(false), duration);
    }
  };

  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={handleClick}
      className="h-8 w-8"
      title={isSpeaking ? 'Parar' : 'Ouvir'} aria-label={isSpeaking ? 'Parar' : 'Ouvir'}
    >
      <Volume2 className={cn('h-4 w-4', isSpeaking && 'text-primary motion-safe:animate-pulse')} />
    </Button>
  );
}

export default useVoiceCommands;
