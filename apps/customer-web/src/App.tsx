import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { CartProvider } from '@/contexts/cart-context';
import MainLayout from '@/layouts/MainLayout';

const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const HomePage = lazy(() => import('@/pages/home/HomePage'));
const VendorsPage = lazy(() => import('@/pages/vendors/VendorsPage'));
const VendorDetailPage = lazy(() => import('@/pages/vendors/VendorDetailPage'));
const SearchPage = lazy(() => import('@/pages/search/SearchPage'));
const CartPage = lazy(() => import('@/pages/cart/CartPage'));
const CheckoutPage = lazy(() => import('@/pages/cart/CheckoutPage'));
const OrdersPage = lazy(() => import('@/pages/orders/OrdersPage'));
const OrderDetailPage = lazy(() => import('@/pages/orders/OrderDetailPage'));
const ProfilePage = lazy(() => import('@/pages/profile/ProfilePage'));
const AddressesPage = lazy(() => import('@/pages/profile/AddressesPage'));
const FavoritesPage = lazy(() => import('@/pages/profile/FavoritesPage'));

function PageLoader() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="w-8 h-8 border-3 border-primary-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <CartProvider>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<MainLayout />}>
            <Route index element={<HomePage />} />
            <Route path="vendors" element={<VendorsPage />} />
            <Route path="vendors/:slug" element={<VendorDetailPage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="cart" element={<CartPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderDetailPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="profile/addresses" element={<AddressesPage />} />
            <Route path="profile/favorites" element={<FavoritesPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </CartProvider>
  );
}
