/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useCallback, useState, useEffect, useMemo } from 'react';
import { isSoundEnabled, playTone } from '@/lib/soundFeedback';

const SOUND_ENABLED_KEY = 'theme-sound-enabled';


export function useThemeSound() {
  const [soundEnabled, setSoundEnabled] = useState(true);
  // Bumped quando outra aba/contexto altera prefs de som, para o estado
  // efetivo re-renderizar sem depender só de re-renders casuais.
  const [prefsVersion, setPrefsVersion] = useState(0);

  // Load preference from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(SOUND_ENABLED_KEY);
    if (stored !== null) {
      setSoundEnabled(stored === 'true');
    }
  }, []);

  // `storage` só dispara entre abas — cobre opt-out mudado em outra janela.
  // Escritas na MESMA aba ainda dependem de um re-render natural (navegação,
  // interação) — o indicador pode ficar uma tela atrás, nunca o áudio.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SOUND_ENABLED_KEY && e.newValue !== null) {
        setSoundEnabled(e.newValue === 'true');
      }
      if (e.key === 'user-preferences' || e.key?.startsWith('app-settings-')) {
        setPrefsVersion(v => v + 1);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled(prev => {
      const newValue = !prev;
      try { localStorage.setItem(SOUND_ENABLED_KEY, String(newValue)); } catch { /* quota exceeded */ }
      return newValue;
    });
  }, []);

  const playLightModeSound = useCallback(() => {
    // Opt-out unificado: a chave local `theme-sound-enabled` controla este
    // hook; `isSoundEnabled()` cobre os opt-outs global (user-preferences)
    // e por conta (app-settings-<uid>) — qualquer um desligado silencia
    // (playTone confere de novo).
    if (!soundEnabled) return;
    playTone(800, 0.25, 'sine', 0.08);
    setTimeout(() => playTone(1200, 0.15, 'sine', 0.08), 40);
    setTimeout(() => playTone(1600, 0.12, 'sine', 0.03), 60);
  }, [soundEnabled]);

  const playDarkModeSound = useCallback(() => {
    if (!soundEnabled) return;
    playTone(600, 0.3, 'sine', 0.06);
    setTimeout(() => playTone(400, 0.25, 'sine', 0.06), 40);
    setTimeout(() => playTone(200, 0.2, 'sine', 0.02), 120);
  }, [soundEnabled]);

  // `soundEnabled` = estado EFETIVO (chave local && opt-outs global/por
  // conta) — alimenta o indicador de mudo e o que realmente toca.
  // `localSoundEnabled` = só a chave local — alimenta o rótulo/ação do
  // menu, que é consistente com a preferência que `toggleSound` escreve.
  // `prefsVersion` na dependência re-lê os opt-outs quando outra aba muda.
  const effectiveSoundEnabled = useMemo(
    () => soundEnabled && isSoundEnabled(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `prefsVersion` re-le os opt-outs quando outra aba muda
    [soundEnabled, prefsVersion],
  );
  return {
    playLightModeSound,
    playDarkModeSound,
    soundEnabled: effectiveSoundEnabled,
    localSoundEnabled: soundEnabled,
    toggleSound,
  };
}
