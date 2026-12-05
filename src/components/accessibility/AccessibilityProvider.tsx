import * as React from "react";

interface LiveRegionContextType {
  announce: (message: string, priority?: 'polite' | 'assertive') => void;
}

const LiveRegionContext = React.createContext<LiveRegionContextType | null>(null);

export function useLiveAnnounce(): (message: string, priority?: 'polite' | 'assertive') => void {
  const context = React.useContext(LiveRegionContext);
  if (!context) {
    return () => {};
  }
  return context.announce;
}

interface AccessibilityProviderProps {
  children: React.ReactNode;
}

export function AccessibilityProvider({ children }: AccessibilityProviderProps): JSX.Element {
  const [politeMessage, setPoliteMessage] = React.useState('');
  const [assertiveMessage, setAssertiveMessage] = React.useState('');
  const politeTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const assertiveTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const announce = React.useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (priority === 'assertive') {
      if (assertiveTimeoutRef.current) clearTimeout(assertiveTimeoutRef.current);
      setAssertiveMessage(message);
      assertiveTimeoutRef.current = setTimeout(() => setAssertiveMessage(''), 1000);
    } else {
      if (politeTimeoutRef.current) clearTimeout(politeTimeoutRef.current);
      setPoliteMessage(message);
      politeTimeoutRef.current = setTimeout(() => setPoliteMessage(''), 1000);
    }
  }, []);

  React.useEffect(() => {
    return () => {
      if (politeTimeoutRef.current) clearTimeout(politeTimeoutRef.current);
      if (assertiveTimeoutRef.current) clearTimeout(assertiveTimeoutRef.current);
    };
  }, []);

  // Trabalho do outro agente em copilot/e2e-titulo-unico-261204: existia um
  // `useKeyboardNavigation` que detectava uso de Tab e nunca era consumido.
  // Aqui ele tem efeito real: marca o documento quando quem navega esta no
  // teclado, ligando o anel de foco nos estilos globais.
  const usaTeclado = useUsuarioDeTeclado();

  return (
    <LiveRegionContext.Provider value={{ announce }}>
      {children}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {politeMessage}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {assertiveMessage}
      </div>
    </LiveRegionContext.Provider>
  );
}

/**
 * Detecta se a pessoa esta navegando pelo teclado: marca `data-input-modality`
 * no documento. A classe `.keyboard-nav` e usada pelos estilos para tornar o
 * foco mais visivel apenas nesse caso (quem usa mouse nao ve o anel "piscando").
 */
function useUsuarioDeTeclado(): boolean {
  const [usaTeclado, setUsaTeclado] = React.useState(false);

  React.useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === 'Tab') setUsaTeclado(true);
    };
    const aoClicar = () => setUsaTeclado(false);

    window.addEventListener('keydown', aoTeclar);
    window.addEventListener('mousedown', aoClicar);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
      window.removeEventListener('mousedown', aoClicar);
    };
  }, []);

  React.useEffect(() => {
    const raiz = document.documentElement;
    raiz.setAttribute('data-input-modality', usaTeclado ? 'keyboard' : 'pointer');
    return () => raiz.removeAttribute('data-input-modality');
  }, [usaTeclado]);

  return usaTeclado;
}
