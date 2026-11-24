import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Select } from '../../components/Select';
import { RequireAuth } from './RequireAuth';
import styles from './AccountLayout.module.css';

export const ACCOUNT_SECTIONS = [
  { to: '/account', label: 'Profile' },
  { to: '/account/addresses', label: 'Addresses' },
  { to: '/account/payment-methods', label: 'Payment methods' },
  { to: '/account/orders', label: 'Orders' },
] as const;

/**
 * Account area (DESIGN.md §12): a left sub-navigation and the content panel. On narrow screens
 * the sub-navigation is a select at the top.
 */
export function AccountLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current =
    [...ACCOUNT_SECTIONS].reverse().find((s) => pathname.startsWith(s.to))?.to ?? '/account';
  return (
    <RequireAuth>
      <div className={styles.layout}>
        <nav aria-label="Account" className={styles.nav}>
          <ul className={styles.list} role="list">
            {ACCOUNT_SECTIONS.map((s) => (
              <li key={s.to}>
                <NavLink
                  to={s.to}
                  end={s.to === '/account'}
                  className={({ isActive }) =>
                    isActive ? `${styles.link} ${styles.active}` : styles.link
                  }
                >
                  {s.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.mobileNav}>
          <Select
            label="Account section"
            value={current}
            options={ACCOUNT_SECTIONS.map((s) => ({ value: s.to, label: s.label }))}
            onChange={(event) => navigate(event.target.value)}
          />
        </div>
        <div className={styles.content}>
          <Outlet />
        </div>
      </div>
    </RequireAuth>
  );
}
