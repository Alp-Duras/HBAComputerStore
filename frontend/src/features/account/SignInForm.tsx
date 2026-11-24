import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { loginSchema, type LoginRequest, type UserDto } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useLogin } from '../../api/session';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { ErrorSummary } from '../../components/ErrorSummary';
import { TextField } from '../../components/TextField';
import { summaryItems, zodResolver } from '../../lib/form';
import styles from './AccountForms.module.css';

export interface SignInFormProps {
  onSignedIn: (user: UserDto) => void;
  idPrefix?: string;
}

/** One "Username or email" field and a password (DESIGN.md §12, ADR-029). */
export function SignInForm({ onSignedIn, idPrefix = 'signin' }: SignInFormProps) {
  const login = useLogin();
  const summaryRef = useRef<HTMLDivElement>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest, unknown, LoginRequest>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const onSubmit = handleSubmit(
    async (values) => {
      try {
        onSignedIn(await login.mutateAsync(values));
      } catch (error) {
        const message =
          error instanceof ApiError &&
          (error.code === 'INVALID_CREDENTIALS' ||
            error.code === 'ACCOUNT_DISABLED' ||
            error.code === 'RATE_LIMITED')
            ? error.message
            : 'We could not sign you in. Check your connection and try again.';
        setError('root', { type: 'server', message });
        window.requestAnimationFrame(() => summaryRef.current?.focus());
      }
    },
    () => window.requestAnimationFrame(() => summaryRef.current?.focus()),
  );

  const items = summaryItems(errors, (path) => `${idPrefix}-${path}`);
  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {errors.root ? (
        <Banner ref={summaryRef} tone="danger" role="alert" title={errors.root.message} />
      ) : (
        <ErrorSummary ref={summaryRef} items={items} />
      )}
      <TextField
        id={`${idPrefix}-identifier`}
        label="Username or email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.identifier?.message}
        {...register('identifier')}
      />
      <TextField
        id={`${idPrefix}-password`}
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Button
        type="submit"
        variant="primary"
        size="lg"
        loading={isSubmitting}
        loadingLabel="Signing in…"
      >
        Sign in
      </Button>
    </form>
  );
}
