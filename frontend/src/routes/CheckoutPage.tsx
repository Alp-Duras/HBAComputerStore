import { Link } from 'react-router';
import { CATEGORY_LABELS, CATEGORY_SLUGS } from '@bha/shared';
import { ApiError } from '../api/apiClient';
import { useAddresses, usePaymentMethods } from '../api/account';
import { useCart } from '../api/cart';
import { useSession } from '../api/session';
import { Banner } from '../components/Banner';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Skeleton } from '../components/Skeleton';
import { CheckoutForm } from '../features/checkout/CheckoutForm';
import { GuestAccountStep } from '../features/checkout/GuestAccountStep';
import { usePageTitle } from '../lib/use-page-title';
import styles from '../features/checkout/Checkout.module.css';

function SignedInCheckout({ user }: { user: NonNullable<ReturnType<typeof useSession>['data']> }) {
  const addresses = useAddresses();
  const cards = usePaymentMethods();
  if (addresses.isPending || cards.isPending) return <Skeleton shape="block" count={4} />;
  if (addresses.isError || cards.isError) {
    const error = addresses.error ?? cards.error;
    return (
      <Banner
        tone="danger"
        role="alert"
        title="We couldn't load your saved addresses and cards."
        requestId={error instanceof ApiError ? error.requestId : null}
        actions={
          <Button
            size="sm"
            onClick={() => {
              void addresses.refetch();
              void cards.refetch();
            }}
          >
            Retry
          </Button>
        }
      />
    );
  }
  return <CheckoutForm user={user} addresses={addresses.data} cards={cards.data} />;
}

/** `/checkout` (R-29 to R-35, DESIGN.md §11). Guests sign in or register first; the cart is kept. */
export function CheckoutPage() {
  usePageTitle('Checkout');
  const session = useSession();
  const cart = useCart();

  const header = (
    <>
      <Breadcrumbs items={[{ label: 'Cart', to: '/cart' }, { label: 'Checkout' }]} />
      <h1 className={styles.title}>Checkout</h1>
    </>
  );

  if (session.isPending || cart.isPending) {
    return (
      <div className={styles.page}>
        {header}
        <Skeleton shape="block" count={4} />
      </div>
    );
  }
  if (cart.data && cart.data.lines.length === 0) {
    return (
      <div className={styles.page}>
        <EmptyState
          headingLevel="h1"
          title="Your cart is empty"
          actions={
            <>
              {CATEGORY_SLUGS.slice(0, 4).map((slug) => (
                <Link key={slug} to={`/c/${slug}`}>
                  {CATEGORY_LABELS[slug].plural}
                </Link>
              ))}
              <Link to="/account/orders">Order history</Link>
            </>
          }
        >
          Add parts to your cart before checking out.
        </EmptyState>
      </div>
    );
  }
  return (
    <div className={styles.page}>
      {header}
      {session.data ? <SignedInCheckout user={session.data} /> : <GuestAccountStep />}
    </div>
  );
}
