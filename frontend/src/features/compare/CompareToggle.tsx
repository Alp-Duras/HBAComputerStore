import { useState } from 'react';
import { CATEGORY_LABELS, COMPARE_MAX, type ProductSummary } from '@bha/shared';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { Dialog } from '../../components/Dialog';
import {
  addToCompare,
  removeFromCompare,
  useCompareTray,
  type CompareTrayItem,
} from '../../lib/compare-tray';
import { inSentence } from '../../lib/text';
import styles from './CompareToggle.module.css';

export interface CompareToggleProps {
  product: Pick<ProductSummary, 'id' | 'displayName' | 'imageUrl' | 'category'>;
}

/**
 * The "Compare" checkbox on rows, cards and the detail page (F-12). A part of another category
 * asks before replacing the tray, because the tray holds one category at a time.
 */
export function CompareToggle({ product }: CompareToggleProps) {
  const tray = useCompareTray();
  const [confirming, setConfirming] = useState(false);
  const inTray = tray.some((i) => i.id === product.id);
  const otherCategory = tray.length > 0 && tray[0]!.category !== product.category.slug;
  const full = !inTray && !otherCategory && tray.length >= COMPARE_MAX;
  const item: CompareTrayItem = {
    id: product.id,
    displayName: product.displayName,
    imageUrl: product.imageUrl,
    category: product.category.slug,
  };

  const trayLabels = tray[0] ? CATEGORY_LABELS[tray[0].category] : null;
  const held =
    tray.length === 1
      ? `1 ${inSentence(trayLabels?.singular ?? '')}`
      : `${tray.length} ${inSentence(trayLabels?.plural ?? '')}`;

  return (
    <>
      <Checkbox
        className={styles.toggle}
        label={full ? `Compare (${COMPARE_MAX} max)` : 'Compare'}
        aria-label={`Compare ${product.displayName}`}
        checked={inTray}
        disabled={full}
        onChange={(e) => {
          if (!e.target.checked) removeFromCompare(product.id);
          else if (otherCategory) setConfirming(true);
          else addToCompare(item);
        }}
      />
      <Dialog
        open={confirming}
        title="Replace the comparison?"
        onClose={() => setConfirming(false)}
        actions={
          <>
            <Button
              variant="primary"
              onClick={() => {
                addToCompare(item);
                setConfirming(false);
              }}
            >
              Replace comparison
            </Button>
            <Button variant="tertiary" onClick={() => setConfirming(false)}>
              Keep current
            </Button>
          </>
        }
      >
        Compare holds one category at a time. Replace {held} with this{' '}
        {inSentence(CATEGORY_LABELS[product.category.slug].singular)}?
      </Dialog>
    </>
  );
}
