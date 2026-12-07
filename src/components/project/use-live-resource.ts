"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/client/api-client";
import type { RealtimeSignal } from "@/client/realtime/transport";
import { useProject } from "./project-store";

/**
 * Fetches one REST resource and refetches it whenever a relevant realtime signal arrives.
 * Used by panels that are not part of the project snapshot (comments, poker rounds).
 */
export function useLiveResource<T>(url: string, isRelevant: (signal: RealtimeSignal) => boolean) {
  const { subscribe } = useProject();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const relevant = useRef(isRelevant);
  const requestId = useRef(0);

  useEffect(() => {
    relevant.current = isRelevant;
  });

  const load = useCallback(() => {
    const id = ++requestId.current;
    return api.get<T>(url).then(
      (result) => {
        if (id !== requestId.current) return;
        setData(result);
        setError(null);
      },
      (err: unknown) => {
        if (id === requestId.current) setError(errorMessage(err));
      },
    );
  }, [url]);

  useEffect(() => {
    void load();
    const unsubscribe = subscribe((signal) => {
      if (relevant.current(signal)) void load();
    });
    return () => {
      // Invalidate responses still in flight for the previous url.
      requestId.current += 1;
      unsubscribe();
    };
  }, [load, subscribe]);

  /** Replace local data with a fresh server response (e.g. returned by a mutation). */
  const replace = useCallback((next: T) => {
    requestId.current += 1;
    setData(next);
  }, []);

  return { data, error, reload: load, replace };
}
