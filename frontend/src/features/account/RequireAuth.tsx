import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ApiError } from '../../api/apiClient';
import { useSession } from '../../api/session';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { takeSessionExpired } from '../../lib/safe-next';

/**
 * Renders protected pages only for a signed-in user (and, with `role="admin"`, only for admins).
 * Guests are sent to `/sign-in?next=…`; the API still enforces every rule on its own.
 */
export function RequireAuth({ children, role }: { children: ReactNode; role?: 'admin' }) {
  const session = useSession();
  const location = useLocation();
  if (session.isPending) return <Skeleton shape="block" count={3} />;
  if (session.isError) {
    return (
      <Banner
        tone="danger"
        role="alert"
        title="We couldn't check your sign-in."
        requestId={session.error instanceof ApiError ? session.error.requestId : null}
        actions={
          <Button size="sm" onClick={() => void session.refetch()}>
            Retry
          </Button>
        }
      >
        Check your connection and try again.
      </Banner>
    );
  }
  if (!session.data) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    const expired = takeSessionExpired() ? '&expired=1' : '';
    return <Navigate to={`/sign-in?next=${next}${expired}`} replace />;
  }
  if (role && session.data.role !== role) {
    return (
      <EmptyState headingLevel="h1" title="You don't have access to this page">
        This area is for store administrators.
      </EmptyState>
    );
  }
  return <>{children}</>;
}
