import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  changeEmailSchema,
  changePasswordSchema,
  updateProfileSchema,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
  type UpdateProfileRequest,
  type UserDto,
} from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useAccount, useChangeEmail, useChangePassword, useUpdateProfile } from '../../api/account';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Skeleton } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { applyServerErrors, zodResolver } from '../../lib/form';
import { usePageTitle } from '../../lib/use-page-title';
import formStyles from '../../features/account/AccountForms.module.css';
import styles from './AccountPage.module.css';

type Editing = 'name' | 'email' | 'password' | null;

function NameForm({ user, onDone }: { user: UserDto; onDone: (msg: string) => void }) {
  const update = useUpdateProfile();
  const { register, handleSubmit, setError, formState } = useForm<
    { firstName: string; lastName: string; phone: string },
    unknown,
    UpdateProfileRequest
  >({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: { firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? '' },
  });
  const { errors, isSubmitting } = formState;
  return (
    <form
      className={formStyles.form}
      noValidate
      onSubmit={handleSubmit(async (values) => {
        try {
          await update.mutateAsync(values);
          onDone('Name and phone saved');
        } catch (error) {
          applyServerErrors(error, setError, ['firstName', 'lastName', 'phone']);
        }
      })}
    >
      {errors.root && <Banner tone="danger" role="alert" title={errors.root.message} />}
      <div className={formStyles.pair}>
        <TextField
          label="First name"
          autoComplete="given-name"
          error={errors.firstName?.message}
          {...register('firstName')}
        />
        <TextField
          label="Last name"
          autoComplete="family-name"
          error={errors.lastName?.message}
          {...register('lastName')}
        />
      </div>
      <TextField
        label="Phone"
        labelNote="(optional)"
        type="tel"
        autoComplete="tel"
        error={errors.phone?.message}
        {...register('phone')}
      />
      <FormActions
        submitting={isSubmitting}
        label="Save name and phone"
        onCancel={() => onDone('')}
      />
    </form>
  );
}

function EmailForm({ user, onDone }: { user: UserDto; onDone: (msg: string) => void }) {
  const change = useChangeEmail();
  const { register, handleSubmit, setError, formState } = useForm<
    ChangeEmailRequest,
    unknown,
    ChangeEmailRequest
  >({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: { email: user.email, currentPassword: '' },
  });
  const { errors, isSubmitting } = formState;
  return (
    <form
      className={formStyles.form}
      noValidate
      onSubmit={handleSubmit(async (values) => {
        try {
          await change.mutateAsync(values);
          onDone('Email saved');
        } catch (error) {
          applyServerErrors(error, setError, ['email', 'currentPassword']);
        }
      })}
    >
      {errors.root && <Banner tone="danger" role="alert" title={errors.root.message} />}
      <TextField
        label="New email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register('currentPassword')}
      />
      <FormActions submitting={isSubmitting} label="Save email" onCancel={() => onDone('')} />
    </form>
  );
}

