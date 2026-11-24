import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../api/session';
import { RegisterForm } from '../features/account/RegisterForm';
import { safeNext } from '../lib/safe-next';
import { usePageTitle } from '../lib/use-page-title';
import styles from './AuthPage.module.css';

/** `/register`: username and email, optional address and card metadata (R-10, R-36, R-75). */
export function RegisterPage() {
  usePageTitle('Create an account');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const session = useSession();
  const next = safeNext(params.get('next'));
  const signInLink = params.get('next') ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';

  if (session.data) return <Navigate to={next} replace />;
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Create an account</h1>
      <p className={styles.alt}>
        Already have an account? <Link to={signInLink}>Sign in</Link>
      </p>
      <RegisterForm allowCard onRegistered={() => navigate(next, { replace: true })} />
    </div>
  );
}
