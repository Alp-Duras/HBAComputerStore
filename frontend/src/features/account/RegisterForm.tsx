import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import {
  addressInputSchema,
  passwordMatchesIdentity,
  registerSchema,
  type RegisterRequest,
  type UserDto,
} from '@bha/shared';
import { useRegister } from '../../api/session';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { ErrorSummary } from '../../components/ErrorSummary';
import { TextField } from '../../components/TextField';
import {
  applyServerErrors,
  issuesResolver,
  parseInto,
  summaryItems,
  type FormIssue,
} from '../../lib/form';
import { CardForm, type CardFormHandle } from '../checkout/CardForm';
import { AddressFields, EMPTY_ADDRESS, fieldId } from './AddressFields';
import styles from './AccountForms.module.css';

interface AddressValues {
  fullName: string;
  line1: string;
  line2: string;
  city: string;
  province: string;
  postalCode: string;
  phone: string;
}

export interface RegisterFormValues {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  addAddress: boolean;
  shippingAddress: AddressValues;
  billingSameAsShipping: boolean;
  billingAddress: AddressValues;
  addCard: boolean;
}

const shape = registerSchema.shape;
const SERVER_FIELDS = [
  'username',
  'email',
  'firstName',
  'lastName',
  'password',
  'shippingAddress',
  'billingAddress',
];

export interface RegisterFormProps {
  onRegistered: (user: UserDto) => void;
  /** Checkout registration requires the shipping address (R-30); the plain page makes it optional. */
  requireAddress?: boolean;
  /** Offer the optional saved card (plain register page only). */
  allowCard?: boolean;
  idPrefix?: string;
}

/**
 * Registration with username and email (R-10, R-30, R-75). Client rules are the shared server
 * schemas. An optional card is validated in the browser and sent as metadata only (ADR-028).
 */
export function RegisterForm({
  onRegistered,
  requireAddress = false,
  allowCard = false,
  idPrefix = 'register',
}: RegisterFormProps) {
  const registerUser = useRegister();
  const summaryRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<CardFormHandle>(null);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues, unknown, RegisterRequest>({
    resolver: issuesResolver((v: RegisterFormValues, issues: FormIssue[]) => {
      const out: Partial<RegisterRequest> = {
        username: parseInto(shape.username, v.username, issues, ['username']),
        email: parseInto(shape.email, v.email, issues, ['email']),
        firstName: parseInto(shape.firstName, v.firstName, issues, ['firstName']),
        lastName: parseInto(shape.lastName, v.lastName, issues, ['lastName']),
        password: parseInto(shape.password, v.password, issues, ['password']),
      };
      if (v.password && passwordMatchesIdentity(v.password, v)) {
        issues.push({
          path: ['password'],
          message: 'The password must not be your username or email.',
        });
      }
      if (requireAddress || v.addAddress) {
        out.shippingAddress =
          parseInto(addressInputSchema, v.shippingAddress, issues, ['shippingAddress']) ?? null;
        out.billingSameAsShipping = v.billingSameAsShipping;
        if (!v.billingSameAsShipping) {
          out.billingAddress =
            parseInto(addressInputSchema, v.billingAddress, issues, ['billingAddress']) ?? null;
        }
      }
      return out as RegisterRequest;
    }),
    defaultValues: {
      username: '',
      email: '',
      firstName: '',
      lastName: '',
      password: '',
      addAddress: requireAddress,
      shippingAddress: EMPTY_ADDRESS,
      billingSameAsShipping: true,
      billingAddress: EMPTY_ADDRESS,
      addCard: false,
    },
    mode: 'onTouched',
  });

  const showAddress = requireAddress || watch('addAddress');
  const sameBilling = watch('billingSameAsShipping');
  const addCard = allowCard && watch('addCard');

  const focusSummary = () => window.requestAnimationFrame(() => summaryRef.current?.focus());

  const onSubmit = handleSubmit(async (values) => {
    let body: RegisterRequest = values;
    if (addCard) {
      const card = cardRef.current?.collect();
      if (!card) return; // the card form shows its own errors and focuses the field
      body = { ...values, card };
    }
    try {
      onRegistered(await registerUser.mutateAsync(body));
    } catch (error) {
      applyServerErrors(error, setError, SERVER_FIELDS);
      focusSummary();
    }
  }, focusSummary);

  const items = summaryItems(errors, (path) => `${idPrefix}-${fieldId(path)}`);
  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {errors.root ? (
        <Banner ref={summaryRef} tone="danger" role="alert" title={errors.root.message} />
      ) : (
        <ErrorSummary ref={summaryRef} items={items} />
      )}
      <TextField
        id={`${idPrefix}-username`}
        label="Username"
        helper="3–30 characters: letters, numbers, dots, dashes or underscores"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.username?.message}
        {...register('username')}
      />
      <TextField
        id={`${idPrefix}-email`}
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <div className={styles.pair}>
        <TextField
          id={`${idPrefix}-firstName`}
          label="First name"
          autoComplete="given-name"
          error={errors.firstName?.message}
          {...register('firstName')}
        />
        <TextField
          id={`${idPrefix}-lastName`}
          label="Last name"
          autoComplete="family-name"
          error={errors.lastName?.message}
          {...register('lastName')}
        />
      </div>
      <TextField
        id={`${idPrefix}-password`}
        label="Password"
        type="password"
        autoComplete="new-password"
        helper="At least 12 characters. A short phrase is easier to remember."
        error={errors.password?.message}
        {...register('password')}
      />

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>
          Shipping address{requireAddress ? '' : ' (optional)'}
        </legend>
        {!requireAddress && (
          <Checkbox label="Add a default shipping address" {...register('addAddress')} />
        )}
        {showAddress && (
          <AddressFields<RegisterFormValues>
            register={register}
            errors={errors}
            prefix="shippingAddress"
            section="shipping"
            idPrefix={idPrefix}
          />
        )}
      </fieldset>
      {showAddress && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Billing address</legend>
          <Checkbox label="Same as shipping address" {...register('billingSameAsShipping')} />
          {!sameBilling && (
            <AddressFields<RegisterFormValues>
              register={register}
              errors={errors}
              prefix="billingAddress"
              section="billing"
              idPrefix={idPrefix}
            />
          )}
        </fieldset>
      )}
      {allowCard && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Card (optional)</legend>
          <Checkbox
            label="Save a card (only the brand, last 4 digits and expiry are saved)"
            {...register('addCard')}
          />
          {addCard && <CardForm ref={cardRef} idPrefix={`${idPrefix}-card`} />}
        </fieldset>
      )}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        loading={isSubmitting}
        loadingLabel="Creating account…"
      >
        Create account
      </Button>
    </form>
  );
}
