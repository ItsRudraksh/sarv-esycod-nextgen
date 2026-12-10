import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch, ensureCsrfToken } from '../../lib/api';
import type {
  ContainerQrPayload,
  PrintEvent,
  PrintRequestPayload,
  ProblemDetail,
  PublicVerifyResponse,
  QrVerification,
  QrVerifyPayload,
} from '../../lib/types';
import { batchKeys } from '../batches/batchQueries';

export const printKeys = {
  events: (batchId: number) => ['batches', batchId, 'print-events'] as const,
  qrPayloads: (batchId: number) => ['batches', batchId, 'qr-payloads'] as const,
  verifications: (batchId: number) => ['batches', batchId, 'verifications'] as const,
  publicVerify: (sscc: string, sig: string) => ['public-verify', sscc, sig] as const,
};

export function usePrintEvents(batchId: number | null) {
  return useQuery({
    queryKey: batchId ? printKeys.events(batchId) : ['batches', 'print-events', 'none'],
    queryFn: () => apiFetch<PrintEvent[]>(`/api/v1/batches/${batchId}/print-events`),
    enabled: batchId !== null && batchId > 0,
  });
}

export function useQrPayloads(batchId: number | null) {
  return useQuery({
    queryKey: batchId ? printKeys.qrPayloads(batchId) : ['batches', 'qr-payloads', 'none'],
    queryFn: () => apiFetch<ContainerQrPayload[]>(`/api/v1/batches/${batchId}/qr-payloads`),
    enabled: batchId !== null && batchId > 0,
  });
}

export interface PrintDownloadResult {
  filename: string;
  copyNumber: number;
  watermark: string;
  printEventId: number;
}

export function usePrintDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      batchId,
      payload,
    }: {
      batchId: number;
      payload: PrintRequestPayload;
    }): Promise<PrintDownloadResult> => {
      const token = await ensureCsrfToken();
      const headers = new Headers({
        'Content-Type': 'application/json',
        Accept: 'application/pdf, text/plain, application/problem+json',
      });
      if (token) {
        headers.set('X-XSRF-TOKEN', token);
      }

      const response = await fetch(`/api/v1/batches/${batchId}/print-events`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let problem: ProblemDetail | undefined;
        try {
          problem = (await response.json()) as ProblemDetail;
        } catch {
          problem = undefined;
        }
        throw new ApiError(
          response.status,
          problem?.title ?? response.statusText ?? 'Print failed',
          problem?.detail ?? `Print request failed (${response.status}).`,
          problem,
        );
      }

      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition') ?? '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const fallbackExt = payload.printType === 'LABEL_ZPL' ? 'zpl' : 'pdf';
      const filename = match ? match[1] : `batch-${batchId}-${payload.printType.toLowerCase()}.${fallbackExt}`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      return {
        filename,
        copyNumber: Number(response.headers.get('X-Copy-Number') ?? '1'),
        watermark: response.headers.get('X-Watermark') ?? 'CONTROLLED COPY',
        printEventId: Number(response.headers.get('X-Print-Event-Id') ?? '0'),
      };
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: printKeys.events(variables.batchId) });
      void queryClient.invalidateQueries({ queryKey: batchKeys.detail(variables.batchId) });
    },
  });
}

export function useBatchVerifications(batchId: number | null) {
  return useQuery({
    queryKey: batchId ? printKeys.verifications(batchId) : ['batches', 'verifications', 'none'],
    queryFn: () => apiFetch<QrVerification[]>(`/api/v1/batches/${batchId}/verifications`),
    enabled: batchId !== null && batchId > 0,
  });
}

export function useVerifyQr() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ batchId, payload }: { batchId: number; payload: QrVerifyPayload }) =>
      apiFetch<QrVerification>(`/api/v1/batches/${batchId}/verify-qr`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: printKeys.verifications(variables.batchId) });
      void queryClient.invalidateQueries({ queryKey: batchKeys.detail(variables.batchId) });
      void queryClient.invalidateQueries({ queryKey: batchKeys.all });
    },
  });
}

export function usePublicVerify(sscc: string, sig: string) {
  return useQuery({
    queryKey: printKeys.publicVerify(sscc, sig),
    queryFn: () =>
      apiFetch<PublicVerifyResponse>(
        `/api/v1/public/verify/${encodeURIComponent(sscc)}?s=${encodeURIComponent(sig)}`,
      ),
    enabled: sscc.trim().length > 0,
    retry: false,
  });
}
