import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  PROVINCE_NAMES,
  updateOrderAddressSchema,
  type AdminOrderDto,
  type UpdateOrderAddressRequest,
} from '@bha/shared';
import { useUpdateOrderAddress } from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { ErrorSummary } from '../../components/ErrorSummary';
import { applyServerErrors, summaryItems, zodResolver } from '../../lib/form';
import { AddressFields, fieldId } from '../account/AddressFields';
import styles from './EditOrderAddress.module.css';

type AddressValues = Record<
  'fullName' | 'line1' | 'line2' | 'city' | 'province' | 'postalCode' | 'phone',
  string
>;
type FormValues = Partial<Record<'shipping' | 'billing', AddressValues>>;

export interface EditOrderAddressProps {
  order: AdminOrderDto;
  kind: 'shipping' | 'billing';
  onDone: (message: string) => void;
}

/**
 * Edits one address of a paid order (F-43). The shipping province is shown but locked: taxes were
 * charged for it and placed orders are never recomputed (R-74). The API enforces the same rules.
 */
export function EditOrderAddress({ order, kind, onDone }: EditOrderAddressProps) {
  const update = useUpdateOrderAddress(order.orderNumber);
  const summaryRef = useRef<HTMLDivElement>(null);
  const current = kind === 'shipping' ? order.shippingAddress : order.billingAddress;
  // The locked province is not submitted by a disabled select, so it is put back before the
  // shared schema validates the body.
  const schema = z.preprocess((v) => {
    const values = v as FormValues;
    const address = { ...values[kind] } as Partial<AddressValues>;
    if (kind === 'shipping') address.province = order.shippingAddress.province;
    else delete address.phone;
    return { [kind]: address };
  }, updateOrderAddressSchema);
  const { register, handleSubmit, setError, formState } = useForm<
    FormValues,
    unknown,
    UpdateOrderAddressRequest
  >({
    resolver: zodResolver(schema),
    defaultValues: {
      [kind]: {
        fullName: current.fullName,
        line1: current.line1,
        line2: current.line2 ?? '',
        city: current.city,
        province: current.province,
        postalCode: current.postalCode,
        phone: current.phone ?? '',
      },
    },
    mode: 'onTouched',
  });
  const { errors, isSubmitting } = formState;
  const focusSummary = () => window.requestAnimationFrame(() => summaryRef.current?.focus());

  const onSubmit = handleSubmit(async (values) => {
    try {
      await update.mutateAsync(values);
      onDone(kind === 'shipping' ? 'Shipping address updated.' : 'Billing address updated.');
    } catch (error) {
      applyServerErrors(error, setError, [kind]);
      focusSummary();
    }
  }, focusSummary);

  const idPrefix = 'order-address';
  const items = summaryItems(errors, (path) => `${idPrefix}-${fieldId(path)}`);
  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <h3 className={styles.title}>
        {kind === 'shipping' ? 'Shipping address' : 'Billing address'}
      </h3>
      {errors.root ? (
        <Banner ref={summaryRef} tone="danger" role="alert" title={errors.root.message} />
      ) : (
        <ErrorSummary ref={summaryRef} items={items} />
      )}
      <AddressFields
        register={register}
        errors={errors}
        prefix={kind}
        section={kind}
        idPrefix={idPrefix}
        withPhone={kind === 'shipping'}
        provinceLocked={kind === 'shipping'}
      />
      {kind === 'shipping' && (
        <p className={styles.note}>
          Taxes were charged for {PROVINCE_NAMES[order.shippingAddress.province]}, so the province
          can't change.
        </p>
      )}
      <div className={styles.actions}>
        <Button type="submit" variant="primary" loading={isSubmitting} loadingLabel="Saving">
          Save address
        </Button>
        <Button type="button" variant="tertiary" onClick={() => onDone('')}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
