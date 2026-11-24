import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useNavigate } from 'react-router';
import { CATEGORY_LABELS, type CategorySlug } from '@bha/shared';
import { useSuggest } from '../../api/search';
import { AvailabilityTag } from '../../components/AvailabilityTag';
import { Price } from '../../components/Price';
import { ProductImage } from '../../components/ProductImage';
import { productPath } from '../../lib/url';
import styles from './SearchCombobox.module.css';

interface Option {
  id: string;
  href: string;
  kind: 'product' | 'shortcut';
}

export interface SearchComboboxProps {
  id: string;
  scope: CategorySlug | '';
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  /** Submits the typed text as a full search. */
  onSubmit: () => void;
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * Header search with suggestions (F-11), following the WAI-ARIA combobox pattern: arrow keys
 * move through the list, Enter opens the active option (or searches), Esc closes the list.
 */
export function SearchCombobox({
  id,
  scope,
  value,
  onValueChange,
  placeholder,
  onSubmit,
}: SearchComboboxProps) {
  const navigate = useNavigate();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const debounced = useDebounced(value, 150);
  const suggest = useSuggest(debounced, scope || undefined);
  const wrapper = useRef<HTMLDivElement>(null);
  const data = debounced.trim().length >= 2 ? suggest.data : undefined;

  const options: Option[] = [
    ...(data?.products ?? []).map((p) => ({
      id: `${listId}-p-${p.id}`,
      href: productPath(p),
      kind: 'product' as const,
    })),
    ...(data?.categories ?? []).map((c) => ({
      id: `${listId}-c-${c.slug}`,
      href: `/c/${c.slug}?q=${encodeURIComponent(value.trim())}`,
      kind: 'shortcut' as const,
    })),
    ...(data?.brands ?? []).map((b) => ({
      id: `${listId}-b-${b.id}`,
      href: `/brands/${b.id}`,
      kind: 'shortcut' as const,
    })),
  ];
  const expanded = open && options.length > 0;

  useEffect(() => setActive(-1), [debounced]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    navigate(href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (options.length === 0 ? -1 : (i + 1) % options.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => (options.length === 0 ? -1 : i <= 0 ? options.length - 1 : i - 1));
    } else if (event.key === 'Escape') {
      if (expanded) {
        event.preventDefault();
        setOpen(false);
        setActive(-1);
      }
    } else if (event.key === 'Enter' && expanded && active >= 0) {
      event.preventDefault();
      const option = options[active];
      if (option) go(option.href);
    }
  };

  const productCount = data?.products.length ?? 0;
  const categoryCount = data?.categories.length ?? 0;
  const optionProps = (i: number) => {
    const option = options[i];
    return {
      id: option?.id,
      role: 'option' as const,
      'aria-selected': i === active,
      className: i === active ? `${styles.option} ${styles.active}` : styles.option,
      onMouseEnter: () => setActive(i),
      onMouseDown: (e: MouseEvent) => e.preventDefault(),
      onClick: () => option && go(option.href),
    };
  };

  return (
    <div className={styles.wrapper} ref={wrapper}>
      <input
        id={id}
        className={styles.input}
        type="search"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? options[active]?.id : undefined}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={100}
        enterKeyHint="search"
        data-global-search
        onChange={(e) => {
          onValueChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Search suggestions"
        className={styles.list}
        hidden={!expanded}
      >
        {data?.products.map((p, i) => (
          <li key={p.id} {...optionProps(i)}>
            <ProductImage src={p.imageUrl} alt="" category={p.category.slug} size="thumb" />
            <span className={styles.name}>{p.displayName}</span>
            <span className={styles.meta}>
              <Price price={p.price} size="sm" />
              <AvailabilityTag availability={p.availability} stockQuantity={0} />
            </span>
          </li>
        ))}
        {data?.categories.map((c, i) => (
          <li key={c.slug} {...optionProps(productCount + i)}>
            <span className={styles.shortcut}>
              Search “{value.trim()}” in {CATEGORY_LABELS[c.slug].plural}
            </span>
            <span className={styles.count}>{c.count.toLocaleString('en-CA')}</span>
          </li>
        ))}
        {data?.brands.map((b, i) => (
          <li key={b.id} {...optionProps(productCount + categoryCount + i)}>
            <span className={styles.shortcut}>Brand: {b.name}</span>
            <span className={styles.count}>{b.count.toLocaleString('en-CA')}</span>
          </li>
        ))}
        <li className={styles.footer} role="presentation">
          <button
            type="button"
            className={styles.searchAll}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onSubmit}
          >
            See all results for “{value.trim()}”
          </button>
        </li>
      </ul>
    </div>
  );
}
