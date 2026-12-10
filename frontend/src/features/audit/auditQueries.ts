import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type {
  AuditEventDetail,
  AuditFilterOptions,
  AuditPageResponse,
} from '../../lib/types';

export interface AuditFilters {
  q?: string;
  entityType?: string;
  action?: string;
  actorEmail?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export interface AuditPageWithMetrics extends AuditPageResponse {
  clientLatencyMs: number;
}

export const auditKeys = {
  all: ['audit'] as const,
  list: (filters: AuditFilters) => ['audit', 'events', filters] as const,
  detail: (id: number | null) => ['audit', 'event', id] as const,
  filters: ['audit', 'filters'] as const,
};

function buildAuditQueryString(
  filters: AuditFilters,
  cursorId?: number,
): string {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.entityType?.trim()) params.set('entityType', filters.entityType.trim());
  if (filters.action?.trim()) params.set('action', filters.action.trim());
  if (filters.actorEmail?.trim()) params.set('actorEmail', filters.actorEmail.trim());
  if (filters.from?.trim()) params.set('from', filters.from.trim());
  if (filters.to?.trim()) params.set('to', filters.to.trim());
  if (filters.limit) params.set('limit', String(filters.limit));
  if (cursorId !== undefined) params.set('cursorId', String(cursorId));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function buildAuditCsvUrl(filters: AuditFilters): string {
  const qs = buildAuditQueryString({
    q: filters.q,
    entityType: filters.entityType,
    action: filters.action,
    actorEmail: filters.actorEmail,
    from: filters.from,
    to: filters.to,
  });
  return `/api/v1/audit/export.csv${qs}`;
}

export function useAuditEventsInfinite(filters: AuditFilters) {
  return useInfiniteQuery<AuditPageWithMetrics>({
    queryKey: auditKeys.list(filters),
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam }) => {
      const cursorId = typeof pageParam === 'number' ? pageParam : undefined;
      const qs = buildAuditQueryString(
        { ...filters, limit: filters.limit ?? 50 },
        cursorId,
      );
      const start = performance.now();
      const data = await apiFetch<AuditPageResponse>(`/api/v1/audit/events${qs}`);
      const clientLatencyMs = Math.max(1, Math.round(performance.now() - start));
      return {
        ...data,
        clientLatencyMs,
      };
    },
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextCursorId !== null
        ? lastPage.nextCursorId
        : undefined,
  });
}

export function useAuditEventDetail(id: number | null) {
  return useQuery({
    queryKey: auditKeys.detail(id),
    queryFn: () => apiFetch<AuditEventDetail>(`/api/v1/audit/events/${id}`),
    enabled: id !== null,
  });
}

export function useAuditFilterOptions() {
  return useQuery({
    queryKey: auditKeys.filters,
    queryFn: () => apiFetch<AuditFilterOptions>('/api/v1/audit/filters'),
    staleTime: 60_000,
  });
}
