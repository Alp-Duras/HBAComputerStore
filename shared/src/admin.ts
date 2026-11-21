import { z } from 'zod';
import {
  CATEGORY_SLUGS,
  CATEGORY_SPEC_NAMES,
  type Availability,
  type CategorySlug,
} from './catalog';
import type { AddressDto, PaymentMethodDto, UserDto, UserStatus } from './identity';
import { addressInputSchema, emailSchema, phoneSchema } from './identity';
import type { CadMoney, EurMoney } from './money';
import type { OrderDto, OrderStatus, OrderSummaryDto } from './ordering';
import { ORDER_STATUSES } from './ordering';
import type { PriceDto } from './pricing';

export interface AdminCustomerRef {
  id: number;
  username: string;
  name: string;
  email: string;
}

/** A sales-history row (R-40). */
export interface AdminOrderRow {
  orderNumber: string;
  placedAt: string;
  customer: AdminCustomerRef;
  itemCount: number;
  total: CadMoney;
  status: OrderStatus;
}

/** Order detail for administrators (R-41): the stored order plus who placed it. */
export interface AdminOrderDto extends OrderDto {
  customer: AdminCustomerRef;
  /** The administrator's reason for a cancellation (admin only). */
  cancelReason: string | null;
}

/** `POST /api/admin/orders/:orderNumber/cancel` (F-42, R-82). */
export const cancelOrderSchema = z.strictObject({
  reason: z
    .string({ error: 'Enter a reason.' })
    .trim()
    .min(1, 'Enter a reason.')
    .max(200, 'Use at most 200 characters.'),
});
export type CancelOrderRequest = z.infer<typeof cancelOrderSchema>;

/**
 * `PATCH /api/admin/orders/:orderNumber/address` (F-43, R-83). Orders keep no billing phone, so
 * the billing address takes no phone. The service also refuses a different shipping province.
 */
export const updateOrderAddressSchema = z
  .strictObject({
    shipping: addressInputSchema.optional(),
    billing: addressInputSchema.omit({ phone: true }).optional(),
  })
  .refine((v) => v.shipping !== undefined || v.billing !== undefined, 'Change an address.');
export type UpdateOrderAddressRequest = z.infer<typeof updateOrderAddressSchema>;

export interface AdminCustomerRow {
  id: number;
  username: string;
  email: string;
  name: string;
  status: UserStatus;
  orderCount: number;
  createdAt: string;
}

export interface AdminCustomerDetail {
  user: UserDto & { status: UserStatus; createdAt: string; lastLoginAt: string | null };
  addresses: AddressDto[];
  paymentMethods: PaymentMethodDto[];
  orders: OrderSummaryDto[];
}

export interface InventoryRowDto {
  productId: number;
  sku: string;
  name: string;
  category: { slug: CategorySlug; name: string };
  price: PriceDto | null;
  stockQuantity: number;
  availability: Availability;
  isActive: boolean;
  origin: 'catalog' | 'store';
}

export type MovementReason = 'sale' | 'admin_adjustment' | 'order_cancelled' | 'correction';

export interface InventoryMovementDto {
  id: number;
  productId: number;
  /** Product name and SKU, for the global movement log. */
  product: { name: string; sku: string } | null;
  delta: number;
  quantityAfter: number;
  reason: MovementReason;
  orderNumber: string | null;
  actor: { id: number; name: string } | null;
  note: string | null;
  createdAt: string;
}

/** Edit view of one product for administrators (DESIGN.md §13 "Product pricing"). */
export interface AdminProductDto {
  id: number;
  sku: string;
  name: string;
  origin: 'catalog' | 'store';
  category: { slug: CategorySlug; name: string };
  brand: { id: number; name: string };
  isActive: boolean;
  description: string | null;
  /** EUR source price from the read-only catalog (catalog products only). */
  sourcePrice: EurMoney | null;
  /** The fixed converted CAD snapshot price (catalog products only). */
  catalogPrice: CadMoney | null;
  /** The store-set CAD price that overrides the snapshot, or null. */
  storePrice: CadMoney | null;
  /** The effective customer price. */
  price: PriceDto | null;
  stockQuantity: number;
  imageUrl: string | null;
  specs: { name: string; valueText: string }[];
}

// --- query and body schemas -------------------------------------------------------------------

const pageParam = z.coerce.number().int().min(1).max(100_000).optional();
const searchText = z.string().trim().min(1).max(100).optional();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-10-22.')
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'Use a real date.')
  .optional();

export const ADMIN_ORDER_SORTS = ['placed_desc', 'placed_asc', 'total_desc', 'total_asc'] as const;
export type AdminOrderSort = (typeof ADMIN_ORDER_SORTS)[number];

export const adminOrdersQuerySchema = z
  .strictObject({
    customer: searchText,
    product: searchText,
    from: isoDate,
    to: isoDate,
    status: z.enum(ORDER_STATUSES).optional(),
    sort: z.enum(ADMIN_ORDER_SORTS).optional(),
    page: pageParam,
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'The start date must not be after the end date.',
    path: ['from'],
  });
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;

export const adminCustomersQuerySchema = z.strictObject({
  q: searchText,
  status: z.enum(['active', 'disabled']).optional(),
  page: pageParam,
});
export type AdminCustomersQuery = z.infer<typeof adminCustomersQuerySchema>;

const personName = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(80, 'Use at most 80 characters.')
  .refine((v) => /\p{L}/u.test(v), 'Enter a name with at least one letter.');

