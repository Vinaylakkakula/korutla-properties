import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { supabaseService } from '../services/supabaseService';

interface FavoritesContextType {
  favorites: string[];
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
  clearFavorites: () => void;
  compareList: string[];
  addToCompare: (id: string) => boolean;
  removeFromCompare: (id: string) => void;
  isInCompare: (id: string) => boolean;
  clearCompare: () => void;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

const FAVORITES_KEY = 'korutla_properties_favorites';
const COMPARE_KEY = 'korutla_properties_compare';

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const { addToast } = useToast();
  const userId = user?.id ?? null;

  // Signed-out visitors keep a local list; signed-in users' favourites live in Supabase
  // (saved_properties, protected by RLS so each user only sees their own).
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(FAVORITES_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    let active = true;
    (async () => {
      try {
        const remote = await supabaseService.getSavedPropertyIds();
        let local: string[] = [];
        try {
          local = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
        } catch {
          local = [];
        }
        // Move anything saved while signed out into the account.
        const toMerge = local.filter((id) => !remote.includes(id));
        const merged = [...remote];
        for (const id of toMerge) {
          try {
            await supabaseService.saveProperty(id);
            merged.push(id);
          } catch (e) {
            console.warn('Could not move local favourite to account', id, e);
          }
        }
        try {
          localStorage.removeItem(FAVORITES_KEY);
        } catch {
          /* ignore */
        }
        if (active) setFavorites(merged);
      } catch (e) {
        if (active) addToast(e instanceof Error ? e.message : 'Could not load your saved properties.', 'error');
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, userId]);

  // Signed out: clear in-memory account favourites.
  useEffect(() => {
    if (!isAuthenticated) {
      try {
        const stored = localStorage.getItem(FAVORITES_KEY);
        setFavorites(stored ? JSON.parse(stored) : []);
      } catch {
        setFavorites([]);
      }
    }
  }, [isAuthenticated]);

  const [compareList, setCompareList] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(COMPARE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (isAuthenticated) return;
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch (e) {
      console.error('Failed to save favorites to localStorage', e);
    }
  }, [favorites, isAuthenticated]);

  useEffect(() => {
    try {
      localStorage.setItem(COMPARE_KEY, JSON.stringify(compareList));
    } catch (e) {
      console.error('Failed to save compareList to localStorage', e);
    }
  }, [compareList]);

  const toggleFavorite = useCallback(
    (id: string) => {
      const wasSaved = favorites.includes(id);
      setFavorites((prev) => (wasSaved ? prev.filter((item) => item !== id) : [...prev, id]));
      if (!isAuthenticated) return;
      const op = wasSaved ? supabaseService.unsaveProperty(id) : supabaseService.saveProperty(id);
      op.catch((e) => {
        // Roll back: never show a saved state the database did not accept.
        setFavorites((prev) => (wasSaved ? [...prev, id] : prev.filter((item) => item !== id)));
        addToast(e instanceof Error ? e.message : 'Could not update saved properties.', 'error');
      });
    },
    [favorites, isAuthenticated, addToast]
  );

  const isFavorite = (id: string) => favorites.includes(id);

  const clearFavorites = () => {
    const ids = favorites;
    setFavorites([]);
    if (isAuthenticated) {
      ids.forEach((id) =>
        supabaseService.unsaveProperty(id).catch((e) => console.warn('Could not remove saved property', id, e))
      );
    }
  };

  const addToCompare = (id: string): boolean => {
    if (compareList.includes(id)) {
      setCompareList((prev) => prev.filter((item) => item !== id));
      return false;
    }
    if (compareList.length >= 4) {
      addToast('You can compare a maximum of 4 properties at a time.', 'info');
      return false;
    }
    setCompareList((prev) => [...prev, id]);
    return true;
  };

  const removeFromCompare = (id: string) => {
    setCompareList((prev) => prev.filter((item) => item !== id));
  };

  const isInCompare = (id: string) => compareList.includes(id);

  const clearCompare = () => setCompareList([]);

  return (
    <FavoritesContext.Provider
      value={{
        favorites,
        toggleFavorite,
        isFavorite,
        clearFavorites,
        compareList,
        addToCompare,
        removeFromCompare,
        isInCompare,
        clearCompare,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
};

export const useFavorites = () => {
  const context = useContext(FavoritesContext);
  if (!context) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
};

