import { Search, ShoppingCart, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { CATEGORY_LABELS, CATEGORY_SLUGS } from '@bha/shared';
import { ToastProvider } from '../../components/Toast';
import { Wordmark } from '../../components/Wordmark';
import { AccountMenu } from '../account/AccountMenu';
import { CartLink } from '../cart/CartLink';
import { CompareTray } from '../compare/CompareTray';
import { HeaderSearch } from './HeaderSearch';
import styles from './AppShell.module.css';
import {CookieManager} from 'react-cookie-manager';
/** Moves focus to the page's <h1> when the path changes (frontend/AGENTS.md). */
function useRouteFocus() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    // Wait a frame so the new route's heading exists.
    const id = window.requestAnimationFrame(() => {
      const h1 = document.querySelector<HTMLElement>('main h1');
      if (h1) {
        if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
        h1.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [pathname]);
}

/** "/" focuses the header search from anywhere except inside form fields (DESIGN.md §5). */
function useSlashShortcut() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const inputs = [...document.querySelectorAll<HTMLInputElement>('[data-global-search]')];
      const visible = inputs.find((el) => el.offsetParent !== null);
      if (visible) {
        event.preventDefault();
        visible.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

export function AppShell() {
  useRouteFocus();
  useSlashShortcut();
  const [mobileSearch, setMobileSearch] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMobileSearch(false), [pathname]);

  return (
    <ToastProvider>
      <div className={styles.shell}>
        <a href="#main" className={styles.skip}>
          Skip to main content
        </a>
        <div className={styles.utility}>
          <div className={styles.utilityInner}>
            <span>Prices in CAD</span>
            <span className={styles.utilitySep} aria-hidden="true" />
            <span>Ships across Canada</span>
            <span className={`${styles.utilitySep} ${styles.utilityWide}`} aria-hidden="true" />
            <span className={styles.utilityWide}>Free shipping on orders of $100 or more</span>
          </div>
        </div>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <Link to="/" className={styles.logo} aria-label="BHA Computer Parts home">
              <Wordmark />
            </Link>
            <div className={styles.searchWide}>
              <HeaderSearch id="header-search" />
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={mobileSearch ? 'Close search' : 'Search'}
                aria-expanded={mobileSearch}
                aria-controls="mobile-search"
                onClick={() => setMobileSearch((v) => !v)}
              >
                {mobileSearch ? (
                  <X aria-hidden="true" className={styles.headerIcon} />
                ) : (
                  <Search aria-hidden="true" className={styles.headerIcon} />
                )}
              </button>
              <AccountMenu />
              <CartLink icon={<ShoppingCart aria-hidden="true" className={styles.headerIcon} />} />
            </div>
          </div>
          {mobileSearch && (
            <div id="mobile-search" className={styles.searchNarrow}>
              <HeaderSearch id="mobile-search-form" />
            </div>
          )}
        </header>
        <nav className={styles.categories} aria-label="Categories">
          <ul className={styles.categoryList}>
            {CATEGORY_SLUGS.map((slug) => (
              <li key={slug}>
                <NavLink
                  to={`/c/${slug}`}
                  className={({ isActive }) =>
                    isActive ? `${styles.category} ${styles.active}` : styles.category
                  }
                >
                  {CATEGORY_LABELS[slug].plural}
                </NavLink>
              </li>
            ))}
            <li className={styles.categoryDivider} aria-hidden="true" />
            <li>
              <NavLink
                to="/brands"
                className={({ isActive }) =>
                  isActive ? `${styles.category} ${styles.active}` : styles.category
                }
              >
                Brands
              </NavLink>
            </li>
          </ul>
        </nav>
        <main id="main" className={styles.main} tabIndex={-1}>
          <Outlet />
        </main>
        <CompareTray />
        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <section aria-labelledby="footer-shop">
              <h2 id="footer-shop" className={styles.footerTitle}>
                Shop
              </h2>
              <ul className={styles.footerList}>
                <li>
                  <Link to="/c/all">All parts</Link>
                </li>
                {CATEGORY_SLUGS.map((slug) => (
                  <li key={slug}>
                    <Link to={`/c/${slug}`}>{CATEGORY_LABELS[slug].plural}</Link>
                  </li>
                ))}
                <li>
                  <Link to="/brands">Brands</Link>
                </li>
              </ul>
              
            </section>
            <section aria-labelledby="footer-account">
              <h2 id="footer-account" className={styles.footerTitle}>
                Your order
              </h2>
              <ul className={styles.footerList}>
                <li>
                  <Link to="/cart">Cart</Link>
                </li>
                <li>
                  <Link to="/account">Your account</Link>
                </li>
                <li>
                  <Link to="/account/orders">Order history</Link>
                </li>
                <li>
                  <Link to = "/frequently-asked-questions"> Frequently Asked Questions</Link>
                </li>
              </ul>
            </section>
            <section aria-labelledby="footer-about">
              <h2 id="footer-about" className={styles.footerTitle}>
                About this store
              </h2>
              <p className={styles.footerText}>
                BHA Computer Parts is a student course project, not a real store. Product data and
                images courtesy of the PCPartPicker dataset. Stock levels are simulated, and catalog
                prices are a fixed 2026-10-21 conversion of the dataset's euro prices.
              </p>
            </section>
          </div>
        </footer>
      </div>
    </ToastProvider>
  );
}
