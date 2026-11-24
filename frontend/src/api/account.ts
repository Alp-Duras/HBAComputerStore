import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AccountDto,
  AddressDto,
  ChangeEmailRequest,
  ChangePasswordRequest,
  CreateAddressRequest,
  CreatePaymentMethodRequest,
  PaymentMethodDto,
  UpdateAddressRequest,
  UpdatePaymentMethodRequest,
  UpdateProfileRequest,
  UserDto,
} from '@bha/shared';
import { apiGet, apiRequest } from './apiClient';
import { queryKeys } from './queryKeys';

export function useAccount() {
  return useQuery<AccountDto>({
    queryKey: queryKeys.account,
    queryFn: ({ signal }) => apiGet<AccountDto>('/account', signal).then((r) => r.data),
  });
}

export function useAddresses() {
  return useQuery<AddressDto[]>({
    queryKey: queryKeys.addresses,
    queryFn: ({ signal }) => apiGet<AddressDto[]>('/account/addresses', signal).then((r) => r.data),
  });
}

export function usePaymentMethods() {
  return useQuery<PaymentMethodDto[]>({
    queryKey: queryKeys.paymentMethods,
    queryFn: ({ signal }) =>
      apiGet<PaymentMethodDto[]>('/account/payment-methods', signal).then((r) => r.data),
  });
}

/** Account mutations refresh the account queries (profile, defaults, lists) and the session. */
function useAccountMutation<V, R>(request: (vars: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (result) => {
      if (result && typeof result === 'object' && 'user' in result) {
        client.setQueryData(queryKeys.session, (result as { user: UserDto }).user);
      }
      void client.invalidateQueries({ queryKey: queryKeys.account });
    },
  });
}

export const useUpdateProfile = () =>
  useAccountMutation((body: UpdateProfileRequest) =>
    apiRequest<{ user: UserDto }>('/account', { method: 'PATCH', body }).then((r) => r.data),
  );

export const useChangeEmail = () =>
  useAccountMutation((body: ChangeEmailRequest) =>
    apiRequest<{ user: UserDto }>('/account/email', { method: 'PUT', body }).then((r) => r.data),
  );

export const useChangePassword = () =>
  useAccountMutation((body: ChangePasswordRequest) =>
    apiRequest<void>('/account/password', { method: 'PUT', body }).then(() => null),
  );

export const useCreateAddress = () =>
  useAccountMutation((body: CreateAddressRequest) =>
    apiRequest<AddressDto>('/account/addresses', { method: 'POST', body }).then((r) => r.data),
  );

export const useUpdateAddress = () =>
  useAccountMutation(({ id, body }: { id: number; body: UpdateAddressRequest }) =>
    apiRequest<AddressDto>(`/account/addresses/${id}`, { method: 'PATCH', body }).then(
      (r) => r.data,
    ),
  );

export const useDeleteAddress = () =>
  useAccountMutation((id: number) =>
    apiRequest<void>(`/account/addresses/${id}`, { method: 'DELETE' }).then(() => null),
  );

export const useCreatePaymentMethod = () =>
  useAccountMutation((body: CreatePaymentMethodRequest) =>
    apiRequest<PaymentMethodDto>('/account/payment-methods', { method: 'POST', body }).then(
      (r) => r.data,
    ),
  );

export const useUpdatePaymentMethod = () =>
  useAccountMutation(({ id, body }: { id: number; body: UpdatePaymentMethodRequest }) =>
    apiRequest<PaymentMethodDto>(`/account/payment-methods/${id}`, { method: 'PATCH', body }).then(
      (r) => r.data,
    ),
  );

export const useDeletePaymentMethod = () =>
  useAccountMutation((id: number) =>
    apiRequest<void>(`/account/payment-methods/${id}`, { method: 'DELETE' }).then(() => null),
  );
