import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  addressInputSchema,
  PROVINCE_NAMES,
  type AddressDto,
  type AddressInputParsed,
  type AddressKind,
} from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import {
  useAddresses,
  useCreateAddress,
  useDeleteAddress,
  useUpdateAddress,
} from '../../api/account';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { EmptyState } from '../../components/EmptyState';
import { Select } from '../../components/Select';
import { Skeleton } from '../../components/Skeleton';
import { AddressFields, EMPTY_ADDRESS } from '../../features/account/AddressFields';
import { applyServerErrors, zodResolver } from '../../lib/form';
import { usePageTitle } from '../../lib/use-page-title';
import formStyles from '../../features/account/AccountForms.module.css';
import styles from './AccountPage.module.css';

type AddressFormValues = typeof EMPTY_ADDRESS;

export function formatAddress(
  a: Pick<AddressDto, 'line1' | 'line2' | 'city' | 'province' | 'postalCode'>,
): string {
  return [a.line1, a.line2, `${a.city}, ${PROVINCE_NAMES[a.province]} ${a.postalCode}`]
    .filter(Boolean)
    .join(', ');
}

export function toFormValues(a: AddressDto): AddressFormValues {
  return {
    fullName: a.fullName,
    line1: a.line1,
    line2: a.line2 ?? '',
    city: a.city,
    province: a.province,
    postalCode: a.postalCode,
    phone: a.phone ?? '',
  };
}

const FIELDS = ['fullName', 'line1', 'line2', 'city', 'province', 'postalCode', 'phone'];

