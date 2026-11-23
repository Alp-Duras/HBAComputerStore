import styles from './PricingNote.module.css';

/** The single pricing note above listing and search results (DESIGN.md §2, FR-PRICE-5). */
export function PricingNote() {
  return (
    <p className={styles.note}>
      Prices in CAD. Catalog prices were converted once from EUR at 1 EUR = 1.5785 CAD on
      2026-10-21; they are not current Canadian retail prices. Store-set prices are labelled Store
      price.
    </p>
  );
}
