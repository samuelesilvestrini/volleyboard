"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  FavoriteGroupRef,
  FavoriteTeamRef,
  SavedSearchFilters,
  SavedSearchItem,
} from "./types";

const STORAGE_KEY = "volleyboard:favorites:v1";
const MY_TEAM_KEY = "volleyboard:my-team:v1";
const SAVED_SEARCHES_KEY = "volleyboard:saved-searches:v1";
const SYNC_EVENT = "volleyboard:favorites-updated";

export interface FavoritesState {
  teams: FavoriteTeamRef[];
  groups: FavoriteGroupRef[];
}

const EMPTY_STATE: FavoritesState = { teams: [], groups: [] };

function readStorage(): FavoritesState {
  if (typeof window === "undefined") return EMPTY_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<FavoritesState>;
    return {
      teams: Array.isArray(parsed.teams) ? parsed.teams : [],
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}

function readMyTeam(): FavoriteTeamRef | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MY_TEAM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FavoriteTeamRef;
    return parsed && typeof parsed.id === "number" ? parsed : null;
  } catch {
    return null;
  }
}

function readSavedSearches(): SavedSearchItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SAVED_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSearchItem[]) : [];
  } catch {
    return [];
  }
}

function emitSync(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
}

function writeStorage(next: FavoritesState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    emitSync();
  } catch {
    // Ignora errori quota localStorage
  }
}

function writeMyTeam(team: FavoriteTeamRef | null): void {
  if (typeof window === "undefined") return;
  try {
    if (team) {
      window.localStorage.setItem(MY_TEAM_KEY, JSON.stringify(team));
    } else {
      window.localStorage.removeItem(MY_TEAM_KEY);
    }
    emitSync();
  } catch {
    // Ignora errori quota localStorage
  }
}

function writeSavedSearches(items: SavedSearchItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(items));
    emitSync();
  } catch {
    // Ignora errori quota localStorage
  }
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<FavoritesState>(EMPTY_STATE);
  const [myTeam, setMyTeamState] = useState<FavoriteTeamRef | null>(null);
  const [savedSearches, setSavedSearchesState] = useState<SavedSearchItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const syncAll = () => {
      setFavorites(readStorage());
      setMyTeamState(readMyTeam());
      setSavedSearchesState(readSavedSearches());
    };
    syncAll();
    setHydrated(true);

    window.addEventListener(SYNC_EVENT, syncAll);
    window.addEventListener("storage", syncAll);
    return () => {
      window.removeEventListener(SYNC_EVENT, syncAll);
      window.removeEventListener("storage", syncAll);
    };
  }, []);

  const isTeamFavorite = useCallback(
    (teamId: number) => favorites.teams.some((t) => t.id === teamId),
    [favorites.teams]
  );

  const isGroupFavorite = useCallback(
    (groupId: number) => favorites.groups.some((g) => g.id === groupId),
    [favorites.groups]
  );

  const isMyTeam = useCallback(
    (teamId: number) => myTeam?.id === teamId,
    [myTeam]
  );

  const setMyTeam = useCallback((team: FavoriteTeamRef | null) => {
    writeMyTeam(team);
    setMyTeamState(team);
    // Aggiunge automaticamente anche tra i preferiti se impostata come La mia squadra
    if (team) {
      const current = readStorage();
      if (!current.teams.some((t) => t.id === team.id)) {
        const next: FavoritesState = {
          ...current,
          teams: [team, ...current.teams],
        };
        writeStorage(next);
        setFavorites(next);
      }
    }
  }, []);

  const toggleTeam = useCallback((team: FavoriteTeamRef) => {
    const current = readStorage();
    const exists = current.teams.some((t) => t.id === team.id);
    const next: FavoritesState = {
      ...current,
      teams: exists
        ? current.teams.filter((t) => t.id !== team.id)
        : [team, ...current.teams],
    };
    writeStorage(next);
    setFavorites(next);
  }, []);

  const toggleGroup = useCallback((group: FavoriteGroupRef) => {
    const current = readStorage();
    const exists = current.groups.some((g) => g.id === group.id);
    const next: FavoritesState = {
      ...current,
      groups: exists
        ? current.groups.filter((g) => g.id !== group.id)
        : [group, ...current.groups],
    };
    writeStorage(next);
    setFavorites(next);
  }, []);

  const saveSearch = useCallback((name: string, filters: SavedSearchFilters) => {
    const current = readSavedSearches();
    const item: SavedSearchItem = {
      id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim() || "Ricerca salvata",
      createdAt: new Date().toISOString(),
      filters,
    };
    const next = [item, ...current].slice(0, 12);
    writeSavedSearches(next);
    setSavedSearchesState(next);
    return item;
  }, []);

  const deleteSavedSearch = useCallback((id: string) => {
    const current = readSavedSearches();
    const next = current.filter((item) => item.id !== id);
    writeSavedSearches(next);
    setSavedSearchesState(next);
  }, []);

  const clearFavorites = useCallback(() => {
    writeStorage(EMPTY_STATE);
    setFavorites(EMPTY_STATE);
  }, []);

  return {
    favorites,
    myTeam,
    savedSearches,
    hydrated,
    totalCount: favorites.teams.length + favorites.groups.length,
    isTeamFavorite,
    isGroupFavorite,
    isMyTeam,
    setMyTeam,
    toggleTeam,
    toggleGroup,
    saveSearch,
    deleteSavedSearch,
    clearFavorites,
  };
}
