import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import {
  addressInputSchema,
  describeCard,
  formatMoney,
  PAYMENT_DECLINED_MESSAGE,
  PROVINCE_CODES,
  type AddressDto,
  type CheckoutQuoteDto,
  type CheckoutRequest,
  type PaymentMethodDto,
  type ProvinceCode,
  type ShippingMethod,
  type UserDto,
} from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { usePlaceOrder, useQuote } from '../../api/checkout';
import { queryKeys } from '../../api/queryKeys';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { ErrorSummary } from '../../components/ErrorSummary';
import { Radio } from '../../components/Radio';
import { Skeleton } from '../../components/Skeleton';
import { TotalsSummary } from '../../components/TotalsSummary';
import { issuesResolver, parseInto, summaryItems, type FormIssue } from '../../lib/form';
import { formatAddress } from '../../routes/account/AddressesPage';
import { AddressFields, EMPTY_ADDRESS, fieldId } from '../account/AddressFields';
import { CardForm, DemoPaymentNote, type CardFormHandle } from './CardForm';
import styles from './Checkout.module.css';

type AddressValues = typeof EMPTY_ADDRESS;

interface CheckoutValues {
  shippingChoice: string;
  shippingAddress: AddressValues;
  saveShipping: boolean;
  shippingMethod: ShippingMethod;
  billingSame: boolean;
  billingChoice: string;
  billingAddress: AddressValues;
  paymentChoice: string;
  saveCard: boolean;
}

type CheckoutBase = Pick<CheckoutRequest, 'shipping' | 'billing' | 'shippingMethod' | 'save'>;

const NEW = 'new';

function isProvince(value: string): value is ProvinceCode {
  return (PROVINCE_CODES as readonly string[]).includes(value);
}

/** Validates the chosen options with the shared address schema; saved choices need no input. */
const resolver = issuesResolver((v: CheckoutValues, issues: FormIssue[]): CheckoutBase => {
  const shipping: CheckoutRequest['shipping'] =
    v.shippingChoice === NEW
      ? { address: parseInto(addressInputSchema, v.shippingAddress, issues, ['shippingAddress'])! }
      : { addressId: Number(v.shippingChoice) };
  let billing: CheckoutRequest['billing'] = { sameAsShipping: true };
  if (!v.billingSame) {
    billing =
      v.billingChoice === NEW
        ? { address: parseInto(addressInputSchema, v.billingAddress, issues, ['billingAddress'])! }
        : { addressId: Number(v.billingChoice) };
  }
  return {
    shipping,
    billing,
    shippingMethod: v.shippingMethod,
    save: { shippingAsDefault: v.shippingChoice === NEW && v.saveShipping, card: v.saveCard },
  };
});

export interface CheckoutFormProps {
  user: UserDto;
  addresses: AddressDto[];
  cards: PaymentMethodDto[];
}

/**
 * The signed-in checkout (DESIGN.md §11): shipping, billing, payment, then a sticky review with
 * the server quote and Place order. Amounts always come from the quote (R-74, R-80); card
 * numbers and CVVs stay in CardForm (ADR-028).
 */
