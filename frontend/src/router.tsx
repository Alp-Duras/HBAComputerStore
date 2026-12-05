import { createBrowserRouter, Navigate } from 'react-router';
import { AppShell } from './features/layout/AppShell';
import { BrandPage } from './routes/BrandPage';
import { BrandsPage } from './routes/BrandsPage';
import { CartPage } from './routes/CartPage';
import { CategoryPage } from './routes/CategoryPage';
import { HomePage } from './routes/HomePage';
import { NotFoundPage } from './routes/NotFoundPage';
import { ProductPage } from './routes/ProductPage';
import { RouteError } from './routes/RouteError';
import { SearchPage } from './routes/SearchPage';
import { SignInPage } from './routes/SignInPage';
import { RegisterPage } from './routes/RegisterPage';
import { AccountLayout } from './features/account/AccountLayout';
import { ProfilePage } from './routes/account/ProfilePage';
import { AddressesPage } from './routes/account/AddressesPage';
import { PaymentMethodsPage } from './routes/account/PaymentMethodsPage';
import { OrdersPage } from './routes/account/OrdersPage';
import { OrderDetailPage } from './routes/account/OrderDetailPage';
import {FrequentlyAskedQuestions} from './routes/FrequentlyAskedQuestions';
export const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'c/:categorySlug', element: <CategoryPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'brands', element: <BrandsPage /> },
      { path: 'brands/:brandId', element: <BrandPage /> },
      { path: 'p/:productId/:slug?', element: <ProductPage /> },
      { path: 'cart', element: <CartPage /> },
      {
        path: 'compare',
        lazy: () => import('./routes/ComparePage').then((m) => ({ Component: m.ComparePage })),
      },
      {
        path: 'checkout',
        lazy: () => import('./routes/CheckoutPage').then((m) => ({ Component: m.CheckoutPage })),
      },
      {
        path: 'orders/:orderNumber/confirmation',
        lazy: () =>
          import('./routes/OrderConfirmationPage').then((m) => ({
            Component: m.OrderConfirmationPage,
          })),
      },
      { path: 'sign-in', element: <SignInPage /> },
      { path: 'register', element: <RegisterPage /> },
      {path: 'frequently-asked-questions', element: <FrequentlyAskedQuestions />},
      {
        path: 'account',
        element: <AccountLayout />,
        children: [
          { index: true, element: <ProfilePage /> },
          { path: 'addresses', element: <AddressesPage /> },
          { path: 'payment-methods', element: <PaymentMethodsPage /> },
          { path: 'orders', element: <OrdersPage /> },
          { path: 'orders/:orderNumber', element: <OrderDetailPage /> },
        ],
      },
      {
        path: 'admin',
        lazy: () => import('./routes/admin').then((m) => ({ Component: m.AdminLayout })),
        children: [
          { index: true, element: <Navigate to="/admin/orders" replace /> },
          {
            path: 'orders',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.SalesPage })),
          },
          {
            path: 'orders/:orderNumber',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.AdminOrderPage })),
          },
          {
            path: 'customers',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.CustomersPage })),
          },
          {
            path: 'customers/:userId',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.CustomerDetailPage })),
          },
          {
            path: 'inventory',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.InventoryPage })),
          },
          {
            path: 'inventory/:productId',
            lazy: () =>
              import('./routes/admin').then((m) => ({ Component: m.ProductMovementsPage })),
          },
          {
            path: 'movements',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.MovementsPage })),
          },
          {
            path: 'products/new',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.NewProductPage })),
          },
          {
            path: 'products/:productId',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.ProductEditPage })),
          },
          {
            path: 'reports',
            lazy: () => import('./routes/admin').then((m) => ({ Component: m.ReportsPage })),
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
