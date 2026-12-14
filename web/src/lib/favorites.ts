"use client";

import { useCallback, useEffect, useState } from "react";
import type { FavoriteGroupRef, FavoriteTeamRef } from "./types";

const STORAGE_KEY = "volleyboard:favorites:v1";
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

function writeStorage(next: FavoritesState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  } catch {
    // Ignora errori quota localStorage
  }
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<FavoritesState>(EMPTY_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setFavorites(readStorage());
    setHydrated(true);

    const handleSync = () => setFavorites(readStorage());
    window.addEventListener(SYNC_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(SYNC_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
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

  const clearFavorites = useCallback(() => {
    writeStorage(EMPTY_STATE);
    setFavorites(EMPTY_STATE);
  }, []);

  return {
    favorites,
    hydrated,
    totalCount: favorites.teams.length + favorites.groups.length,
    isTeamFavorite,
    isGroupFavorite,
    toggleTeam,
    toggleGroup,
    clearFavorites,
  };
}
