import { z } from 'zod';
import { isCommonPassword } from './common-passwords';
import { PROVINCE_CODES, type ProvinceCode } from './provinces';

export type Role = 'customer' | 'admin';
export type UserStatus = 'active' | 'disabled';

export interface UserDto {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
}

export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'other';
export const CARD_BRANDS = ['visa', 'mastercard', 'amex', 'other'] as const;

/** Display metadata for a card (ADR-028). There is no field for a card number or CVV. */
export interface CardMetadataInput {
  brand: CardBrand;
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string;
}

export interface AddressInput {
  fullName: string;
  line1: string;
  line2?: string | null;
  city: string;
  province: ProvinceCode;
  postalCode: string;
  phone?: string | null;
}

export type AddressKind = 'shipping' | 'billing';

export interface AddressDto {
  id: number;
  kind: AddressKind;
  isDefault: boolean;
  fullName: string;
  line1: string;
  line2: string | null;
  city: string;
  province: ProvinceCode;
  postalCode: string;
  phone: string | null;
  country: 'CA';
}

export interface PaymentMethodDto {
  id: number;
  brand: CardBrand;
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string;
  billingAddressId: number | null;
  isDefault: boolean;
}

/** `GET /api/account`: the profile plus default address and card summaries (R-13). */
export interface AccountDto {
  user: UserDto;
  defaultShippingAddress: AddressDto | null;
  defaultBillingAddress: AddressDto | null;
  defaultPaymentMethod: PaymentMethodDto | null;
}

export interface SessionDto {
  user: UserDto | null;
}

// --- field rules (API.md "Validation rules") -------------------------------------------------

/** ADR-029: usernames that are reserved for the store. */
export const RESERVED_USERNAMES = ['admin', 'administrator', 'support', 'bha', 'root', 'system'];

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

export const usernameSchema = z
  .string({ error: 'Enter a username.' })
  .trim()
  .min(3, 'Use 3 to 30 characters.')
  .max(30, 'Use 3 to 30 characters.')
  .regex(
    /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/,
    'Use letters, numbers, dots, dashes or underscores, starting and ending with a letter or number.',
  )
  .refine((u) => !RESERVED_USERNAMES.includes(u.toLowerCase()), 'This username is reserved.');

export const emailSchema = z
  .string({ error: 'Enter an email address.' })
  .trim()
  .max(254, 'Use at most 254 characters.')
  .pipe(z.email('Enter an email address like name@example.com.'))
  .transform((e) => e.toLowerCase());

