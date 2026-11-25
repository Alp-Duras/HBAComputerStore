import { useEffect, useState } from 'react';
import { inventoryAdjustmentSchema, type InventoryRowDto } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useAdjustInventory } from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Select } from '../../components/Select';
import { TextField } from '../../components/TextField';
import styles from '../../routes/admin/Admin.module.css';

/**
 * The adjust dialog (DESIGN.md §13): a signed change, a reason, a note and a preview
 * "Stock 12 → 22". The server refuses changes that would take stock below 0.
 */
export function AdjustStockDialog({
  row,
  onClose,
  onDone,
}: {
  row: InventoryRowDto | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const adjust = useAdjustInventory();
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('admin_adjustment');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<ApiError | null>(null);

  useEffect(() => {
    setDelta('');
    setNote('');
    setReason('admin_adjustment');
    setErrors({});
    setServerError(null);
  }, [row]);

  const parsedDelta = /^[+-]?\d+$/.test(delta.trim()) ? Number(delta.trim()) : null;
  const after = row && parsedDelta !== null ? row.stockQuantity + parsedDelta : null;

  const submit = async () => {
    if (!row) return;
    const parsed = inventoryAdjustmentSchema.safeParse({
      delta: parsedDelta ?? Number.NaN,
      reason,
      note,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setServerError(null);
    try {
      const result = await adjust.mutateAsync({ productId: row.productId, body: parsed.data });
      onDone(`Stock for ${row.sku} is now ${result.stockQuantity}`);
    } catch (error) {
      if (error instanceof ApiError) {
        const detail = (error.details as { path?: string; message?: string }[])[0];
        if (detail?.path === 'delta' && detail.message) setErrors({ delta: detail.message });
        else setServerError(error);
      }
    }
  };

  return (
    <Dialog
      open={row !== null}
      title={row ? `Adjust stock: ${row.sku}` : 'Adjust stock'}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={adjust.isPending}
            loadingLabel="Saving…"
            onClick={() => void submit()}
          >
            {parsedDelta !== null && parsedDelta < 0 ? 'Reduce stock' : 'Add stock'}
          </Button>
        </>
      }
    >
      {row && (
        <div className={styles.form}>
          <p>{row.name}</p>
          {serverError && <Banner tone="danger" role="alert" title={serverError.message} />}
          <TextField
            label="Change"
            helper="Use + to add and - to remove, for example 10 or -3"
            inputMode="numeric"
            value={delta}
            error={errors.delta}
            onChange={(e) => setDelta(e.target.value)}
          />
          <Select
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            options={[
              { value: 'admin_adjustment', label: 'Stock adjustment' },
              { value: 'correction', label: 'Correction' },
            ]}
          />
          <TextField
            label="Note"
            maxLength={200}
            value={note}
            error={errors.note}
            onChange={(e) => setNote(e.target.value)}
          />
          <p className={styles.preview} aria-live="polite">
            Stock {row.stockQuantity} → {after === null ? '…' : after}
          </p>
        </div>
      )}
    </Dialog>
  );
}
