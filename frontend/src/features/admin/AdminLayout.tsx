import { NavLink, Outlet } from 'react-router';
import { RequireAuth } from '../account/RequireAuth';
import styles from './AdminLayout.module.css';

const SECTIONS = [
  { to: '/admin/orders', label: 'Sales' },
  { to: '/admin/customers', label: 'Customers' },
  { to: '/admin/inventory', label: 'Inventory' },
  { to: '/admin/movements', label: 'Stock movements' },
  { to: '/admin/products/new', label: 'New product' },
  { to: '/admin/reports', label: 'Reports' },
];

/**
 * Admin area (DESIGN.md §13): same tokens, denser layout, a navy sidebar. The guard only decides
 * what to render; the API enforces the admin role on every request.
 */
export function AdminLayout() {
  return (
    <RequireAuth role="admin">
      <div className={styles.layout}>
        <nav className={styles.sidebar} aria-label="Admin">
          <p className={styles.label}>Admin</p>
          <ul className={styles.list} role="list">
            {SECTIONS.map((s) => (
              <li key={s.to}>
                <NavLink
                  to={s.to}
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
        <div className={styles.content}>
          <Outlet />
        </div>
      </div>
    </RequireAuth>
  );
}