/** Admin customer edit (R-42). Usernames are not editable. */
export const adminUpdateCustomerSchema = z
  .strictObject({
    firstName: personName.optional(),
    lastName: personName.optional(),
    phone: phoneSchema,
    email: emailSchema.optional(),
    status: z.enum(['active', 'disabled']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Change at least one field.');
export type AdminUpdateCustomerRequest = z.infer<typeof adminUpdateCustomerSchema>;

export const userIdParamsSchema = z.strictObject({
  userId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
export const userAddressParamsSchema = z.strictObject({
  userId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  addressId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
export const userCardParamsSchema = z.strictObject({
  userId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const INVENTORY_STOCK_FILTERS = ['all', 'low', 'out'] as const;

export const adminInventoryQuerySchema = z.strictObject({
  q: searchText,
  category: z.enum(CATEGORY_SLUGS).optional(),
  stock: z.enum(INVENTORY_STOCK_FILTERS).optional(),
  page: pageParam,
});
export type AdminInventoryQuery = z.infer<typeof adminInventoryQuerySchema>;

export const ADJUSTMENT_REASONS = ['admin_adjustment', 'correction'] as const;

/** R-43: a signed, non-zero change with a reason and a note. */
export const inventoryAdjustmentSchema = z.strictObject({
  delta: z
    .number({ error: 'Enter a whole number.' })
    .int('Enter a whole number.')
    .min(-10_000, 'Use a change between -10,000 and 10,000.')
    .max(10_000, 'Use a change between -10,000 and 10,000.')
    .refine((d) => d !== 0, 'Enter a change other than 0.'),
  reason: z.enum(ADJUSTMENT_REASONS, { error: 'Choose a reason.' }),
  note: z.string().trim().min(1, 'Add a short note.').max(200, 'Use at most 200 characters.'),
});
export type InventoryAdjustmentRequest = z.infer<typeof inventoryAdjustmentSchema>;

export const productIdOnlyParamsSchema = z.strictObject({
  productId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const movementsQuerySchema = z
  .strictObject({
    from: isoDate,
    to: isoDate,
    reason: z.enum(['sale', 'admin_adjustment', 'order_cancelled', 'correction']).optional(),
    page: pageParam,
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'The start date must not be after the end date.',
    path: ['from'],
  });
export type MovementsQuery = z.infer<typeof movementsQuerySchema>;

/** Image hosts allowed by the CSP (API.md §7); admin image URLs must use one of them. */
export const IMAGE_URL_PATTERN =
  /^https:\/\/(cdna\.pcpartpicker\.com|fr\.pcpartpicker\.com|[a-z0-9-]+\.ssl-images-amazon\.com|m\.media-amazon\.com)\//i;

const priceCents = z
  .number({ error: 'Enter a price.' })
  .int('Enter the price in whole cents.')
  .min(0, 'The price cannot be negative.')
  .max(10_000_000, 'Use a price of at most $100,000.00.');

const specEntry = z.strictObject({
  name: z.string().trim().min(1).max(100),
  value: z
    .string()
    .trim()
    .min(1, 'Enter a value or leave the spec out.')
    .max(100, 'Use at most 100 characters.'),
});

/** R-45: a new store product (stored in app.db; the catalog is never written). */
export const createProductSchema = z
  .strictObject({
    category: z.enum(CATEGORY_SLUGS, { error: 'Choose a category.' }),
    brandId: z.number().int().positive().optional(),
    newBrandName: z.string().trim().min(2, 'Enter a brand name.').max(60).optional(),
    name: z.string().trim().min(3, 'Use 3 to 200 characters.').max(200, 'Use 3 to 200 characters.'),
    priceCadCents: priceCents.nullable(),
    initialQuantity: z
      .number({ error: 'Enter a quantity.' })
      .int('Enter a whole number.')
      .min(0, 'The quantity cannot be negative.')
      .max(100_000, 'Use at most 100,000.'),
    description: z.string().trim().max(5000, 'Use at most 5,000 characters.').nullable().optional(),
    imageUrl: z
      .string()
      .trim()
      .regex(IMAGE_URL_PATTERN, 'Use an https image address from an allowed image host.')
      .nullable()
      .optional(),
    specs: z.array(specEntry).max(40).optional(),
  })
  .superRefine((v, ctx) => {
    if ((v.brandId === undefined) === (v.newBrandName === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['brandId'],
        message: 'Choose a brand or enter a new one.',
      });
    }
    const allowed = CATEGORY_SPEC_NAMES[v.category] ?? [];
    const seen = new Set<string>();
    (v.specs ?? []).forEach((s, i) => {
      if (!allowed.includes(s.name)) {
        ctx.addIssue({
          code: 'custom',
          path: ['specs', i, 'name'],
          message: 'This spec does not belong to the category.',
        });
      }
      if (seen.has(s.name)) {
        ctx.addIssue({
          code: 'custom',
          path: ['specs', i, 'name'],
          message: 'Each spec can be given once.',
        });
      }
      seen.add(s.name);
    });
  });
export type CreateProductRequest = z.infer<typeof createProductSchema>;

/** R-45, FR-ADM-5: store price, description and visibility; name and specs for store products. */
export const updateProductSchema = z
  .strictObject({
    storePriceCadCents: priceCents.nullable().optional(),
    description: z.string().trim().max(5000, 'Use at most 5,000 characters.').nullable().optional(),
    isActive: z.boolean().optional(),
    name: z.string().trim().min(3).max(200).optional(),
    specs: z.array(specEntry).max(40).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Change at least one field.');
export type UpdateProductRequest = z.infer<typeof updateProductSchema>;

/** Parses a dollar amount typed by an administrator ("249.99") into integer cents, or null. */
export function parseDollarsToCents(input: string): number | null {
  const match = /^\s*\$?\s*(\d{1,7})(?:\.(\d{1,2}))?\s*$/.exec(input.replace(/,/g, ''));
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
