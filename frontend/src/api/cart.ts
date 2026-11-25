import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { PROVINCE_CODES, type CartDto, type ProvinceCode } from '@bha/shared';
import { readStorage, writeStorage } from '../lib/storage';
import { apiGet, apiRequest } from './apiClient';
import { queryKeys } from './queryKeys';

const PROVINCE_KEY = 'bha:province';
const listeners = new Set<() => void>();

function readProvince(): ProvinceCode | null {
  const v = readStorage(PROVINCE_KEY);
  return v && (PROVINCE_CODES as readonly string[]).includes(v) ? (v as ProvinceCode) : null;
}

/**
 * The province used for the cart's tax estimate. A device preference (localStorage), shared by
 * every component; signed-in customers will default to their shipping province in M4.
 */
export function useCartProvince(): [ProvinceCode | null, (p: ProvinceCode | null) => void] {
  const province = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readProvince,
    () => null,
  );
  const set = useCallback((p: ProvinceCode | null) => {
    writeStorage(PROVINCE_KEY, p ?? '');
    listeners.forEach((l) => l());
  }, []);
  return [province, set];
}

function withEstimate(path: string, province: ProvinceCode | null): string {
  return province ? `${path}?province=${province}` : path;
}

/** The current cart with server-computed CAD totals (R-23). */
export function useCart() {
  const [province] = useCartProvince();
  return useQuery<CartDto>({
    queryKey: [...queryKeys.cart, province],
    queryFn: ({ signal }) =>
      apiGet<CartDto>(withEstimate('/cart', province), signal).then((r) => r.data),
    staleTime: 10_000,
    // Changing the province keeps the lines on screen while the new estimate loads.
    placeholderData: keepPreviousData,
  });
}

/** Cart mutations replace the cached cart with the server's response (no blind refetch). */
function useCartMutation<V>(request: (vars: V, province: ProvinceCode | null) => Promise<CartDto>) {
  const client = useQueryClient();
  const [province] = useCartProvince();
  return useMutation({
    mutationFn: (vars: V) => request(vars, province),
    onSuccess: (cart) => {
      client.setQueryData([...queryKeys.cart, province], cart);
      // Other provinces' cached estimates are stale now.
      void client.invalidateQueries({
        queryKey: queryKeys.cart,
        predicate: (q) => q.queryKey[1] !== province,
      });
    },
  });
}

export function useAddToCart() {
  return useCartMutation<{ productId: number; quantity: number }>((body, province) =>
    apiRequest<CartDto>(withEstimate('/cart/items', province), { method: 'POST', body }).then(
      (r) => r.data,
    ),
  );
}

export function useSetCartQuantity() {
  return useCartMutation<{ productId: number; quantity: number }>(
    ({ productId, quantity }, province) =>
      apiRequest<CartDto>(withEstimate(`/cart/items/${productId}`, province), {
        method: 'PATCH',
        body: { quantity },
      }).then((r) => r.data),
  );
}

export function useRemoveCartLine() {
  return useCartMutation<{ productId: number }>(({ productId }, province) =>
    apiRequest<CartDto>(withEstimate(`/cart/items/${productId}`, province), {
      method: 'DELETE',
    }).then((r) => r.data),
  );
}
