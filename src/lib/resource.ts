import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lang } from '../types';
import { geoCountry } from './geo';

export interface Resource<T> {
  data: T | null;
  loading: boolean;
  failed: boolean;
  status: number;
  reload: () => void;
}

const store = new Map<string, unknown>();

export const endpoint = (path: string, lang: Lang, query: Record<string, string> = {}): string => {
  const params = new URLSearchParams({ ...query, lang });
  if (geoCountry()) params.set('uc', geoCountry());
  return `/api/${path}?${params.toString()}`;
};

export function useResource<T>(
  url: string | null,
  options: { poll?: number; enabled?: boolean } = {},
): Resource<T> {
  const { poll = 0, enabled = true } = options;
  const [state, setState] = useState<{
    data: T | null;
    loading: boolean;
    failed: boolean;
    status: number;
  }>(() => ({
    data: url && store.has(url) ? (store.get(url) as T) : null,
    loading: Boolean(url),
    failed: false,
    status: 0,
  }));
  const [tick, setTick] = useState(0);
  const current = useRef(url);
  current.current = url;

  useEffect(() => {
    if (!url) {
      setState({ data: null, loading: false, failed: false, status: 0 });
      return;
    }
    const cached = store.has(url) ? (store.get(url) as T) : null;
    setState({ data: cached, loading: cached === null, failed: false, status: 0 });
    const controller = new AbortController();
    const run = async () => {
      let status = 0;
      try {
        const response = await fetch(url, { signal: controller.signal });
        status = response.status;
        if (!response.ok) throw new Error('bad');
        const body = (await response.json()) as T;
        store.set(url, body);
        if (current.current === url)
          setState({ data: body, loading: false, failed: false, status: 200 });
      } catch {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          data: prev.data,
          loading: false,
          failed: prev.data === null,
          status,
        }));
      }
    };
    run();
    return () => controller.abort();
  }, [url, tick]);

  useEffect(() => {
    if (!url || !poll || !enabled) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setTick((n) => n + 1);
    }, poll);
    return () => window.clearInterval(timer);
  }, [url, poll, enabled]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, reload };
}
