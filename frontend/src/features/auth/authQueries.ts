import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../lib/api';
import type { LoginPayload, ReauthPayload, ReauthResponse, UserProfile } from '../../lib/types';

export const authKeys = {
  all: ['auth'] as const,
  me: () => [...authKeys.all, 'me'] as const,
};

export async function fetchCurrentUser(): Promise<UserProfile | null> {
  try {
    return await apiFetch<UserProfile>('/api/v1/auth/me');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export const currentUserQueryOptions = queryOptions({
  queryKey: authKeys.me(),
  queryFn: fetchCurrentUser,
  staleTime: 60_000,
  retry: false,
});

export function useCurrentUser() {
  return useQuery(currentUserQueryOptions);
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: LoginPayload): Promise<UserProfile> => {
      await fetch('/api/v1/auth/csrf', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      return apiFetch<UserProfile>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me(), user);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiFetch<void>('/api/v1/auth/logout', {
        method: 'POST',
      }),
    onSettled: () => {
      queryClient.setQueryData(authKeys.me(), null);
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'auth',
      });
    },
  });
}

export function useReauth() {
  return useMutation({
    mutationFn: (payload: ReauthPayload) =>
      apiFetch<ReauthResponse>('/api/v1/auth/reauth', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}
