import { Link } from 'react-router';
import { Banner } from '../components/Banner';
import styles from './RouteError.module.css';

/** Route-level error boundary: a crash never leaves a blank page. */
export function RouteError() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Something went wrong on this page</h1>
      <Banner
      
        tone="danger"
        role="alert"
        title="The page could not be shown."
        actions={<Link to="/">Go to the home page</Link>}
      >
        Reload the page to try again. Your cart is kept.
      </Banner>
    </div>
  );
}

