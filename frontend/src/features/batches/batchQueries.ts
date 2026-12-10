import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type {
  BatchChecklistItem,
  BatchDetail,
  BatchFilterParams,
  BatchSummary,
  ChecklistTemplate,
  ChecklistTemplatePayload,
  CreateUpdateBatchPayload,
  ESignaturePayload,
  QaContainersUpdatePayload,
  SaveBatchChecklistsPayload,
} from '../../lib/types';
import { dashboardKeys } from '../dashboard/DashboardPage';

export const batchKeys = {
  all: ['batches'] as const,
  list: (filters: BatchFilterParams = {}) => ['batches', 'list', filters] as const,
  detail: (id: number) => ['batches', 'detail', id] as const,
  checklists: (batchId: number) => ['batches', 'checklists', batchId] as const,
};

export const checklistKeys = {
  all: ['checklists'] as const,
  list: (activeOnly = false) => ['checklists', 'list', activeOnly] as const,
};

function buildBatchQueryString(filters: BatchFilterParams): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', String(filters.status));
  if (filters.productId) params.set('productId', String(filters.productId));
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.fromDate) params.set('fromDate', filters.fromDate);
  if (filters.toDate) params.set('toDate', filters.toDate);
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}

export function useBatches(filters: BatchFilterParams = {}) {
  return useQuery({
    queryKey: batchKeys.list(filters),
    queryFn: () => apiFetch<BatchSummary[]>(`/api/v1/batches${buildBatchQueryString(filters)}`),
  });
}

export function useBatchDetail(id: number | null | undefined) {
  return useQuery({
    queryKey: batchKeys.detail(id ?? 0),
    queryFn: () => apiFetch<BatchDetail>(`/api/v1/batches/${id}`),
    enabled: typeof id === 'number' && id > 0,
  });
}

export function useSaveBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: CreateUpdateBatchPayload }) =>
      id
        ? apiFetch<BatchDetail>(`/api/v1/batches/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : apiFetch<BatchDetail>('/api/v1/batches', {
            method: 'POST',
            body: JSON.stringify(payload),
          }),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: batchKeys.all });
      if (saved?.id) {
        queryClient.setQueryData(batchKeys.detail(saved.id), saved);
      }
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useSubmitBatchForQa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ESignaturePayload }) =>
      apiFetch<BatchDetail>(`/api/v1/batches/${id}/submit-qa`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(batchKeys.detail(variables.id), updated);
      void queryClient.invalidateQueries({ queryKey: batchKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useUpdateQaContainers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: QaContainersUpdatePayload }) =>
      apiFetch<BatchDetail>(`/api/v1/batches/${id}/qa-containers`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(batchKeys.detail(variables.id), updated);
      void queryClient.invalidateQueries({ queryKey: batchKeys.all });
    },
  });
}

export function useApproveBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ESignaturePayload }) =>
      apiFetch<BatchDetail>(`/api/v1/batches/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(batchKeys.detail(variables.id), updated);
      void queryClient.invalidateQueries({ queryKey: batchKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useScrapBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ESignaturePayload }) =>
      apiFetch<BatchDetail>(`/api/v1/batches/${id}/scrap`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(batchKeys.detail(variables.id), updated);
      void queryClient.invalidateQueries({ queryKey: batchKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useChecklists(activeOnly = false) {
  return useQuery({
    queryKey: checklistKeys.list(activeOnly),
    queryFn: () =>
      apiFetch<ChecklistTemplate[]>(`/api/v1/checklists${activeOnly ? '?activeOnly=true' : ''}`),
  });
}

export function useSaveChecklist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: ChecklistTemplatePayload }) =>
      id
        ? apiFetch<ChecklistTemplate>(`/api/v1/checklists/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : apiFetch<ChecklistTemplate>('/api/v1/checklists', {
            method: 'POST',
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: checklistKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useBatchChecklists(batchId: number | null | undefined) {
  return useQuery({
    queryKey: batchKeys.checklists(batchId ?? 0),
    queryFn: () => apiFetch<BatchChecklistItem[]>(`/api/v1/batches/${batchId}/checklists`),
    enabled: typeof batchId === 'number' && batchId > 0,
  });
}

export function useSaveBatchChecklists() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      batchId,
      payload,
    }: {
      batchId: number;
      payload: SaveBatchChecklistsPayload;
    }) =>
      apiFetch<BatchChecklistItem[]>(`/api/v1/batches/${batchId}/checklists`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(batchKeys.checklists(variables.batchId), updated);
      void queryClient.invalidateQueries({ queryKey: batchKeys.detail(variables.batchId) });
    },
  });
}
