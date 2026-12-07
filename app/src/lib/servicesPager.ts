import type { ListServicesResponse } from '@destrabe/shared';
import { toUserMessage } from './userMessage';

export interface PagerState {
  items: ListServicesResponse['items'];
  nextCursor: string | null;
  initialized: boolean;
  loading: boolean;
  error: string | null;
}

/** Holds one authenticated listing; stale async results cannot cross sessions or refreshes. */
export function createServicesPager(
  identity: () => string | null,
  fetchPage: (cursor?: string) => Promise<ListServicesResponse>,
  changed: (state: PagerState) => void = () => {},
) {
  let generation = 0;
  let owner = identity();
  let state: PagerState = {
    items: [],
    nextCursor: null,
    initialized: false,
    loading: false,
    error: null,
  };
  const emit = (next: PagerState) => {
    state = next;
    changed(state);
  };
  const reset = () => {
    generation++;
    owner = identity();
    emit({
      items: [],
      nextCursor: null,
      initialized: false,
      loading: false,
      error: null,
    });
  };
  const sync = () => {
    if (owner !== identity()) reset();
  };
  /** `quiet`: el reintento automático deja el aviso puesto mientras pide. */
  const loadMore = async ({ quiet = false } = {}) => {
    sync();
    // Si la persona reintenta con uno en camino, se quita el aviso: se ve la carga.
    if (!quiet && state.loading && state.error) {
      emit({ ...state, error: null });
    }
    if (!owner || state.loading || (state.initialized && !state.nextCursor))
      return;
    const revision = generation;
    const cursor = state.nextCursor ?? undefined;
    emit({ ...state, loading: true, error: quiet ? state.error : null });
    try {
      const page = await fetchPage(cursor);
      if (identity() !== owner || revision !== generation) return;
      const seen = new Set(state.items.map((item) => item.id));
      const unique = page.items.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      emit({
        items: [...state.items, ...unique],
        nextCursor: page.nextCursor,
        loading: false,
        initialized: true,
        error: null,
      });
    } catch (error) {
      if (identity() !== owner || revision !== generation) return;
      emit({
        ...state,
        loading: false,
        error: toUserMessage(error, 'Error al cargar servicios'),
      });
    }
  };
  return {
    get state() {
      sync();
      return state;
    },
    loadMore,
    refresh: async () => {
      reset();
      await loadMore();
    },
    invalidate: reset,
  };
}