/** The password policy without the cross-field checks (FR-ACC-1). */
export const passwordSchema = z
  .string({ error: 'Enter a password.' })
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`)
  .refine((p) => !isCommonPassword(p), 'This password is too common. Choose another.');

/** True when the password equals the username or email, ignoring case (FR-ACC-1). */
export function passwordMatchesIdentity(
  password: string,
  identity: { username?: string; email?: string },
): boolean {
  const p = password.trim().toLowerCase();
  return (
    p === identity.username?.trim().toLowerCase() || p === identity.email?.trim().toLowerCase()
  );
}

const personName = (label: string) =>
  z
    .string({ error: `Enter a ${label}.` })
    .trim()
    .min(1, `Enter a ${label}.`)
    .max(80, 'Use at most 80 characters.')
    .refine((v) => /\p{L}/u.test(v), `Enter a ${label} with at least one letter.`);

/** Optional phone: 10–15 digits after removing spaces, dashes, brackets and +. Stored as digits. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()+.]/g, ''))
  .pipe(
    z.union([
      z.literal(''),
      z.string().regex(/^\d{10,15}$/, 'Enter a phone number with 10 to 15 digits.'),
    ]),
  )
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const POSTAL_CODE_PATTERN =
  /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/i;

/** Normalises a Canadian postal code to `A1A 1A1`. */
export function normalizePostalCode(value: string): string {
  const compact = value.replace(/[\s-]/g, '').toUpperCase();
  return compact.length === 6 ? `${compact.slice(0, 3)} ${compact.slice(3)}` : value.trim();
}

export const postalCodeSchema = z
  .string({ error: 'Enter a postal code.' })
  .trim()
  .regex(POSTAL_CODE_PATTERN, 'Enter a postal code like M5V 2T6.')
  .transform(normalizePostalCode);

const optionalLine = z
  .string()
  .trim()
  .max(120, 'Use at most 120 characters.')
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const addressInputSchema = z.strictObject({
  fullName: personName('full name'),
  line1: z
    .string({ error: 'Enter a street address.' })
    .trim()
    .min(1, 'Enter a street address.')
    .max(120, 'Use at most 120 characters.'),
  line2: optionalLine,
  city: z
    .string({ error: 'Enter a city.' })
    .trim()
    .min(1, 'Enter a city.')
    .max(80, 'Use at most 80 characters.'),
  province: z.enum(PROVINCE_CODES, { error: 'Choose a province or territory.' }),
  postalCode: postalCodeSchema,
  phone: phoneSchema,
});
export type AddressInputParsed = z.infer<typeof addressInputSchema>;

/** Whether a card expiry is the current month or later (UTC) and at most 20 years ahead. */
export function cardExpiryProblem(
  month: number,
  year: number,
  now: Date = new Date(),
): 'invalid' | 'expired' | null {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) {
    return 'invalid';
  }
  const thisYear = now.getUTCFullYear();
  const thisMonth = now.getUTCMonth() + 1;
  if (year < thisYear || (year === thisYear && month < thisMonth)) return 'expired';
  if (year > thisYear + 20) return 'invalid';
  return null;
}

const holderName = z
  .string({ error: 'Enter the name on the card.' })
  .trim()
  .min(2, 'Enter the name on the card.')
  .max(80, 'Use at most 80 characters.');
const expMonth = z
  .number({ error: 'Enter the expiry month.' })
  .int()
  .min(1, 'Enter a valid expiry date.')
  .max(12, 'Enter a valid expiry date.');
const expYear = z
  .number({ error: 'Enter the expiry year.' })
  .int()
  .min(2000, 'Enter a valid expiry date.')
  .max(2100, 'Enter a valid expiry date.');

function checkExpiry(
  card: { expMonth?: number | undefined; expYear?: number | undefined },
  ctx: z.RefinementCtx,
): void {
  if (card.expMonth === undefined || card.expYear === undefined) return;
  const problem = cardExpiryProblem(card.expMonth, card.expYear);
  if (problem) {
    ctx.addIssue({
      code: 'custom',
      path: ['expMonth'],
      message: problem === 'expired' ? 'This card has expired.' : 'Enter a valid expiry date.',
    });
  }
}

/**
 * Card display metadata (ADR-028). Strict: a `number`, `cardNumber`, `pan`, `cvv` or `cvc` field
 * is an unknown key and is rejected with 400 (R-76).
 */
export const cardMetadataSchema = z
  .strictObject({
    brand: z.enum(CARD_BRANDS, { error: 'Choose a card brand.' }),
    last4: z.string().regex(/^\d{4}$/, 'The last 4 digits must be 4 numbers.'),
    expMonth,
    expYear,
    holderName,
  })
  .superRefine(checkExpiry);

// --- request schemas ---------------------------------------------------------------------------

export const registerSchema = z
  .strictObject({
    username: usernameSchema,
    email: emailSchema,
    firstName: personName('first name'),
    lastName: personName('last name'),
    password: passwordSchema,
    phone: phoneSchema,
    shippingAddress: addressInputSchema.nullable().optional(),
    billingSameAsShipping: z.boolean().optional(),
    billingAddress: addressInputSchema.nullable().optional(),
    card: cardMetadataSchema.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (passwordMatchesIdentity(v.password, v)) {
      ctx.addIssue({
        code: 'custom',
        path: ['password'],
        message: 'The password must not be your username or email.',
      });
    }
  });
export type RegisterRequest = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({
  identifier: z
    .string({ error: 'Enter your username or email.' })
    .trim()
    .min(3, 'Enter your username or email.')
    .max(254, 'Use at most 254 characters.'),
  password: z
    .string({ error: 'Enter your password.' })
    .min(1, 'Enter your password.')
    .max(PASSWORD_MAX, 'Use at most 128 characters.'),
});
export type LoginRequest = z.infer<typeof loginSchema>;

export const updateProfileSchema = z
  .strictObject({
    firstName: personName('first name').optional(),
    lastName: personName('last name').optional(),
    phone: phoneSchema,
  })
  .refine((v) => Object.keys(v).length > 0, 'Change at least one field.');
export type UpdateProfileRequest = z.infer<typeof updateProfileSchema>;

const currentPassword = z
  .string({ error: 'Enter your current password.' })
  .min(1, 'Enter your current password.')
  .max(PASSWORD_MAX);

export const changeEmailSchema = z.strictObject({ email: emailSchema, currentPassword });
export type ChangeEmailRequest = z.infer<typeof changeEmailSchema>;

export const changePasswordSchema = z.strictObject({
  currentPassword,
  newPassword: passwordSchema,
});
export type ChangePasswordRequest = z.infer<typeof changePasswordSchema>;

export const ADDRESS_KINDS = ['shipping', 'billing'] as const;

export const createAddressSchema = addressInputSchema.extend({
  kind: z.enum(ADDRESS_KINDS),
  isDefault: z.boolean().optional(),
});
export type CreateAddressRequest = z.infer<typeof createAddressSchema>;

export const updateAddressSchema = addressInputSchema
  .partial()
  .extend({ isDefault: z.literal(true).optional() })
  .refine((v) => Object.keys(v).length > 0, 'Change at least one field.');
export type UpdateAddressRequest = z.infer<typeof updateAddressSchema>;

export const createPaymentMethodSchema = z
  .strictObject({
    brand: z.enum(CARD_BRANDS, { error: 'Choose a card brand.' }),
    last4: z.string().regex(/^\d{4}$/, 'The last 4 digits must be 4 numbers.'),
    expMonth,
    expYear,
    holderName,
    billingAddressId: z.number().int().positive().nullable().optional(),
    isDefault: z.boolean().optional(),
  })
  .superRefine(checkExpiry);
export type CreatePaymentMethodRequest = z.infer<typeof createPaymentMethodSchema>;

export const updatePaymentMethodSchema = z
  .strictObject({
    holderName: holderName.optional(),
    expMonth: expMonth.optional(),
    expYear: expYear.optional(),
    billingAddressId: z.number().int().positive().nullable().optional(),
    isDefault: z.literal(true).optional(),
  })
  .superRefine((v, ctx) => {
    if ((v.expMonth === undefined) !== (v.expYear === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['expMonth'],
        message: 'Enter both the expiry month and year.',
      });
    }
    checkExpiry(v, ctx);
    if (Object.keys(v).length === 0) {
      ctx.addIssue({ code: 'custom', path: [], message: 'Change at least one field.' });
    }
  });
export type UpdatePaymentMethodRequest = z.infer<typeof updatePaymentMethodSchema>;

const pathId = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const addressIdParamsSchema = z.strictObject({ addressId: pathId });
export const paymentMethodIdParamsSchema = z.strictObject({ id: pathId });

/** "Visa ending 4242, expires 12/28" (DESIGN.md §12). */
export function describeCard(
  card: Pick<PaymentMethodDto, 'brand' | 'last4' | 'expMonth' | 'expYear'>,
): string {
  const names: Record<CardBrand, string> = {
    visa: 'Visa',
    mastercard: 'Mastercard',
    amex: 'American Express',
    other: 'Card',
  };
  return `${names[card.brand]} ending ${card.last4}, expires ${String(card.expMonth).padStart(2, '0')}/${String(card.expYear).slice(-2)}`;
}