export function CheckoutForm({ user, addresses, cards }: CheckoutFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const placeOrder = usePlaceOrder();
  const cardRef = useRef<CardFormHandle>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const declineRef = useRef<HTMLDivElement>(null);
  const changedRef = useRef<HTMLDivElement>(null);
  const [declined, setDeclined] = useState(false);
  // Counts declines so focus moves to the banner after every decline, once it has rendered.
  const [declineCount, setDeclineCount] = useState(0);
  useEffect(() => {
    if (declineCount > 0) declineRef.current?.focus();
  }, [declineCount]);
  const [priceChanged, setPriceChanged] = useState(false);
  const [orderError, setOrderError] = useState<ApiError | null>(null);

  const shippingAddresses = addresses.filter((a) => a.kind === 'shipping');
  const billingAddresses = addresses.filter((a) => a.kind === 'billing');
  const defaultShipping = shippingAddresses.find((a) => a.isDefault) ?? shippingAddresses[0];
  const defaultBilling = billingAddresses.find((a) => a.isDefault) ?? billingAddresses[0];
  const defaultCard = cards.find((c) => c.isDefault) ?? cards[0];

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutValues, unknown, CheckoutBase>({
    resolver,
    defaultValues: {
      shippingChoice: defaultShipping ? String(defaultShipping.id) : NEW,
      shippingAddress: { ...EMPTY_ADDRESS, fullName: `${user.firstName} ${user.lastName}` },
      saveShipping: false,
      shippingMethod: 'regular',
      billingSame: true,
      billingChoice: defaultBilling ? String(defaultBilling.id) : NEW,
      billingAddress: EMPTY_ADDRESS,
      paymentChoice: defaultCard ? String(defaultCard.id) : NEW,
      saveCard: false,
    },
    mode: 'onTouched',
  });

  const shippingChoice = watch('shippingChoice');
  const typedProvince = watch('shippingAddress.province');
  const method = watch('shippingMethod');
  const billingSame = watch('billingSame');
  const billingChoice = watch('billingChoice');
  const paymentChoice = watch('paymentChoice');

  const province: ProvinceCode | null =
    shippingChoice === NEW
      ? isProvince(typedProvince)
        ? typedProvince
        : null
      : (addresses.find((a) => a.id === Number(shippingChoice))?.province ?? null);

  const quote = useQuote(province, method);
  const otherQuote = useQuote(province, method === 'regular' ? 'express' : 'regular');
  const quoteFor = (m: ShippingMethod) => (m === method ? quote.data : otherQuote.data);
  const feeLabel = (m: ShippingMethod) => {
    const q = quoteFor(m);
    if (!q) return undefined;
    return q.totals.shipping.cents === 0 ? 'Free' : formatMoney(q.totals.shipping);
  };

  const focus = (ref: React.RefObject<HTMLElement | null>) =>
    window.requestAnimationFrame(() => ref.current?.focus());

  const onSubmit = handleSubmit(
    async (base) => {
      setOrderError(null);
      const current = quote.data;
      if (!current) return;
      let payment: CheckoutRequest['payment'];
      if (paymentChoice === NEW) {
        const card = cardRef.current?.collect();
        if (!card) return;
        payment = { card };
      } else {
        payment = { paymentMethodId: Number(paymentChoice) };
      }
      try {
        const order = await placeOrder.mutateAsync({
          ...base,
          payment,
          quote: { quoteVersion: current.quoteVersion, expectedTotal: current.totals.total },
        });
        navigate(`/orders/${order.orderNumber}/confirmation`, { replace: true });
      } catch (error) {
        cardRef.current?.clearSensitive();
        if (!(error instanceof ApiError)) throw error;
        if (error.code === 'PAYMENT_DECLINED') {
          setDeclined(true);
          setPriceChanged(false);
          setDeclineCount((n) => n + 1);
          return;
        }
        setDeclined(false);
        if (error.code === 'PRICE_CHANGED') {
          const fresh = (error.details[0] as { quote?: CheckoutQuoteDto } | undefined)?.quote;
          if (fresh && province) queryClient.setQueryData(queryKeys.quote(province, method), fresh);
          setPriceChanged(true);
          focus(changedRef);
          return;
        }
        setOrderError(error);
        focus(summaryRef);
      }
    },
    () => focus(summaryRef),
  );

  const items = summaryItems(errors, (path) => `checkout-${fieldId(path)}`);
  const quoteError = quote.error instanceof ApiError ? quote.error : null;
  const busy = isSubmitting || placeOrder.isPending;

  return (
    <form className={styles.layout} onSubmit={onSubmit} noValidate>
      <div className={styles.steps}>
        <ErrorSummary ref={summaryRef} items={items} />
        {orderError && (
          <Banner
            ref={summaryRef}
            tone="danger"
            role="alert"
            title={orderError.message}
            requestId={orderError.requestId}
            actions={<Link to="/cart">Return to cart</Link>}
          />
        )}

        <section className={styles.section} aria-labelledby="step-account">
          <h2 id="step-account" className={styles.stepTitle}>
            <span className={styles.stepNumber}>1</span> Account
          </h2>
          <p>
            Signed in as <strong>{user.username}</strong> ({user.email})
          </p>
        </section>

        <section className={styles.section} aria-labelledby="step-shipping">
          <h2 id="step-shipping" className={styles.stepTitle}>
            <span className={styles.stepNumber}>2</span> Shipping
          </h2>
          <fieldset className={styles.choices}>
            <legend className={styles.legend}>Ship to</legend>
            {shippingAddresses.map((a) => (
              <Radio
                key={a.id}
                value={String(a.id)}
                label={`${a.fullName}${a.isDefault ? ' (default)' : ''}`}
                detail={formatAddress(a)}
                {...register('shippingChoice')}
              />
            ))}
            <Radio
              value={NEW}
              label="Use a different address for this order"
              {...register('shippingChoice')}
            />
          </fieldset>
          {shippingChoice === NEW && (
            <div className={styles.subform}>
              <AddressFields<CheckoutValues>
                register={register}
                errors={errors}
                prefix="shippingAddress"
                section="shipping"
                idPrefix="checkout"
              />
              <Checkbox label="Save as my default shipping address" {...register('saveShipping')} />
            </div>
          )}
          <fieldset className={styles.choices}>
            <legend className={styles.legend}>Shipping method</legend>
            <Radio
              value="regular"
              label="Regular"
              detail={feeLabel('regular') ?? 'Choose an address to see the price'}
              {...register('shippingMethod')}
            />
            <Radio
              value="express"
              label="Express"
              detail={feeLabel('express') ?? 'Choose an address to see the price'}
              {...register('shippingMethod')}
            />
          </fieldset>
        </section>

        <section className={styles.section} aria-labelledby="step-billing">
          <h2 id="step-billing" className={styles.stepTitle}>
            <span className={styles.stepNumber}>3</span> Billing
          </h2>
          <Checkbox label="Same as shipping address" {...register('billingSame')} />
          {!billingSame && (
            <>
              <fieldset className={styles.choices}>
                <legend className={styles.legend}>Billing address</legend>
                {billingAddresses.map((a) => (
                  <Radio
                    key={a.id}
                    value={String(a.id)}
                    label={`${a.fullName}${a.isDefault ? ' (default)' : ''}`}
                    detail={formatAddress(a)}
                    {...register('billingChoice')}
                  />
                ))}
                <Radio
                  value={NEW}
                  label="Use a different billing address"
                  {...register('billingChoice')}
                />
              </fieldset>
              {billingChoice === NEW && (
                <div className={styles.subform}>
                  <AddressFields<CheckoutValues>
                    register={register}
                    errors={errors}
                    prefix="billingAddress"
                    section="billing"
                    idPrefix="checkout"
                  />
                </div>
              )}
            </>
          )}
        </section>

        <section className={styles.section} aria-labelledby="step-payment">
          <h2 id="step-payment" className={styles.stepTitle}>
            <span className={styles.stepNumber}>4</span> Payment
          </h2>
          {declined && (
            <Banner
              ref={declineRef}
              tone="danger"
              role="alert"
              title={PAYMENT_DECLINED_MESSAGE}
              actions={<Link to="/cart">Return to cart</Link>}
            >
              Check the card details or use a different card, then place the order again.
            </Banner>
          )}
          <DemoPaymentNote />
          <fieldset className={styles.choices}>
            <legend className={styles.legend}>Pay with</legend>
            {cards.map((c) => (
              <Radio
                key={c.id}
                value={String(c.id)}
                label={describeCard(c)}
                detail={c.holderName}
                {...register('paymentChoice')}
              />
            ))}
            <Radio value={NEW} label="Use a different card" {...register('paymentChoice')} />
          </fieldset>
          {paymentChoice === NEW && (
            <div className={styles.subform}>
              <CardForm
                ref={cardRef}
                idPrefix="checkout-card"
                showNote={false}
                defaultHolderName={`${user.firstName} ${user.lastName}`}
              />
              <Checkbox
                label="Save this card (only the brand, last 4 digits and expiry are saved)"
                {...register('saveCard')}
              />
            </div>
          )}
        </section>
      </div>

      <aside className={styles.review} aria-labelledby="step-review">
        <h2 id="step-review" className={styles.stepTitle}>
          <span className={styles.stepNumber}>5</span> Review
        </h2>
        {priceChanged && (
          <Banner
            ref={changedRef}
            tone="warning"
            role="alert"
            title="Prices were updated since you reviewed your order."
          >
            Check the new total, then place your order again. Nothing was charged.
          </Banner>
        )}
        {!province && (
          <p className={styles.muted}>Choose a shipping address to see taxes and the total.</p>
        )}
        {province && quote.isPending && <Skeleton shape="block" count={3} />}
        {quoteError && (
          <Banner
            tone="danger"
            role="alert"
            title={quoteError.message}
            requestId={quoteError.requestId}
            actions={<Link to="/cart">Return to cart</Link>}
          />
        )}
        {quote.data && !quoteError && (
          <>
            <ul className={styles.reviewLines} role="list" aria-label="Items">
              {quote.data.lines.map((line) => (
                <li key={line.product.id} className={styles.reviewLine}>
                  <span className={styles.reviewName}>{line.product.displayName}</span>
                  <span className={styles.reviewAmount}>
                    {line.lineTotal ? formatMoney(line.lineTotal) : ''}
                  </span>
                  <span className={styles.reviewMeta}>
                    Qty {line.quantity}
                    {line.unitPrice?.basis === 'catalog_converted'
                      ? ', converted price'
                      : ', store price'}
                  </span>
                </li>
              ))}
            </ul>
            <div aria-live="polite">
              <TotalsSummary totals={quote.data.totals} pending={quote.isFetching} />
            </div>
          </>
        )}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          full
          loading={busy}
          loadingLabel="Placing order…"
          disabled={!quote.data || !!quoteError || quote.isFetching}
        >
          Place order
        </Button>
        <p className={styles.note}>
          Catalog prices use the fixed 2026-10-21 EUR conversion snapshot. Taxes are calculated for
          this demonstration store and are not tax advice. No money is charged.
        </p>
      </aside>
    </form>
  );
}
