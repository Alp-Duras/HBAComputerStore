import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CATEGORY_LABELS, CATEGORY_SLUGS, type CategorySlug } from '@bha/shared';
import { useCategories } from '../../api/catalog';
import { SearchCombobox } from '../search/SearchCombobox';
import styles from './HeaderSearch.module.css';

export interface HeaderSearchProps {
  id: string;
  defaultScope?: CategorySlug | '';
}

/** Header search with a category scope. Submits to /search?q= or /c/:slug?q= (DESIGN.md §5). */
export function HeaderSearch({ id, defaultScope = '' }: HeaderSearchProps) {
  const navigate = useNavigate();
  const categories = useCategories();
  const [scope, setScope] = useState<CategorySlug | ''>(defaultScope);
  const [term, setTerm] = useState('');
  const total = categories.data?.reduce((sum, c) => sum + c.productCount, 0);
  const placeholder = total ? `Search ${total.toLocaleString('en-CA')} parts` : 'Search parts';

  const go = (text: string) => {
    const q = text.trim();
    if (!q) return;
    const params = new URLSearchParams({ q });
    navigate(scope ? `/c/${scope}?${params}` : `/search?${params}`);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    go(term);
  };

  return (
    <form role="search" className={styles.form} onSubmit={submit} aria-label="Search the catalog">
      <label htmlFor={`${id}-scope`} className="visually-hidden">
        Search in
      </label>
      <select
        id={`${id}-scope`}
        className={styles.scope}
        value={scope}
        onChange={(e) => setScope(e.target.value as CategorySlug | '')}
      >
        <option value="">All categories</option>
        {CATEGORY_SLUGS.map((slug) => (
          <option key={slug} value={slug}>
            {CATEGORY_LABELS[slug].plural}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-q`} className="visually-hidden">
        Search
      </label>
      <SearchCombobox
        id={`${id}-q`}
        scope={scope}
        value={term}
        onValueChange={setTerm}
        placeholder={placeholder}
        onSubmit={() => go(term)}
      />
      <button type="submit" className={styles.submit} aria-label="Search">
        <Search aria-hidden="true" className={styles.icon} />
      </button>
    </form>
  );
}
