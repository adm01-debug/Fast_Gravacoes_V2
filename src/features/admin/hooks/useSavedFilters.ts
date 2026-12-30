/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useCallback, useEffect } from 'react';

export interface SavedFilter {
  id: string;
  name: string;
  filters: Record<string, string | string[]>;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  createdAt: string;
  isDefault: boolean;
}

const STORAGE_KEY_PREFIX = 'saved-filters-';

export function useSavedFilters(context: string) {
  const storageKey = `${STORAGE_KEY_PREFIX}${context}`;
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        setSavedFilters(JSON.parse(stored));
      }
    } catch {
      // Ignore parse errors
    }
  }, [storageKey]);

  const saveFilter = useCallback(
    (name: string, filters: Record<string, string | string[]>, options?: { sortBy?: string; sortOrder?: 'asc' | 'desc' }) => {
      const newFilter: SavedFilter = {
        id: crypto.randomUUID(),
        name,
        filters,
        sortBy: options?.sortBy,
        sortOrder: options?.sortOrder,
        createdAt: new Date().toISOString(),
        isDefault: false,
      };
      setSavedFilters((atuais) => {
        const updated = [...atuais, newFilter];
        try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch { /* quota */ }
        return updated;
      });
      return newFilter;
    },
    [storageKey]
  );

  const deleteFilter = useCallback(
    (id: string) => {
      setSavedFilters((atuais) => {
        const updated = atuais.filter(f => f.id !== id);
        try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch { /* quota */ }
        return updated;
      });
      setActiveFilterId((atual) => (atual === id ? null : atual));
    },
    [storageKey]
  );

  const setAsDefault = useCallback(
    (id: string) => {
      // Aplica sobre o estado mais recente: duas chamadas seguidas no mesmo
      // evento (renomear e depois definir padrao) partiam do mesmo array
      // antigo e a segunda apagava a primeira.
      setSavedFilters((atuais) => {
        const updated = atuais.map(f => ({
          ...f,
          isDefault: f.id === id,
        }));
        try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch { /* quota */ }
        return updated;
      });
    },
    [storageKey]
  );

  const applyFilter = useCallback(
    (id: string) => {
      const filter = savedFilters.find(f => f.id === id);
      if (filter) {
        setActiveFilterId(id);
        return filter;
      }
      return null;
    },
    [savedFilters]
  );

  const clearActiveFilter = useCallback(() => {
    setActiveFilterId(null);
  }, []);

  const getDefaultFilter = useCallback(() => {
    return savedFilters.find(f => f.isDefault) ?? null;
  }, [savedFilters]);

  const renameFilter = useCallback(
    (id: string, newName: string) => {
      setSavedFilters((atuais) => {
        const updated = atuais.map(f =>
          f.id === id ? { ...f, name: newName } : f
        );
        try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch { /* quota */ }
        return updated;
      });
    },
    [storageKey]
  );

  return {
    savedFilters,
    activeFilterId,
    activeFilter: savedFilters.find(f => f.id === activeFilterId) ?? null,
    saveFilter,
    deleteFilter,
    setAsDefault,
    applyFilter,
    clearActiveFilter,
    getDefaultFilter,
    renameFilter,
  };
}
