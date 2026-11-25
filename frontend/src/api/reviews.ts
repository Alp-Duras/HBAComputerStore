import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateReviewRequest,
  ReviewDto,
  ReviewListMeta,
  ReviewStatus,
  UpdateReviewRequest,
} from '@bha/shared';
import { apiGet, apiRequest } from './apiClient';
import { queryKeys } from './queryKeys';

/** Published reviews with the summary and the viewer's own review (F-18). */
export function useProductReviews(productId: number, page: number) {
  return useQuery({
    queryKey: queryKeys.reviews(productId, page),
    queryFn: ({ signal }) =>
      apiGet<ReviewDto[], ReviewListMeta>(`/products/${productId}/reviews?page=${page}`, signal),
  });
}

/** Review writes refresh the product's reviews and its listing stars. */
function useReviewMutation<V>(productId: number, request: (vars: V) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['reviews', productId] });
      void client.invalidateQueries({ queryKey: queryKeys.product(productId) });
      void client.invalidateQueries({ queryKey: ['products'] });
      void client.invalidateQueries({ queryKey: queryKeys.adminReviews(productId) });
    },
  });
}

export const useCreateReview = (productId: number) =>
  useReviewMutation(productId, (body: CreateReviewRequest) =>
    apiRequest<ReviewDto>(`/products/${productId}/reviews`, { method: 'POST', body }).then(
      (r) => r.data,
    ),
  );

export const useUpdateReview = (productId: number) =>
  useReviewMutation(productId, ({ id, body }: { id: number; body: UpdateReviewRequest }) =>
    apiRequest<ReviewDto>(`/reviews/${id}`, { method: 'PATCH', body }).then((r) => r.data),
  );

export const useDeleteReview = (productId: number) =>
  useReviewMutation(productId, (id: number) =>
    apiRequest<null>(`/reviews/${id}`, { method: 'DELETE' }),
  );

/** Every review of a product including hidden ones (admin). */
export function useAdminReviews(productId: number) {
  return useQuery({
    queryKey: queryKeys.adminReviews(productId),
    queryFn: ({ signal }) =>
      apiGet<ReviewDto[]>(`/admin/products/${productId}/reviews`, signal).then((r) => r.data),
  });
}

export const useSetReviewStatus = (productId: number) =>
  useReviewMutation(productId, ({ id, status }: { id: number; status: ReviewStatus }) =>
    apiRequest<ReviewDto>(`/admin/reviews/${id}`, { method: 'PATCH', body: { status } }),
  );
