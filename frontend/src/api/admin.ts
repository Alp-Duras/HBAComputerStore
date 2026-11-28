import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AddressDto,
  AdminCustomerDetail,
  AdminCustomerRow,
  AdminOrderDto,
  AdminOrderRow,
  AdminProductDto,
  AdminUpdateCustomerRequest,
  CancelOrderRequest,
  UpdateOrderAddressRequest,
  CreateAddressRequest,
  CreateProductRequest,
  InventoryAdjustmentRequest,
  InventoryMovementDto,
  InventoryRowDto,
  PageMeta,
  PaymentMethodDto,
  UpdateAddressRequest,
  UpdatePaymentMethodRequest,
  UpdateProductRequest,
} from '@bha/shared';
import { apiGet, apiRequest } from './apiClient';

/** Admin query keys all start with 'admin', so one invalidation refreshes the admin screens. */
const key = (...parts: unknown[]) => ['admin', ...parts] as const;

function useAdminList<T>(path: string, search: string) {
  return useQuery<{ data: T[]; meta: PageMeta }>({
    queryKey: key(path, search),
    queryFn: ({ signal }) => apiGet<T[], PageMeta>(`${path}${search ? `?${search}` : ''}`, signal),
    placeholderData: keepPreviousData,
  });
}

export const useAdminOrders = (search: string) =>
  useAdminList<AdminOrderRow>('/admin/orders', search);
export const useAdminCustomers = (search: string) =>
  useAdminList<AdminCustomerRow>('/admin/customers', search);
export const useAdminInventory = (search: string) =>
  useAdminList<InventoryRowDto>('/admin/inventory', search);
export const useAdminMovements = (search: string) =>
  useAdminList<InventoryMovementDto>('/admin/inventory/movements', search);
export const useProductMovements = (productId: number, search: string) =>
  useAdminList<InventoryMovementDto>(`/admin/inventory/${productId}/movements`, search);

export function useAdminOrder(orderNumber: string) {
  return useQuery<AdminOrderDto>({
    queryKey: key('order', orderNumber),
    queryFn: ({ signal }) =>
      apiGet<AdminOrderDto>(`/admin/orders/${encodeURIComponent(orderNumber)}`, signal).then(
        (r) => r.data,
      ),
  });
}

/** Cancels a paid order (F-42); the response is the updated order. */
export const useCancelOrder = (orderNumber: string) =>
  useAdminMutation((body: CancelOrderRequest) =>
    apiRequest<AdminOrderDto>(`/admin/orders/${encodeURIComponent(orderNumber)}/cancel`, {
      method: 'POST',
      body,
    }).then((r) => r.data),
  );

/** Edits a paid order's shipping and/or billing address (F-43). */
export const useUpdateOrderAddress = (orderNumber: string) =>
  useAdminMutation((body: UpdateOrderAddressRequest) =>
    apiRequest<AdminOrderDto>(`/admin/orders/${encodeURIComponent(orderNumber)}/address`, {
      method: 'PATCH',
      body,
    }).then((r) => r.data),
  );

export function useAdminCustomer(userId: number) {
  return useQuery<AdminCustomerDetail>({
    queryKey: key('customer', userId),
    queryFn: ({ signal }) =>
      apiGet<AdminCustomerDetail>(`/admin/customers/${userId}`, signal).then((r) => r.data),
  });
}

export function useAdminProduct(productId: number) {
  return useQuery<AdminProductDto>({
    queryKey: key('product', productId),
    queryFn: ({ signal }) =>
      apiGet<AdminProductDto>(`/admin/products/${productId}`, signal).then((r) => r.data),
  });
}

/** Admin mutations refresh every admin query and the storefront data they affect. */
function useAdminMutation<V, R>(request: (vars: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['admin'] });
      void client.invalidateQueries({ queryKey: ['products'] });
      void client.invalidateQueries({ queryKey: ['product'] });
    },
  });
}

export const useUpdateCustomer = (userId: number) =>
  useAdminMutation((body: AdminUpdateCustomerRequest) =>
    apiRequest<AdminCustomerDetail>(`/admin/customers/${userId}`, { method: 'PATCH', body }).then(
      (r) => r.data,
    ),
  );

export const useAdminCreateAddress = (userId: number) =>
  useAdminMutation((body: CreateAddressRequest) =>
    apiRequest<AddressDto>(`/admin/customers/${userId}/addresses`, { method: 'POST', body }).then(
      (r) => r.data,
    ),
  );

export const useAdminUpdateAddress = (userId: number) =>
  useAdminMutation(({ id, body }: { id: number; body: UpdateAddressRequest }) =>
    apiRequest<AddressDto>(`/admin/customers/${userId}/addresses/${id}`, {
      method: 'PATCH',
      body,
    }).then((r) => r.data),
  );

export const useAdminDeleteAddress = (userId: number) =>
  useAdminMutation((id: number) =>
    apiRequest<void>(`/admin/customers/${userId}/addresses/${id}`, { method: 'DELETE' }),
  );

export const useAdminUpdateCard = (userId: number) =>
  useAdminMutation(({ id, body }: { id: number; body: UpdatePaymentMethodRequest }) =>
    apiRequest<PaymentMethodDto>(`/admin/customers/${userId}/payment-methods/${id}`, {
      method: 'PATCH',
      body,
    }).then((r) => r.data),
  );

export const useAdminDeleteCard = (userId: number) =>
  useAdminMutation((id: number) =>
    apiRequest<void>(`/admin/customers/${userId}/payment-methods/${id}`, { method: 'DELETE' }),
  );

export const useAdjustInventory = () =>
  useAdminMutation(({ productId, body }: { productId: number; body: InventoryAdjustmentRequest }) =>
    apiRequest<{ productId: number; stockQuantity: number; movement: InventoryMovementDto }>(
      `/admin/inventory/${productId}/adjustments`,
      { method: 'POST', body },
    ).then((r) => r.data),
  );

export const useCreateProduct = () =>
  useAdminMutation((body: CreateProductRequest) =>
    apiRequest<AdminProductDto>('/admin/products', { method: 'POST', body }).then((r) => r.data),
  );

export const useUpdateProduct = (productId: number) =>
  useAdminMutation((body: UpdateProductRequest) =>
    apiRequest<AdminProductDto>(`/admin/products/${productId}`, { method: 'PATCH', body }).then(
      (r) => r.data,
    ),
  );

/**
 * The sales report PDF URL (F-35). The browser downloads it natively from a link: the response is
 * an attachment, not JSON, so it does not go through `apiRequest`.
 */
export function salesReportUrl(search: string): string {
  return `/api/admin/reports/sales.pdf?${search}`;
}

/** Any order's invoice PDF, downloaded natively like the sales report. */
export function adminInvoiceUrl(orderNumber: string): string {
  return `/api/admin/orders/${encodeURIComponent(orderNumber)}/invoice.pdf`;
}