function PasswordForm({ onDone }: { onDone: (msg: string) => void }) {
  const change = useChangePassword();
  const { register, handleSubmit, setError, formState } = useForm<
    ChangePasswordRequest,
    unknown,
    ChangePasswordRequest
  >({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const { errors, isSubmitting } = formState;
  return (
    <form
      className={formStyles.form}
      noValidate
      onSubmit={handleSubmit(async (values) => {
        try {
          await change.mutateAsync(values);
          onDone('Password changed. Other devices were signed out.');
        } catch (error) {
          applyServerErrors(error, setError, ['currentPassword', 'newPassword']);
        }
      })}
    >
      {errors.root && <Banner tone="danger" role="alert" title={errors.root.message} />}
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register('currentPassword')}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        helper="At least 12 characters."
        error={errors.newPassword?.message}
        {...register('newPassword')}
      />
      <FormActions submitting={isSubmitting} label="Change password" onCancel={() => onDone('')} />
    </form>
  );
}

function FormActions({
  submitting,
  label,
  onCancel,
}: {
  submitting: boolean;
  label: string;
  onCancel: () => void;
}) {
  return (
    <div className={formStyles.actions}>
      <Button type="submit" variant="primary" loading={submitting} loadingLabel="Saving…">
        {label}
      </Button>
      <Button variant="tertiary" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

/** `/account`: profile with an Edit action per group (DESIGN.md §12, FR-ACC-2). */
export function ProfilePage() {
  usePageTitle('Your account');
  const account = useAccount();
  const [editing, setEditing] = useState<Editing>(null);
  const [saved, setSaved] = useState('');

  const done = (message: string) => {
    setEditing(null);
    setSaved(message);
  };

  if (account.isPending) {
    return (
      <>
        <h1 className={styles.title}>Your account</h1>
        <Skeleton shape="block" count={4} />
      </>
    );
  }
  if (account.isError) {
    return (
      <>
        <h1 className={styles.title}>Your account</h1>
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load your account."
          requestId={account.error instanceof ApiError ? account.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void account.refetch()}>
              Retry
            </Button>
          }
        />
      </>
    );
  }

  const { user, defaultShippingAddress, defaultPaymentMethod } = account.data;
  const edit = (group: Editing) => () => {
    setSaved('');
    setEditing(group);
  };
  return (
    <>
      <h1 className={styles.title}>Your account</h1>
      <p className={styles.success} role="status">
        {saved}
      </p>
      <section className={styles.panel} aria-labelledby="profile-heading">
        <h2 id="profile-heading" className={styles.panelTitle}>
          Profile
        </h2>
        <dl className={styles.definitions}>
          <div className={styles.definition}>
            <dt className={styles.term}>Username</dt>
            <dd className={styles.value}>
              {user.username} <span className={styles.muted}>(can't be changed)</span>
            </dd>
          </div>
          <div className={styles.definition}>
            <dt className={styles.term}>Name and phone</dt>
            <dd className={styles.value}>
              {user.firstName} {user.lastName}
              <br />
              <span className={styles.muted}>{user.phone ?? 'No phone number'}</span>
            </dd>
            {editing !== 'name' && (
              <Button variant="tertiary" onClick={edit('name')} aria-label="Edit name and phone">
                Edit
              </Button>
            )}
            {editing === 'name' && (
              <div className={styles.editor}>
                <NameForm user={user} onDone={done} />
              </div>
            )}
          </div>
          <div className={styles.definition}>
            <dt className={styles.term}>Email</dt>
            <dd className={styles.value}>{user.email}</dd>
            {editing !== 'email' && (
              <Button variant="tertiary" onClick={edit('email')} aria-label="Edit email">
                Edit
              </Button>
            )}
            {editing === 'email' && (
              <div className={styles.editor}>
                <EmailForm user={user} onDone={done} />
              </div>
            )}
          </div>
          <div className={styles.definition}>
            <dt className={styles.term}>Password</dt>
            <dd className={styles.value}>••••••••••••</dd>
            {editing !== 'password' && (
              <Button variant="tertiary" onClick={edit('password')} aria-label="Change password">
                Change
              </Button>
            )}
            {editing === 'password' && (
              <div className={styles.editor}>
                <PasswordForm onDone={done} />
              </div>
            )}
          </div>
          <div className={styles.definition}>
            <dt className={styles.term}>Default shipping</dt>
            <dd className={styles.value}>
              {defaultShippingAddress
                ? `${defaultShippingAddress.fullName}, ${defaultShippingAddress.line1}, ${defaultShippingAddress.city} ${defaultShippingAddress.province} ${defaultShippingAddress.postalCode}`
                : 'None saved'}
            </dd>
          </div>
          <div className={styles.definition}>
            <dt className={styles.term}>Default card</dt>
            <dd className={styles.value}>
              {defaultPaymentMethod
                ? `${defaultPaymentMethod.holderName}, ending ${defaultPaymentMethod.last4}`
                : 'None saved'}
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
}
