import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoginRequest, RegisterRequest, SessionDto, UserDto } from '@bha/shared';
import { apiGet, apiRequest } from './apiClient';
import { queryKeys } from './queryKeys';

/** The signed-in user (`GET /api/auth/session`), or null for guests. */
export function useSession() {
  return useQuery<UserDto | null>({
    queryKey: queryKeys.session,
    queryFn: ({ signal }) => apiGet<SessionDto>('/auth/session', signal).then((r) => r.data.user),
    staleTime: 60_000,
  });
}

/** After sign-in, registration or sign-out every user-specific query is stale. */
function useAfterIdentityChange() {
  const client = useQueryClient();
  return (user: UserDto | null) => {
    client.setQueryData(queryKeys.session, user);
    client.removeQueries({ queryKey: queryKeys.account });
    void client.invalidateQueries({ queryKey: queryKeys.cart });
  };
}

export function useLogin() {
  const after = useAfterIdentityChange();
  return useMutation({
    mutationFn: (body: LoginRequest) =>
      apiRequest<{ user: UserDto }>('/auth/login', { method: 'POST', body }).then(
        (r) => r.data.user,
      ),
    onSuccess: after,
  });
}

export function useRegister() {
  const after = useAfterIdentityChange();
  return useMutation({
    mutationFn: (body: RegisterRequest) =>
      apiRequest<{ user: UserDto }>('/auth/register', { method: 'POST', body }).then(
        (r) => r.data.user,
      ),
    onSuccess: after,
  });
}

export function useLogout() {
  const after = useAfterIdentityChange();
  return useMutation({
    mutationFn: () => apiRequest<void>('/auth/logout', { method: 'POST' }).then(() => null),
    // A session that already expired is signed out either way.
    onSettled: () => after(null),
  });
}
