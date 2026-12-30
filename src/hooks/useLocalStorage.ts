import { useState, useCallback, useEffect, useRef } from 'react';
import { logger } from '@/lib/logger';

/**
 * Persists state in localStorage with automatic JSON serialization and error handling.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T
): [T, (value: T | ((prev: T) => T)) => void, () => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? (JSON.parse(item) as T) : initialValue;
    } catch (e) {
      logger.error(`Failed to load value for key "${key}" from localStorage`, e, 'useLocalStorage');
      return initialValue;
    }
  });

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      setStoredValue((prev) => {
        const nextValue = value instanceof Function ? value(prev) : value;
        try {
          window.localStorage.setItem(key, JSON.stringify(nextValue));
        } catch (e) {
          logger.error(`Failed to set value for key "${key}" to localStorage`, e, 'useLocalStorage');
        }
        return nextValue;
      });
    },
    [key]
  );

  // A.18.150: outra aba pode gravar a mesma chave. Sem isso cada aba ficava com
  // o valor que leu ao montar (filtro, layout, progresso) e "sincronizava" o
  // sistema pela tela errada. `storage` so chega as outras abas, nunca a esta.
  const initialRef = useRef(initialValue);
  useEffect(() => {
    const aoMudarStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      if (event.newValue === null) {
        setStoredValue(initialRef.current);
        return;
      }
      try {
        setStoredValue(JSON.parse(event.newValue) as T);
      } catch (e) {
        logger.error(`Failed to sync value for key "${key}" from localStorage`, e, 'useLocalStorage');
      }
    };
    window.addEventListener('storage', aoMudarStorage);
    return () => window.removeEventListener('storage', aoMudarStorage);
  }, [key]);

  const removeValue = useCallback(() => {
    try {
      window.localStorage.removeItem(key);
      setStoredValue(initialValue);
    } catch (e) {
      logger.error(`Failed to remove key "${key}" from localStorage`, e, 'useLocalStorage');
    }
  }, [key, initialValue]);

  return [storedValue, setValue, removeValue];
}
