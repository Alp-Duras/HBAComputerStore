import { useState } from 'react';
import { cancelOrderSchema, formatMoney, type AdminOrderDto } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useCancelOrder } from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextField } from '../../components/TextField';

export interface CancelOrderProps {
  order: AdminOrderDto;
  onCancelled: () => void;
}

/**
 * "Cancel order" with a confirmation dialog (F-42, DESIGN.md §13). It states the effects in plain
 * words and requires a reason; the API restocks and records the simulated refund.
 */
export function CancelOrder({ order, onCancelled }: CancelOrderProps) {
  const cancel = useCancelOrder(order.orderNumber);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const items = order.lines.reduce((sum, l) => sum + l.quantity, 0);

  const close = () => {
    setOpen(false);
    setError(null);
    cancel.reset();
  };
  const submit = async () => {
    const parsed = cancelOrderSchema.safeParse({ reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a reason.');
      return;
    }
    setError(null);
    try {
      await cancel.mutateAsync(parsed.data);
      setOpen(false);
      setReason('');
      onCancelled();
    } catch {
      // Shown below from cancel.error.
    }
  };

  return (
    <>
      <div>
        <Button variant="danger" onClick={() => setOpen(true)}>
          Cancel order
        </Button>
      </div>
      <Dialog
        open={open}
        title={`Cancel order ${order.orderNumber}?`}
        onClose={close}
        actions={
          <>
            <Button
              variant="danger"
              loading={cancel.isPending}
              loadingLabel="Cancelling"
              onClick={() => void submit()}
            >
              Cancel order
            </Button>
            <Button variant="tertiary" onClick={close} disabled={cancel.isPending}>
              Keep order
            </Button>
          </>
        }
      >
        <p>
          Stock for {items} {items === 1 ? 'item goes' : 'items go'} back to inventory. A simulated
          refund of {formatMoney(order.totals.total)} is recorded; no money moves.
        </p>
        <TextField
          id="cancel-reason"
          label="Reason"
          helper="Kept with the order for the store; the customer does not see it."
          maxLength={200}
          value={reason}
          error={error ?? undefined}
          onChange={(e) => setReason(e.target.value)}
        />
        {cancel.isError && (
          <Banner tone="danger" role="alert" title="The order was not cancelled.">
            {cancel.error instanceof ApiError ? cancel.error.message : 'Try again.'}
          </Banner>
        )}
      </Dialog>
    </>
  );
}
