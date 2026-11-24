import { useRef, useState } from 'react';
import {
  describeCard,
  type AddressDto,
  type PaymentMethodDto,
  type UpdatePaymentMethodRequest,
} from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import {
  useAddresses,
  useCreatePaymentMethod,
  useDeletePaymentMethod,
  usePaymentMethods,
  useUpdatePaymentMethod,
} from '../../api/account';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { EmptyState } from '../../components/EmptyState';
import { Select } from '../../components/Select';
import { Skeleton } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { CardForm, type CardFormHandle } from '../../features/checkout/CardForm';
import { validateExpiry } from '../../features/checkout/card-validation';
import { usePageTitle } from '../../lib/use-page-title';
import { formatAddress } from './AddressesPage';
import formStyles from '../../features/account/AccountForms.module.css';
import styles from './AccountPage.module.css';

function billingOptions(addresses: AddressDto[]) {
  return [
    { value: '', label: 'No billing address' },
    ...addresses.map((a) => ({ value: String(a.id), label: `${a.fullName}, ${formatAddress(a)}` })),
  ];
}

/** Add a card: browser-validated number and CVV, metadata-only request (ADR-028). */
function AddCard({
  addresses,
  onDone,
}: {
  addresses: AddressDto[];
  onDone: (msg: string) => void;
}) {
  const create = useCreatePaymentMethod();
  const cardRef = useRef<CardFormHandle>(null);
  const defaultBilling = addresses.find((a) => a.kind === 'billing' && a.isDefault);
  const [billing, setBilling] = useState(defaultBilling ? String(defaultBilling.id) : '');
  const [error, setError] = useState<ApiError | null>(null);

  return (
    <form
      className={formStyles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const card = cardRef.current?.collect();
        if (!card) return;
        setError(null);
        create
          .mutateAsync({ ...card, billingAddressId: billing ? Number(billing) : null })
          .then(() => onDone('Card saved'))
          .catch((e: unknown) => setError(e instanceof ApiError ? e : null));
      }}
    >
      {error && (
        <Banner tone="danger" role="alert" title={error.message} requestId={error.requestId} />
      )}
      <CardForm ref={cardRef} idPrefix="new-card" />
      <Select
        label="Billing address"
        value={billing}
        options={billingOptions(addresses)}
        onChange={(e) => setBilling(e.target.value)}
      />
      <p className={styles.muted}>Only the brand, last 4 digits and expiry are saved.</p>
      <div className={formStyles.actions}>
        <Button type="submit" variant="primary" loading={create.isPending} loadingLabel="Saving…">
          Save card
        </Button>
        <Button
          variant="tertiary"
          onClick={() => {
            cardRef.current?.clearSensitive();
            onDone('');
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * Edit holder name, expiry or billing address. Brand and last 4 never change. `onSave` sends the
 * change (the customer's own API, or the admin API for R-42).
 */
export function EditCard({
  card,
  addresses,
  onDone,
  onSave,
}: {
  card: PaymentMethodDto;
  addresses: AddressDto[];
  onDone: (msg: string) => void;
  onSave: (id: number, body: UpdatePaymentMethodRequest) => Promise<unknown>;
}) {
  const [saving, setSaving] = useState(false);
  const [holder, setHolder] = useState(card.holderName);
  const [expiry, setExpiry] = useState(
    `${String(card.expMonth).padStart(2, '0')}/${String(card.expYear).slice(-2)}`,
  );
  const [billing, setBilling] = useState(
    card.billingAddressId ? String(card.billingAddressId) : '',
  );
  const [errors, setErrors] = useState<{ holder?: string; expiry?: string; form?: ApiError }>({});

  return (
    <form
      className={formStyles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const exp = validateExpiry(expiry);
        const holderError = holder.trim().length < 2 ? 'Enter the name on the card.' : undefined;
        const next = { holder: holderError, expiry: exp.ok ? undefined : exp.message };
        setErrors(next);
        if (!exp.ok || holderError) return;
        setSaving(true);
        onSave(card.id, {
          holderName: holder.trim(),
          expMonth: exp.expMonth,
          expYear: exp.expYear,
          billingAddressId: billing ? Number(billing) : null,
        })
          .then(() => onDone('Card updated'))
          .catch((e: unknown) => setErrors({ form: e instanceof ApiError ? e : undefined }))
          .finally(() => setSaving(false));
      }}
    >
      {errors.form && <Banner tone="danger" role="alert" title={errors.form.message} />}
      <TextField
        id={`card-${card.id}-holder`}
        label="Name on card"
        autoComplete="cc-name"
        value={holder}
        error={errors.holder}
        onChange={(e) => setHolder(e.target.value)}
      />
      <TextField
        id={`card-${card.id}-expiry`}
        label="Expiry"
        helper="MM/YY"
        inputMode="numeric"
        autoComplete="cc-exp"
        value={expiry}
        error={errors.expiry}
        onChange={(e) => setExpiry(e.target.value)}
      />
      <Select
        label="Billing address"
        value={billing}
        options={billingOptions(addresses)}
        onChange={(e) => setBilling(e.target.value)}
      />
      <div className={formStyles.actions}>
        <Button type="submit" variant="primary" loading={saving} loadingLabel="Saving…">
          Save card
        </Button>
        <Button variant="tertiary" onClick={() => onDone('')}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** `/account/payment-methods`: saved card metadata (FR-ACC-4, DESIGN.md §12). */
export function PaymentMethodsPage() {
  usePageTitle('Payment methods');
  const cards = usePaymentMethods();
  const addresses = useAddresses();
  const update = useUpdatePaymentMethod();
  const remove = useDeletePaymentMethod();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<PaymentMethodDto | null>(null);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState<ApiError | null>(null);

  const finish = (msg: string) => {
    setAdding(false);
    setEditingId(null);
    setMessage(msg);
  };

  const header = (
    <div className={styles.header}>
      <h1 className={styles.title}>Payment methods</h1>
      {!adding && (
        <Button
          onClick={() => {
            setMessage('');
            setAdding(true);
          }}
        >
          Add card
        </Button>
      )}
    </div>
  );

  if (cards.isPending || addresses.isPending) {
    return (
      <>
        {header}
        <Skeleton shape="block" count={2} />
      </>
    );
  }
  if (cards.isError || addresses.isError) {
    const error = cards.error ?? addresses.error;
    return (
      <>
        {header}
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load your saved cards."
          requestId={error instanceof ApiError ? error.requestId : null}
          actions={
            <Button
              size="sm"
              onClick={() => {
                void cards.refetch();
                void addresses.refetch();
              }}
            >
              Retry
            </Button>
          }
        />
      </>
    );
  }

  const run = async (action: () => Promise<unknown>, success: string) => {
    setActionError(null);
    try {
      await action();
      setMessage(success);
    } catch (error) {
      setActionError(error instanceof ApiError ? error : null);
    }
  };

  return (
    <>
      {header}
      <p className={styles.success} role="status">
        {message}
      </p>
      {actionError && (
        <Banner
          tone="danger"
          role="alert"
          title={actionError.message}
          requestId={actionError.requestId}
        />
      )}
      {adding && (
        <section className={styles.panel} aria-labelledby="new-card-heading">
          <h2 id="new-card-heading" className={styles.panelTitle}>
            Add card
          </h2>
          <AddCard addresses={addresses.data} onDone={finish} />
        </section>
      )}
      {cards.data.length === 0 && !adding ? (
        <EmptyState
          title="No saved cards"
          actions={<Button onClick={() => setAdding(true)}>Add card</Button>}
        >
          A saved card is selected for you at checkout. Only its brand, last 4 digits and expiry are
          stored.
        </EmptyState>
      ) : (
        cards.data.length > 0 && (
          <section className={styles.panel} aria-labelledby="cards-heading">
            <h2 id="cards-heading" className={styles.panelTitle}>
              Saved cards
            </h2>
            <ul className={styles.list} role="list">
              {cards.data.map((card) => {
                const billing = addresses.data.find((a) => a.id === card.billingAddressId);
                return (
                  <li key={card.id} className={styles.item}>
                    <div className={styles.itemMain}>
                      <span className={styles.itemTitle}>
                        {describeCard(card)}
                        {card.isDefault && <span className={styles.tag}>Default</span>}
                      </span>
                      <span>{card.holderName}</span>
                      <span className={styles.muted}>
                        {billing ? `Billing: ${formatAddress(billing)}` : 'No billing address'}
                      </span>
                    </div>
                    <div className={styles.itemActions}>
                      <Button
                        variant="tertiary"
                        aria-label={`Edit card ending ${card.last4}`}
                        onClick={() => {
                          setMessage('');
                          setEditingId(card.id);
                        }}
                      >
                        Edit
                      </Button>
                      {!card.isDefault && (
                        <Button
                          variant="tertiary"
                          aria-label={`Set card ending ${card.last4} as default`}
                          onClick={() =>
                            void run(
                              () => update.mutateAsync({ id: card.id, body: { isDefault: true } }),
                              'Default card updated',
                            )
                          }
                        >
                          Set as default
                        </Button>
                      )}
                      <Button
                        variant="tertiary"
                        aria-label={`Delete card ending ${card.last4}`}
                        onClick={() => setDeleting(card)}
                      >
                        Delete
                      </Button>
                    </div>
                    {editingId === card.id && (
                      <div className={styles.editor}>
                        <EditCard
                          card={card}
                          addresses={addresses.data}
                          onDone={finish}
                          onSave={(id, body) => update.mutateAsync({ id, body })}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )
      )}
      <Dialog
        open={deleting !== null}
        title="Delete this card?"
        onClose={() => setDeleting(null)}
        actions={
          <>
            <Button onClick={() => setDeleting(null)}>Keep card</Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() => {
                const target = deleting;
                if (!target) return;
                void run(() => remove.mutateAsync(target.id), 'Card deleted').then(() =>
                  setDeleting(null),
                );
              }}
            >
              Delete card
            </Button>
          </>
        }
      >
        {deleting && (
          <p>
            {describeCard(deleting)}, {deleting.holderName}.
          </p>
        )}
      </Dialog>
    </>
  );
}
