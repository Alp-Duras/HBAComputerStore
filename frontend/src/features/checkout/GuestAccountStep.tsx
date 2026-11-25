import { Banner } from '../../components/Banner';
import { RegisterForm } from '../account/RegisterForm';
import { SignInForm } from '../account/SignInForm';
import styles from './Checkout.module.css';

/**
 * Step 1 for guests (R-29, R-30, DESIGN.md §11): sign in, or create an account with shipping and
 * billing details. Either way the guest cart is merged into the account and checkout continues.
 */
export function GuestAccountStep() {
  return (
    <section className={styles.section} aria-labelledby="step-account">
      <h2 id="step-account" className={styles.stepTitle}>
        <span className={styles.stepNumber}>1</span> Account
      </h2>
      <Banner tone="info" title="Sign in or create an account to check out.">
        Your cart is saved and moves to your account.
      </Banner>
      <div className={styles.guestPanels}>
        <div className={styles.panel}>
          <h3 className={styles.panelTitle}>Sign in</h3>
          <SignInForm idPrefix="checkout-signin" onSignedIn={() => undefined} />
        </div>
        <div className={styles.panel}>
          <h3 className={styles.panelTitle}>Create an account</h3>
          <RegisterForm
            idPrefix="checkout-register"
            requireAddress
            onRegistered={() => undefined}
          />
        </div>
      </div>
    </section>
  );
}
