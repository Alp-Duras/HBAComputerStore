import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../api/session';
import { Banner } from '../components/Banner';
import { SignInForm } from '../features/account/SignInForm';
import { safeNext } from '../lib/safe-next';
import { usePageTitle } from '../lib/use-page-title';
import styles from './AuthPage.module.css';

/** `/sign-in`: one "Username or email" field (R-11, R-36, DESIGN.md §12). */
export function SignInPage() {
  usePageTitle('Sign in');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const session = useSession();
  const next = safeNext(params.get('next'));
  const registerLink = params.get('next')
    ? `/register?next=${encodeURIComponent(next)}`
    : '/register';

  if (session.data) return <Navigate to={next} replace />;
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Sign in</h1>
      {params.get('expired') === '1' ? (
        <Banner tone="info" title="Sign in again to continue.">
          Your cart is saved.
        </Banner>
      ) : (
        params.get('next') && <Banner tone="info" title="Sign in to continue." />
      )}
      <SignInForm onSignedIn={() => navigate(next, { replace: true })} />
      <p className={styles.alt}>
        New to BHA Computer Parts? <Link to={registerLink}>Create an account</Link>
      </p>
    </div>
    
  );
}