/** Add or edit one address. */
export function AddressForm({
  initial,
  kind,
  onKindChange,
  submitLabel,
  idPrefix,
  onSubmit,
  onCancel,
}: {
  initial: AddressFormValues;
  kind?: AddressKind;
  onKindChange?: (kind: AddressKind) => void;
  submitLabel: string;
  idPrefix: string;
  onSubmit: (values: AddressInputParsed) => Promise<void>;
  onCancel: () => void;
}) {
  const { register, handleSubmit, setError, formState } = useForm<
    AddressFormValues,
    unknown,
    AddressInputParsed
  >({
    resolver: zodResolver(addressInputSchema),
    defaultValues: initial,
  });
  const { errors, isSubmitting } = formState;
  return (
    <form
      className={formStyles.form}
      noValidate
      onSubmit={handleSubmit(async (values) => {
        try {
          await onSubmit(values);
        } catch (error) {
          applyServerErrors(error, setError, FIELDS);
        }
      })}
    >
      {errors.root && <Banner tone="danger" role="alert" title={errors.root.message} />}
      {onKindChange && (
        <Select
          label="Address type"
          value={kind}
          options={[
            { value: 'shipping', label: 'Shipping' },
            { value: 'billing', label: 'Billing' },
          ]}
          onChange={(e) => onKindChange(e.target.value as AddressKind)}
        />
      )}
      <AddressFields<AddressFormValues>
        register={register}
        errors={errors}
        prefix=""
        section={kind ?? 'shipping'}
        idPrefix={idPrefix}
      />
      <div className={formStyles.actions}>
        <Button type="submit" variant="primary" loading={isSubmitting} loadingLabel="Saving…">
          {submitLabel}
        </Button>
        <Button variant="tertiary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** `/account/addresses`: address book with one default per kind (FR-ACC-3, DESIGN.md §12). */
export function AddressesPage() {
  usePageTitle('Addresses');
  const addresses = useAddresses();
  const create = useCreateAddress();
  const update = useUpdateAddress();
  const remove = useDeleteAddress();
  const [adding, setAdding] = useState(false);
  const [newKind, setNewKind] = useState<AddressKind>('shipping');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<AddressDto | null>(null);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState<ApiError | null>(null);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setActionError(null);
    try {
      await action();
      setMessage(success);
    } catch (error) {
      setActionError(error instanceof ApiError ? error : null);
    }
  };

  const header = (
    <div className={styles.header}>
      <h1 className={styles.title}>Addresses</h1>
      {!adding && (
        <Button
          onClick={() => {
            setMessage('');
            setAdding(true);
          }}
        >
          Add address
        </Button>
      )}
    </div>
  );

  if (addresses.isPending) {
    return (
      <>
        {header}
        <Skeleton shape="block" count={3} />
      </>
    );
  }
  if (addresses.isError) {
    return (
      <>
        {header}
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load your addresses."
          requestId={addresses.error instanceof ApiError ? addresses.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void addresses.refetch()}>
              Retry
            </Button>
          }
        />
      </>
    );
  }

  const groups: { kind: AddressKind; title: string }[] = [
    { kind: 'shipping', title: 'Shipping addresses' },
    { kind: 'billing', title: 'Billing addresses' },
  ];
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
        <section className={styles.panel} aria-labelledby="new-address">
          <h2 id="new-address" className={styles.panelTitle}>
            New address
          </h2>
          <AddressForm
            initial={EMPTY_ADDRESS}
            kind={newKind}
            onKindChange={setNewKind}
            submitLabel="Save address"
            idPrefix="new-address"
            onCancel={() => setAdding(false)}
            onSubmit={async (values) => {
              await create.mutateAsync({ ...values, kind: newKind });
              setAdding(false);
              setMessage('Address saved');
            }}
          />
        </section>
      )}
      {addresses.data.length === 0 && !adding ? (
        <EmptyState
          title="No saved addresses"
          actions={<Button onClick={() => setAdding(true)}>Add address</Button>}
        >
          Saved addresses are filled in for you at checkout.
        </EmptyState>
      ) : (
        groups.map((group) => {
          const list = addresses.data.filter((a) => a.kind === group.kind);
          if (list.length === 0) return null;
          return (
            <section
              key={group.kind}
              className={styles.panel}
              aria-labelledby={`group-${group.kind}`}
            >
              <h2 id={`group-${group.kind}`} className={styles.panelTitle}>
                {group.title}
              </h2>
              <ul className={styles.list} role="list">
                {list.map((a) => (
                  <li key={a.id} className={styles.item}>
                    <div className={styles.itemMain}>
                      <span className={styles.itemTitle}>
                        {a.fullName}
                        {a.isDefault && <span className={styles.tag}>Default</span>}
                      </span>
                      <span>{formatAddress(a)}</span>
                      {a.phone && <span className={styles.muted}>{a.phone}</span>}
                    </div>
                    <div className={styles.itemActions}>
                      <Button
                        variant="tertiary"
                        aria-label={`Edit address ${a.line1}`}
                        onClick={() => {
                          setMessage('');
                          setEditingId(a.id);
                        }}
                      >
                        Edit
                      </Button>
                      {!a.isDefault && (
                        <Button
                          variant="tertiary"
                          aria-label={`Set ${a.line1} as default ${a.kind} address`}
                          onClick={() =>
                            void run(
                              () => update.mutateAsync({ id: a.id, body: { isDefault: true } }),
                              'Default address updated',
                            )
                          }
                        >
                          Set as default
                        </Button>
                      )}
                      <Button
                        variant="tertiary"
                        aria-label={`Delete address ${a.line1}`}
                        onClick={() => setDeleting(a)}
                      >
                        Delete
                      </Button>
                    </div>
                    {editingId === a.id && (
                      <div className={styles.editor}>
                        <AddressForm
                          initial={toFormValues(a)}
                          kind={a.kind}
                          submitLabel="Save address"
                          idPrefix={`address-${a.id}`}
                          onCancel={() => setEditingId(null)}
                          onSubmit={async (values) => {
                            await update.mutateAsync({ id: a.id, body: values });
                            setEditingId(null);
                            setMessage('Address saved');
                          }}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
      <Dialog
        open={deleting !== null}
        title="Delete this address?"
        onClose={() => setDeleting(null)}
        actions={
          <>
            <Button onClick={() => setDeleting(null)}>Keep address</Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() => {
                const target = deleting;
                if (!target) return;
                void run(() => remove.mutateAsync(target.id), 'Address deleted').then(() =>
                  setDeleting(null),
                );
              }}
            >
              Delete address
            </Button>
          </>
        }
      >
        {deleting && (
          <p>
            {deleting.fullName}, {formatAddress(deleting)}. Past orders keep their own copy of the
            address.
          </p>
        )}
      </Dialog>
    </>
  );
}
