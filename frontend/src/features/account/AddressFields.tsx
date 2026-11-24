import type { FieldErrors, FieldValues, Path, UseFormRegister } from 'react-hook-form';
import { PROVINCE_CODES, PROVINCE_NAMES } from '@bha/shared';
import { Select } from '../../components/Select';
import { TextField } from '../../components/TextField';
import styles from './AddressFields.module.css';

export interface AddressFieldsProps<T extends FieldValues> {
  register: UseFormRegister<T>;
  errors: FieldErrors<T>;
  /** Path of the address object in the form ("shippingAddress"), or "" for top-level fields. */
  prefix: string;
  /** `shipping` or `billing` autocomplete section. */
  section: 'shipping' | 'billing';
  /** Prefix for field ids, so two forms can share a page. */
  idPrefix?: string;
  /** Hide the phone field (order billing addresses keep no phone). */
  withPhone?: boolean;
  /** Show the province but do not let it change (a placed order's taxed province). */
  provinceLocked?: boolean;
}

/** Field ids are the dotted path with dashes, matching the error summary links. */
export function fieldId(path: string): string {
  return path.replace(/\./g, '-');
}

const PROVINCE_OPTIONS = [
  { value: '', label: 'Choose…' },
  ...PROVINCE_CODES.map((code) => ({ value: code, label: PROVINCE_NAMES[code] })),
];

/** Canadian address fields with autocomplete tokens and inline errors (DESIGN.md §11). */
export function AddressFields<T extends FieldValues>({
  register,
  errors,
  prefix,
  section,
  idPrefix,
  withPhone = true,
  provinceLocked = false,
}: AddressFieldsProps<T>) {
  const idOf = (name: string) => {
    const id = fieldId(prefix ? `${prefix}.${name}` : name);
    return idPrefix ? `${idPrefix}-${id}` : id;
  };
  const path = (name: string) => (prefix ? `${prefix}.${name}` : name) as Path<T>;
  const errorOf = (name: string): string | undefined => {
    const scope = (prefix ? (errors as Record<string, unknown>)[prefix] : errors) as
      Record<string, { message?: string } | undefined> | undefined;
    return scope?.[name]?.message;
  };
  return (
    <div className={styles.grid}>
      <TextField
        id={idOf('fullName')}
        className={styles.wide}
        label="Full name"
        autoComplete={`${section} name`}
        error={errorOf('fullName')}
        {...register(path('fullName'))}
      />
      <TextField
        id={idOf('line1')}
        className={styles.wide}
        label="Street address"
        autoComplete={`${section} address-line1`}
        error={errorOf('line1')}
        {...register(path('line1'))}
      />
      <TextField
        id={idOf('line2')}
        className={styles.wide}
        label="Apartment, suite or unit"
        labelNote="(optional)"
        autoComplete={`${section} address-line2`}
        error={errorOf('line2')}
        {...register(path('line2'))}
      />
      <TextField
        id={idOf('city')}
        label="City"
        autoComplete={`${section} address-level2`}
        error={errorOf('city')}
        {...register(path('city'))}
      />
      <Select
        id={idOf('province')}
        label="Province or territory"
        autoComplete={`${section} address-level1`}
        options={PROVINCE_OPTIONS}
        error={errorOf('province')}
        {...register(path('province'))}
        disabled={provinceLocked}
      />
      <TextField
        id={idOf('postalCode')}
        label="Postal code"
        helper="Like M5V 2T6"
        autoComplete={`${section} postal-code`}
        autoCapitalize="characters"
        maxLength={7}
        error={errorOf('postalCode')}
        {...register(path('postalCode'), {
          onBlur: (event: { target: HTMLInputElement }) => {
            const compact = event.target.value.replace(/[\s-]/g, '').toUpperCase();
            if (compact.length === 6)
              event.target.value = `${compact.slice(0, 3)} ${compact.slice(3)}`;
          },
        })}
      />
      {withPhone && (
        <TextField
          id={idOf('phone')}
          label="Phone"
          labelNote="(optional)"
          type="tel"
          autoComplete={`${section} tel`}
          error={errorOf('phone')}
          {...register(path('phone'))}
        />
      )}
    </div>
  );
}

/** Empty form values for an address. */
export const EMPTY_ADDRESS = {
  fullName: '',
  line1: '',
  line2: '',
  city: '',
  province: '',
  postalCode: '',
  phone: '',
};
