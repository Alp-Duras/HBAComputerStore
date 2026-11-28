import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CheckoutQuoteDto,
  CheckoutRequest,
  OrderDto,
  OrderSummaryDto,
  PageMeta,
  ProvinceCode,
  ShippingMethod,
} from '@bha/shared';
import { apiGet, apiRequest } from './apiClient';
import { queryKeys } from './queryKeys';

/** The itemized checkout quote for a province and method (T-5.1). Never computed in the browser. */
export function useQuote(province: ProvinceCode | null, method: ShippingMethod, enabled = true) {
  return useQuery<CheckoutQuoteDto>({
    queryKey: queryKeys.quote(province ?? '', method),
    queryFn: ({ signal }) =>
      apiRequest<CheckoutQuoteDto>('/checkout/quote', {
        method: 'POST',
        body: { shippingProvince: province, shippingMethod: method },
        signal,
      }).then((r) => r.data),
    enabled: enabled && province !== null,
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

/** `POST /api/checkout`. On success the cart is empty and order history is stale. */
export function usePlaceOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CheckoutRequest) =>
      apiRequest<{ order: OrderDto }>('/checkout', { method: 'POST', body }).then(
        (r) => r.data.order,
      ),
    onSuccess: (order) => {
      client.setQueryData(queryKeys.order(order.orderNumber), order);
      void client.invalidateQueries({ queryKey: queryKeys.cart });
      // Quotes are not refetched here: the checkout page navigates away, and a quote for an
      // empty cart would only answer CART_EMPTY.
      void client.invalidateQueries({ queryKey: ['account'] });
    },
  });
}

export function useOrders(page: number) {
  return useQuery<{ data: OrderSummaryDto[]; meta: PageMeta }>({
    queryKey: queryKeys.orders(page),
    queryFn: ({ signal }) =>
      apiGet<OrderSummaryDto[], PageMeta>(`/account/orders?page=${page}`, signal),
    placeholderData: keepPreviousData,
  });
}

/**
 * The customer's invoice PDF for one of their orders. The browser downloads it natively from a
 * link: the response is an attachment, not JSON, so it does not go through `apiRequest`.
 */
export function invoiceUrl(orderNumber: string): string {
  return `/api/account/orders/${encodeURIComponent(orderNumber)}/invoice.pdf`;
}

export function useOrder(orderNumber: string) {
  return useQuery<OrderDto>({
    queryKey: queryKeys.order(orderNumber),
    queryFn: ({ signal }) =>
      apiGet<OrderDto>(`/account/orders/${encodeURIComponent(orderNumber)}`, signal).then(
        (r) => r.data,
      ),
  });
}
