import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import {
  adminUpdateCustomerSchema,
  describeCard,
  formatMoney,
  type AddressKind,
  type AdminCustomerDetail,
  type AdminUpdateCustomerRequest,
} from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import {
  useAdminCreateAddress,
  useAdminCustomer,
  useAdminDeleteAddress,
  useAdminDeleteCard,
  useAdminUpdateAddress,
  useAdminUpdateCard,
  useUpdateCustomer,
} from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Cell, DataTable, Row } from '../../components/DataTable';
import { Dialog } from '../../components/Dialog';
import { Skeleton } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { EMPTY_ADDRESS } from '../../features/account/AddressFields';
import { formatAdminDate } from '../../features/admin/admin-utils';
import { applyServerErrors, zodResolver } from '../../lib/form';
import { usePageTitle } from '../../lib/use-page-title';
import { AddressForm, formatAddress, toFormValues } from '../account/AddressesPage';
import { STATUS_LABELS } from '../account/OrdersPage';
import { EditCard } from '../account/PaymentMethodsPage';
import formStyles from '../../features/account/AccountForms.module.css';
import styles from './Admin.module.css';

function ProfileForm({
  detail,
  onDone,
}: {
  detail: AdminCustomerDetail;
  onDone: (m: string) => void;
}) {
  const update = useUpdateCustomer(detail.user.id);
  const { register, handleSubmit, setError, formState } = useForm<
    { firstName: string; lastName: string; phone: string; email: string },
    unknown,
    AdminUpdateCustomerRequest
  >({
    resolver: zodResolver(adminUpdateCustomerSchema),
    defaultValues: {
      firstName: detail.user.firstName,
      lastName: detail.user.lastName,
      phone: detail.user.phone ?? '',
      email: detail.user.email,
    },
  });
  const { errors, isSubmitting } = formState;
  return (
    <form
      className={formStyles.form}
      noValidate
      onSubmit={handleSubmit(async (values) => {
        try {
          await update.mutateAsync(values);
          onDone('Profile updated');
        } catch (error) {
          applyServerErrors(error, setError, ['firstName', 'lastName', 'phone', 'email']);
        }
      })}
    >
      {errors.root && <Banner tone="danger" role="alert" title={errors.root.message} />}
      <div className={formStyles.pair}>
        <TextField
          label="First name"
          error={errors.firstName?.message}
          {...register('firstName')}
        />
        <TextField label="Last name" error={errors.lastName?.message} {...register('lastName')} />
      </div>
      <TextField label="Email" type="email" error={errors.email?.message} {...register('email')} />
      <TextField
        label="Phone"
        labelNote="(optional)"
        type="tel"
        error={errors.phone?.message}
        {...register('phone')}
      />
      <div className={formStyles.actions}>
        <Button type="submit" variant="primary" loading={isSubmitting} loadingLabel="Saving…">
          Save profile
        </Button>
        <Button variant="tertiary" onClick={() => onDone('')}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** `/admin/customers/:userId`: profile, addresses, card metadata and orders (R-42, DESIGN.md §13). */
export function CustomerDetailPage() {
  const { userId: raw = '' } = useParams();
  const userId = Number(raw);
  const customer = useAdminCustomer(userId);
  const updateCustomer = useUpdateCustomer(userId);
  const createAddress = useAdminCreateAddress(userId);
  const updateAddress = useAdminUpdateAddress(userId);
  const deleteAddress = useAdminDeleteAddress(userId);
  const updateCard = useAdminUpdateCard(userId);
  const deleteCard = useAdminDeleteCard(userId);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingAddress, setEditingAddress] = useState<number | 'new' | null>(null);
  const [newKind, setNewKind] = useState<AddressKind>('shipping');
  const [editingCard, setEditingCard] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<null | {
    title: string;
    body: string;
    action: string;
    success: string;
    run: () => Promise<unknown>;
  }>(null);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState<ApiError | null>(null);
  usePageTitle(
    customer.data ? `${customer.data.user.firstName} ${customer.data.user.lastName}` : 'Customer',
  );

  if (customer.isPending) return <Skeleton shape="block" count={5} />;
  if (customer.isError) {
    return (
      <Banner
        tone="danger"
        role="alert"
        title={
          customer.error instanceof ApiError
            ? customer.error.message
            : "We couldn't load this customer."
        }
        requestId={customer.error instanceof ApiError ? customer.error.requestId : null}
        actions={<Link to="/admin/customers">All customers</Link>}
      />
    );
  }
  const d = customer.data;
  const done = (m: string) => {
    setMessage(m);
    setEditingProfile(false);
    setEditingAddress(null);
    setEditingCard(null);
  };
  const runConfirmed = async () => {
    if (!confirm) return;
    setActionError(null);
    try {
      await confirm.run();
      setMessage(confirm.success);
    } catch (error) {
      setActionError(error instanceof ApiError ? error : null);
    }
    setConfirm(null);
  };
  const disabled = d.user.status === 'disabled';

  return (
    <>
      <Link to="/admin/customers">Customers</Link>
      <div className={styles.header}>
        <h1 className={styles.title}>
          {d.user.firstName} {d.user.lastName}
        </h1>
        <Button
          variant={disabled ? 'secondary' : 'danger'}
          onClick={() =>
            setConfirm({
              title: disabled ? 'Enable this account?' : 'Disable this account?',
              body: disabled
                ? `${d.user.username} will be able to sign in again.`
                : `${d.user.username} will be signed out everywhere and cannot sign in until the account is enabled.`,
              action: disabled ? 'Enable account' : 'Disable account',
              success: disabled ? 'Account enabled' : 'Account disabled',
              run: () => updateCustomer.mutateAsync({ status: disabled ? 'active' : 'disabled' }),
            })
          }
        >
          {disabled ? 'Enable account' : 'Disable account'}
        </Button>
      </div>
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

      <section className={styles.panel} aria-labelledby="profile">
        <div className={styles.panelHeader}>
          <h2 id="profile" className={styles.panelTitle}>
            Profile
          </h2>
          {!editingProfile && (
            <Button
              variant="tertiary"
              onClick={() => setEditingProfile(true)}
              aria-label="Edit profile"
            >
              Edit
            </Button>
          )}
        </div>
        {editingProfile ? (
          <ProfileForm detail={d} onDone={done} />
        ) : (
          <dl className={styles.definitions}>
            <dt className={styles.term}>Username</dt>
            <dd>{d.user.username}</dd>
            <dt className={styles.term}>Email</dt>
            <dd>{d.user.email}</dd>
            <dt className={styles.term}>Phone</dt>
            <dd>{d.user.phone ?? 'None'}</dd>
            <dt className={styles.term}>Status</dt>
            <dd>{disabled ? 'Disabled' : 'Active'}</dd>
            <dt className={styles.term}>Joined</dt>
            <dd>{formatAdminDate(d.user.createdAt)}</dd>
            <dt className={styles.term}>Last sign-in</dt>
            <dd>{d.user.lastLoginAt ? formatAdminDate(d.user.lastLoginAt) : 'Never'}</dd>
          </dl>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="addresses">
        <div className={styles.panelHeader}>
          <h2 id="addresses" className={styles.panelTitle}>
            Addresses
          </h2>
          {editingAddress !== 'new' && (
            <Button variant="tertiary" onClick={() => setEditingAddress('new')}>
              Add address
            </Button>
          )}
        </div>
        {editingAddress === 'new' && (
          <AddressForm
            initial={EMPTY_ADDRESS}
            kind={newKind}
            onKindChange={setNewKind}
            submitLabel="Save address"
            idPrefix="admin-new-address"
            onCancel={() => setEditingAddress(null)}
            onSubmit={async (values) => {
              await createAddress.mutateAsync({ ...values, kind: newKind });
              done('Address added');
            }}
          />
        )}
        {d.addresses.length === 0 && <p className={styles.muted}>No saved addresses.</p>}
        {d.addresses.map((a) => (
          <div key={a.id} className={styles.panel}>
            <div className={styles.panelHeader}>
              <span>
                <strong>{a.kind === 'shipping' ? 'Shipping' : 'Billing'}</strong>
                {a.isDefault && ' (default)'}: {a.fullName}, {formatAddress(a)}
              </span>
              <span className={styles.actions}>
                <Button
                  variant="tertiary"
                  onClick={() => setEditingAddress(a.id)}
                  aria-label={`Edit address ${a.line1}`}
                >
                  Edit
                </Button>
                <Button
                  variant="tertiary"
                  aria-label={`Delete address ${a.line1}`}
                  onClick={() =>
                    setConfirm({
                      title: 'Delete this address?',
                      body: `${a.fullName}, ${formatAddress(a)}. Past orders keep their own copy.`,
                      action: 'Delete address',
                      success: 'Address deleted',
                      run: () => deleteAddress.mutateAsync(a.id),
                    })
                  }
                >
                  Delete
                </Button>
              </span>
            </div>
            {editingAddress === a.id && (
              <AddressForm
                initial={toFormValues(a)}
                kind={a.kind}
                submitLabel="Save address"
                idPrefix={`admin-address-${a.id}`}
                onCancel={() => setEditingAddress(null)}
                onSubmit={async (values) => {
                  await updateAddress.mutateAsync({ id: a.id, body: values });
                  done(`${a.kind === 'shipping' ? 'Shipping' : 'Billing'} address updated`);
                }}
              />
            )}
          </div>
        ))}
      </section>

      <section className={styles.panel} aria-labelledby="cards">
        <h2 id="cards" className={styles.panelTitle}>
          Saved cards
        </h2>
        <p className={styles.small}>
          Only the brand, last 4 digits, expiry and holder name exist. No card numbers are stored,
          so a new card has to be added by the customer.
        </p>
        {d.paymentMethods.length === 0 && <p className={styles.muted}>No saved cards.</p>}
        {d.paymentMethods.map((card) => (
          <div key={card.id} className={styles.panel}>
            <div className={styles.panelHeader}>
              <span>
                {describeCard(card)}, {card.holderName}
                {card.isDefault && ' (default)'}
              </span>
              <span className={styles.actions}>
                <Button
                  variant="tertiary"
                  onClick={() => setEditingCard(card.id)}
                  aria-label={`Edit card ending ${card.last4}`}
                >
                  Edit
                </Button>
                <Button
                  variant="tertiary"
                  aria-label={`Remove card ending ${card.last4}`}
                  onClick={() =>
                    setConfirm({
                      title: 'Remove this card?',
                      body: `${describeCard(card)}, ${card.holderName}.`,
                      action: 'Remove card',
                      success: 'Card removed',
                      run: () => deleteCard.mutateAsync(card.id),
                    })
                  }
                >
                  Remove
                </Button>
              </span>
            </div>
            {editingCard === card.id && (
              <EditCard
                card={card}
                addresses={d.addresses}
                onDone={(m) => done(m)}
                onSave={(id, body) => updateCard.mutateAsync({ id, body })}
              />
            )}
          </div>
        ))}
      </section>

      <section className={styles.panel} aria-labelledby="orders">
        <h2 id="orders" className={styles.panelTitle}>
          Orders
        </h2>
        {d.orders.length === 0 ? (
          <p className={styles.muted}>No orders yet.</p>
        ) : (
          <DataTable
            caption="Customer orders"
            dense
            columns={[
              { label: 'Order' },
              { label: 'Date' },
              { label: 'Items', numeric: true },
              { label: 'Total', numeric: true },
              { label: 'Status' },
            ]}
          >
            {d.orders.map((o) => (
              <Row key={o.orderNumber}>
                <Cell>
                  <Link to={`/admin/orders/${o.orderNumber}`}>{o.orderNumber}</Link>
                </Cell>
                <Cell>{formatAdminDate(o.placedAt)}</Cell>
                <Cell numeric>{o.itemCount}</Cell>
                <Cell numeric>{formatMoney(o.total)}</Cell>
                <Cell>{STATUS_LABELS[o.status]}</Cell>
              </Row>
            ))}
          </DataTable>
        )}
      </section>

      <Dialog
        open={confirm !== null}
        title={confirm?.title ?? ''}
        onClose={() => setConfirm(null)}
        actions={
          <>
            <Button onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => void runConfirmed()}>
              {confirm?.action ?? 'Confirm'}
            </Button>
          </>
        }
      >
        <p>{confirm?.body}</p>
      </Dialog>
    </>
  );
}
