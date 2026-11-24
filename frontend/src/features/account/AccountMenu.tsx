import { User } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useLogout, useSession } from '../../api/session';
import styles from './AccountMenu.module.css';

/**
 * Header account control (DESIGN.md §5, R-36): "Sign in" for guests; for customers a disclosure
 * menu with the account pages and Sign out. Esc and outside clicks close it.
 */
export function AccountMenu() {
  const session = useSession();
  const logout = useLogout();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const user = session.data;
  if (!user) {
    const next =
      pathname === '/' || pathname.startsWith('/sign-in') || pathname.startsWith('/register')
        ? ''
        : `?next=${encodeURIComponent(pathname)}`;
    return (
      <Link to={`/sign-in${next}`} className={styles.trigger}>
        <User aria-hidden="true" className={styles.icon} />
        <span className={styles.text}>Sign in</span>
      </Link>
    );
  }

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <User aria-hidden="true" className={styles.icon} />
        <span className={styles.text}>{user.username}</span>
        <span className="visually-hidden">, account menu</span>
      </button>
      {open && (
        <ul id={menuId} className={styles.menu} role="list">
          <li>
            <Link to="/account" className={styles.item}>
              Your account
            </Link>
          </li>
          <li>
            <Link to="/account/orders" className={styles.item}>
              Orders
            </Link>
          </li>
          {user.role === 'admin' && (
            <li>
              <Link to="/admin" className={styles.item}>
                Store admin
              </Link>
            </li>
          )}
          <li>
            <button
              type="button"
              className={styles.item}
              onClick={() => {
                // Leave protected pages first, so they do not redirect to sign-in.
                navigate('/');
                logout.mutate();
              }}
            >
              Sign out
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
