import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Layers } from 'lucide-react';
import {
  AvatarSkeleton,
  ButtonLoader,
  DotsLoader,
  FadeTransition,
  InlineLoader,
  LoadingOverlay,
  PageLoader,
  ProgressLoader,
  PulseLoader,
  ShimmerSkeleton,
  ScaleFade,
  SlideTransition,
  TextSkeleton,
} from '@/components/loading';

// A.18b.14/A.18b.29: estes componentes existiam em `src/components/loading` sem
// nenhum importador. A pagina de design system e o lugar onde a biblioteca
// aparece montada: aqui eles mostram o comportamento real em vez de cada tela
// repetir `Loader2 animate-spin` na mao.
export function LoadersSection() {
  const [carregandoBotao, setCarregandoBotao] = useState(false);
  const [comOverlay, setComOverlay] = useState(false);
  const [transicaoVisivel, setTransicaoVisivel] = useState(true);
  const [paginaCarregando, setPaginaCarregando] = useState(false);

  const simularPorUmInstante = (setter: (valor: boolean) => void) => {
    setter(true);
    setTimeout(() => setter(false), 1800);
  };

  return (
    <Card className="card-interactive card-shine">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-primary" />
          Loaders e transicoes da biblioteca
        </CardTitle>
        <CardDescription>
          Componentes de <code>src/components/loading</code> que o sistema usa em vez de repetir markup em cada tela
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Indicadores</h4>
          <div className="flex flex-wrap items-center gap-8">
            <div className="space-y-2 text-center">
              <DotsLoader />
              <p className="text-xs text-muted-foreground">DotsLoader</p>
            </div>
            <div className="space-y-2 text-center">
              <PulseLoader />
              <p className="text-xs text-muted-foreground">PulseLoader</p>
            </div>
            <div className="space-y-2">
              <InlineLoader text="InlineLoader" />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Progresso</h4>
          <ProgressLoader indeterminate />
          <ProgressLoader progress={40} showPercentage />
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Botao com estado de envio</h4>
          <Button onClick={() => simularPorUmInstante(setCarregandoBotao)}>
            <ButtonLoader isLoading={carregandoBotao} loadingText="Enviando...">Enviar</ButtonLoader>
          </Button>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Esqueletos</h4>
          <div className="space-y-3">
            <ShimmerSkeleton className="h-4 w-2/3" />
            <TextSkeleton lines={2} />
            <AvatarSkeleton size="md" />
          </div>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Sobreposicao e pagina inteira</h4>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => setComOverlay((v) => !v)}>
              {comOverlay ? 'Esconder' : 'Mostrar'} LoadingOverlay
            </Button>
            <Button variant="outline" onClick={() => simularPorUmInstante(setPaginaCarregando)}>
              Mostrar PageLoader
            </Button>
          </div>
          <LoadingOverlay isLoading={comOverlay}>
            <div className="rounded-lg border p-6 text-sm text-muted-foreground">
              O conteudo continua montado embaixo; o overlay cobre enquanto a operacao assincrona roda.
            </div>
          </LoadingOverlay>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Transicoes</h4>
          <Button variant="outline" onClick={() => setTransicaoVisivel((v) => !v)}>
            {transicaoVisivel ? 'Esconder' : 'Mostrar'} bloco
          </Button>
          <div className="min-h-[72px]">
            <SlideTransition show={transicaoVisivel} direction="up">
              <ScaleFade show={transicaoVisivel}>
                {/* A.18b/A0833: o FadeTransition era o unico da familia sem
                    consumidor. Entra na vitrine junto dos outros dois, com o
                    mesmo botao, mostrando o fade puro. */}
                <FadeTransition show={transicaoVisivel} duration={0.35}>
                  <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm">
                    Bloco animado por SlideTransition + ScaleFade + FadeTransition
                  </div>
                </FadeTransition>
              </ScaleFade>
            </SlideTransition>
          </div>
        </div>
      </CardContent>

      {paginaCarregando && <PageLoader message="Carregando dados..." />}
    </Card>
  );
}
