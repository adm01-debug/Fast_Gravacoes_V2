import { describe, it, expect, vi, afterEach } from 'vitest';
import { observarAtualizacaoDoWorker } from './useServiceWorkerUpdate';

type Listener = () => void;

class WorkerFalso {
  state: ServiceWorkerState = 'installing';
  private listeners = new Map<string, Listener[]>();
  addEventListener(tipo: string, fn: Listener) {
    this.listeners.set(tipo, [...(this.listeners.get(tipo) ?? []), fn]);
  }
  mudarEstado(estado: ServiceWorkerState) {
    this.state = estado;
    this.listeners.get('statechange')?.forEach((fn) => fn());
  }
}

class RegistrationFalsa {
  waiting: WorkerFalso | null = null;
  installing: WorkerFalso | null = null;
  private listeners = new Map<string, Listener[]>();
  addEventListener(tipo: string, fn: Listener) {
    this.listeners.set(tipo, [...(this.listeners.get(tipo) ?? []), fn]);
  }
  dispararUpdateFound() {
    this.listeners.get('updatefound')?.forEach((fn) => fn());
  }
}

function comController(controller: unknown) {
  Object.defineProperty(navigator, 'serviceWorker', { value: { controller }, configurable: true });
}

function registrar(registration: unknown) {
  return registration as unknown as ServiceWorkerRegistration;
}

function worker(w: WorkerFalso) {
  return w as unknown as ServiceWorker;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('observarAtualizacaoDoWorker (A.19.59)', () => {
  it('avisa quando um build novo termina de instalar em aba ja controlada', () => {
    comController({});
    const registration = new RegistrationFalsa();
    const pronto = vi.fn();
    observarAtualizacaoDoWorker(registrar(registration), pronto);

    const novo = new WorkerFalso();
    registration.installing = novo;
    registration.dispararUpdateFound();
    expect(pronto).not.toHaveBeenCalled();

    novo.mudarEstado('installed');
    expect(pronto).toHaveBeenCalledTimes(1);
  });

  it('nao avisa na primeira instalacao (aba ainda sem controller)', () => {
    comController(null);
    const registration = new RegistrationFalsa();
    const pronto = vi.fn();
    observarAtualizacaoDoWorker(registrar(registration), pronto);

    const primeiro = new WorkerFalso();
    registration.installing = primeiro;
    registration.dispararUpdateFound();
    primeiro.mudarEstado('installed');
    expect(pronto).not.toHaveBeenCalled();
  });

  it('avisa quando a atualizacao ja estava esperando ao montar', () => {
    comController({});
    const registration = new RegistrationFalsa();
    const esperando = new WorkerFalso();
    esperando.state = 'installed';
    registration.waiting = esperando;
    const pronto = vi.fn();

    observarAtualizacaoDoWorker(registrar({ ...registration, waiting: worker(esperando) } as unknown as ServiceWorkerRegistration), pronto);
    expect(pronto).toHaveBeenCalledTimes(1);
  });

  it('nao avisa enquanto o worker ainda esta instalando', () => {
    comController({});
    const registration = new RegistrationFalsa();
    const novo = new WorkerFalso();
    registration.installing = novo;
    const pronto = vi.fn();
    observarAtualizacaoDoWorker(registrar(registration), pronto);

    registration.dispararUpdateFound();
    expect(pronto).not.toHaveBeenCalled();
  });
});
