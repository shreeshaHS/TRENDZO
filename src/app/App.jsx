import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../hooks/useAuth';
import { CartProvider } from '../hooks/useCart';
import { WishlistProvider } from '../hooks/useWishlist';
import { ToastProvider } from '../hooks/useToast';
import { StoreLayout } from '../layouts/StoreLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { StaffProtectedRoute } from './StaffProtectedRoute';
import { StoreProtectedRoute } from '../components/store/StoreProtectedRoute';

// Eagerly loaded primary storefront pages
import { HomePage } from '../pages/store/HomePage';
import { CatalogPage } from '../pages/store/CatalogPage';
import { ProductDetailPage } from '../pages/store/ProductDetailPage';
import { CartPage } from '../pages/store/CartPage';

const lazyPage = (loader, exportName) =>
  lazy(() => loader().then((mod) => ({ default: mod[exportName] })));

// Layouts & secondary Storefront pages (code-split)
const AdminLayout = lazyPage(() => import('../layouts/AdminLayout'), 'AdminLayout');
const StaffLayout = lazyPage(() => import('../layouts/StaffLayout'), 'StaffLayout');
const BrandsDirectoryPage = lazyPage(() => import('../pages/store/BrandsDirectoryPage'), 'BrandsDirectoryPage');
const CustomerLoginPage = lazyPage(() => import('../pages/store/CustomerAuthPages'), 'CustomerLoginPage');
const CustomerRegisterPage = lazyPage(() => import('../pages/store/CustomerAuthPages'), 'CustomerRegisterPage');
const ForgotPasswordPage = lazyPage(() => import('../pages/store/CustomerAuthPages'), 'ForgotPasswordPage');
const WishlistPage = lazyPage(() => import('../pages/store/WishlistPage'), 'WishlistPage');
const CheckoutPage = lazyPage(() => import('../pages/store/CheckoutPage'), 'CheckoutPage');
const OrderSuccessPage = lazyPage(() => import('../pages/store/OrderSuccessPage'), 'OrderSuccessPage');
const AccountPage = lazyPage(() => import('../pages/store/AccountPage'), 'AccountPage');
const AddressesPage = lazyPage(() => import('../pages/store/AddressesPage'), 'AddressesPage');
const CustomerOrdersPage = lazyPage(() => import('../pages/store/CustomerOrdersPage'), 'CustomerOrdersPage');
const ContactPage = lazyPage(() => import('../pages/store/PolicyPages'), 'ContactPage');
const PrivacyPolicyPage = lazyPage(() => import('../pages/store/PolicyPages'), 'PrivacyPolicyPage');
const ReturnPolicyPage = lazyPage(() => import('../pages/store/PolicyPages'), 'ReturnPolicyPage');
const ShippingPolicyPage = lazyPage(() => import('../pages/store/PolicyPages'), 'ShippingPolicyPage');
const TermsPage = lazyPage(() => import('../pages/store/PolicyPages'), 'TermsPage');
const NotFoundPage = lazyPage(() => import('../pages/store/NotFoundPage'), 'NotFoundPage');
const AuthCallbackPage = lazyPage(() => import('../pages/AuthCallbackPage'), 'AuthCallbackPage');

// Phase 1 Admin Pages (code-split)
const LoginPage = lazyPage(() => import('../pages/LoginPage'), 'LoginPage');
const DashboardPage = lazyPage(() => import('../pages/DashboardPage'), 'DashboardPage');
const ProductsPage = lazyPage(() => import('../pages/ProductsPage'), 'ProductsPage');
const ProductFormPage = lazyPage(() => import('../pages/ProductFormPage'), 'ProductFormPage');
const CategoriesPage = lazyPage(() => import('../pages/CategoriesPage'), 'CategoriesPage');
const BrandsPage = lazyPage(() => import('../pages/BrandsPage'), 'BrandsPage');
const AttributesPage = lazyPage(() => import('../pages/AttributesPage'), 'AttributesPage');
const InventoryPage = lazyPage(() => import('../pages/InventoryPage'), 'InventoryPage');
const InventoryMovementsPage = lazyPage(() => import('../pages/InventoryMovementsPage'), 'InventoryMovementsPage');
const SuppliersPage = lazyPage(() => import('../pages/SuppliersPage'), 'SuppliersPage');
const OrdersPage = lazyPage(() => import('../pages/OrdersPage'), 'OrdersPage');
const OrderDetailPage = lazyPage(() => import('../pages/OrderDetailPage'), 'OrderDetailPage');
const ReturnsPage = lazyPage(() => import('../pages/ReturnsPage'), 'ReturnsPage');
const CustomersPage = lazyPage(() => import('../pages/CustomersPage'), 'CustomersPage');
const CouponsPage = lazyPage(() => import('../pages/CouponsPage'), 'CouponsPage');
const PromotionsPage = lazyPage(() => import('../pages/PromotionsPage'), 'PromotionsPage');
const BannersPage = lazyPage(() => import('../pages/BannersPage'), 'BannersPage');
const TaxSettingsPage = lazyPage(() => import('../pages/TaxSettingsPage'), 'TaxSettingsPage');
const ShippingSettingsPage = lazyPage(() => import('../pages/ShippingSettingsPage'), 'ShippingSettingsPage');
const PaymentsPage = lazyPage(() => import('../pages/PaymentsPage'), 'PaymentsPage');
const PaymentDetailPage = lazyPage(() => import('../pages/PaymentDetailPage'), 'PaymentDetailPage');
const InvoicesPage = lazyPage(() => import('../pages/InvoicesPage'), 'InvoicesPage');
const AdminUsersPage = lazyPage(() => import('../pages/AdminUsersPage'), 'AdminUsersPage');
const RolesPage = lazyPage(() => import('../pages/RolesPage'), 'RolesPage');
const StaffTasksAdminPage = lazyPage(() => import('../pages/StaffTasksAdminPage'), 'StaffTasksAdminPage');
const ActivityLogsPage = lazyPage(() => import('../pages/ActivityLogsPage'), 'ActivityLogsPage');
const NotificationsPage = lazyPage(() => import('../pages/NotificationsPage'), 'NotificationsPage');
const WebsiteSettingsPage = lazyPage(() => import('../pages/WebsiteSettingsPage'), 'WebsiteSettingsPage');

// Phase 3 Staff Operations Panel (code-split)
const StaffLoginPage = lazyPage(() => import('../pages/staff/StaffLoginPage'), 'StaffLoginPage');
const StaffDashboardPage = lazyPage(() => import('../pages/staff/StaffDashboardPage'), 'StaffDashboardPage');
const StaffOrdersPage = lazyPage(() => import('../pages/staff/StaffOrdersPage'), 'StaffOrdersPage');
const StaffProductsPage = lazyPage(() => import('../pages/staff/StaffProductsPage'), 'StaffProductsPage');
const StaffSupportPage = lazyPage(() => import('../pages/staff/StaffSupportPage'), 'StaffSupportPage');
const StaffDeliveriesPage = lazyPage(() => import('../pages/staff/StaffDeliveriesPage'), 'StaffDeliveriesPage');
const StaffTasksPage = lazyPage(() => import('../pages/staff/StaffTasksPage'), 'StaffTasksPage');
const StaffReportsPage = lazyPage(() => import('../pages/staff/StaffReportsPage'), 'StaffReportsPage');
const StaffActivityPage = lazyPage(() => import('../pages/staff/StaffActivityPage'), 'StaffActivityPage');
const StaffProfilePage = lazyPage(() => import('../pages/staff/StaffProfilePage'), 'StaffProfilePage');

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center p-8 text-xs font-medium text-textMuted">
      Loading TRENDZO...
    </div>
  );
}

function Guarded({ permission, superAdmin = false, children }) {
  return (
    <ProtectedRoute requiredPermission={permission} requireSuperAdmin={superAdmin}>
      {children}
    </ProtectedRoute>
  );
}

function StaffGuarded({ permission, children }) {
  return (
    <StaffProtectedRoute requiredPermission={permission}>
      {children}
    </StaffProtectedRoute>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                <Route path="/auth/callback" element={<AuthCallbackPage />} />

                {/* Phase 2 Customer Storefront */}
                <Route path="/" element={<StoreLayout />}>
                  <Route index element={<HomePage />} />
                  <Route path="shop" element={<CatalogPage />} />
                  <Route path="search" element={<CatalogPage />} />
                  <Route path="category/:slug" element={<CatalogPage />} />
                  <Route path="brands" element={<BrandsDirectoryPage />} />
                  <Route path="brands/:slug" element={<BrandsDirectoryPage />} />
                  <Route path="product/:slug" element={<ProductDetailPage />} />
                  <Route path="login" element={<CustomerLoginPage />} />
                  <Route path="register" element={<CustomerRegisterPage />} />
                  <Route path="forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="cart" element={<CartPage />} />
                  <Route path="return-policy" element={<ReturnPolicyPage />} />
                  <Route path="shipping-policy" element={<ShippingPolicyPage />} />
                  <Route path="privacy-policy" element={<PrivacyPolicyPage />} />
                  <Route path="terms" element={<TermsPage />} />
                  <Route path="contact" element={<ContactPage />} />
                  <Route
                    path="wishlist"
                    element={
                      <StoreProtectedRoute>
                        <WishlistPage />
                      </StoreProtectedRoute>
                    }
                  />
                  <Route
                    path="checkout"
                    element={
                      <StoreProtectedRoute>
                        <CheckoutPage />
                      </StoreProtectedRoute>
                    }
                  />
                  <Route
                    path="order-success/:orderId"
                    element={
                      <StoreProtectedRoute>
                        <OrderSuccessPage />
                      </StoreProtectedRoute>
                    }
                  />
                  <Route
                    path="account"
                    element={
                      <StoreProtectedRoute>
                        <AccountPage />
                      </StoreProtectedRoute>
                    }
                  />
                  <Route
                    path="account/addresses"
                    element={
                      <StoreProtectedRoute>
                        <AddressesPage />
                      </StoreProtectedRoute>
                    }
                  />
                  <Route
                    path="account/orders"
                    element={
                      <StoreProtectedRoute>
                        <CustomerOrdersPage />
                      </StoreProtectedRoute>
                    }
                  />
                  <Route
                    path="account/orders/:id"
                    element={
                      <StoreProtectedRoute>
                        <CustomerOrdersPage />
                      </StoreProtectedRoute>
                    }
                  />
                </Route>

                {/* Phase 1 Admin Panel (Untouched) */}
                <Route path="/admin/login" element={<LoginPage />} />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute>
                      <AdminLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Guarded permission="dashboard.read"><DashboardPage /></Guarded>} />
                  <Route path="products" element={<Guarded permission="catalog.read"><ProductsPage /></Guarded>} />
                  <Route path="products/new" element={<Guarded permission="catalog.write"><ProductFormPage /></Guarded>} />
                  <Route path="products/:id" element={<Guarded permission="catalog.read"><ProductFormPage /></Guarded>} />
                  <Route path="categories" element={<Guarded permission="catalog.read"><CategoriesPage /></Guarded>} />
                  <Route path="brands" element={<Guarded permission="catalog.read"><BrandsPage /></Guarded>} />
                  <Route path="attributes" element={<Guarded permission="catalog.read"><AttributesPage /></Guarded>} />
                  <Route path="inventory" element={<Guarded permission="inventory.read"><InventoryPage /></Guarded>} />
                  <Route path="inventory/movements" element={<Guarded permission="inventory.read"><InventoryMovementsPage /></Guarded>} />
                  <Route path="suppliers" element={<Guarded permission="suppliers.read"><SuppliersPage /></Guarded>} />
                  <Route path="orders" element={<Guarded permission="orders.read"><OrdersPage /></Guarded>} />
                  <Route path="orders/:id" element={<Guarded permission="orders.read"><OrderDetailPage /></Guarded>} />
                  <Route path="returns" element={<Guarded permission="orders.read"><ReturnsPage portal="admin" /></Guarded>} />
                  <Route path="deliveries" element={<Guarded permission="delivery.read"><StaffDeliveriesPage /></Guarded>} />
                  <Route path="customers" element={<Guarded permission="customers.read"><CustomersPage /></Guarded>} />
                  <Route path="coupons" element={<Guarded permission="marketing.read"><CouponsPage /></Guarded>} />
                  <Route path="promotions" element={<Guarded permission="marketing.read"><PromotionsPage /></Guarded>} />
                  <Route path="banners" element={<Guarded permission="content.read"><BannersPage /></Guarded>} />
                  <Route path="payments" element={<Guarded permission="payments.read"><PaymentsPage /></Guarded>} />
                  <Route path="payments/:id" element={<Guarded permission="payments.read"><PaymentDetailPage /></Guarded>} />
                  <Route path="invoices" element={<Guarded permission="invoices.read"><InvoicesPage /></Guarded>} />
                  <Route path="tax-settings" element={<Guarded permission="tax.read"><TaxSettingsPage /></Guarded>} />
                  <Route path="shipping-settings" element={<Guarded permission="shipping.read"><ShippingSettingsPage /></Guarded>} />
                  <Route path="admin-users" element={<Guarded permission="admin_users.read"><AdminUsersPage /></Guarded>} />
                  <Route path="roles" element={<Guarded permission="admin_users.read"><RolesPage /></Guarded>} />
                  <Route path="staff-tasks" element={<Guarded permission="tasks.manage"><StaffTasksAdminPage /></Guarded>} />
                  <Route path="activity-logs" element={<Guarded permission="audit.read"><ActivityLogsPage /></Guarded>} />
                  <Route path="notifications" element={<Guarded permission="dashboard.read"><NotificationsPage /></Guarded>} />
                  <Route path="settings" element={<Guarded permission="settings.read"><WebsiteSettingsPage /></Guarded>} />
                </Route>

                {/* Phase 3 Staff Operations Panel */}
                <Route path="/staff/login" element={<StaffLoginPage />} />
                <Route
                  path="/staff"
                  element={
                    <StaffProtectedRoute>
                      <StaffLayout />
                    </StaffProtectedRoute>
                  }
                >
                  <Route index element={<StaffGuarded permission="staff_dashboard.read"><StaffDashboardPage /></StaffGuarded>} />
                  <Route path="tasks" element={<StaffGuarded permission="tasks.read"><StaffTasksPage /></StaffGuarded>} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="orders" element={<StaffGuarded permission="orders.read"><StaffOrdersPage /></StaffGuarded>} />
                  <Route path="orders/:id" element={<StaffGuarded permission="orders.read"><StaffOrdersPage /></StaffGuarded>} />
                  <Route path="returns" element={<StaffGuarded permission="orders.read"><ReturnsPage portal="staff" /></StaffGuarded>} />
                  <Route path="products" element={<StaffGuarded permission="catalog.read"><StaffProductsPage /></StaffGuarded>} />
                  <Route path="inventory" element={<StaffGuarded permission="inventory.read"><InventoryPage /></StaffGuarded>} />
                  <Route path="inventory/movements" element={<StaffGuarded permission="inventory.read"><InventoryMovementsPage /></StaffGuarded>} />
                  <Route path="support" element={<StaffGuarded permission="support.read"><StaffSupportPage /></StaffGuarded>} />
                  <Route path="deliveries" element={<StaffGuarded permission="delivery.read"><StaffDeliveriesPage /></StaffGuarded>} />
                  <Route path="reports" element={<StaffReportsPage />} />
                  <Route path="activity" element={<StaffActivityPage />} />
                  <Route path="profile" element={<StaffProfilePage />} />
                </Route>

                <Route path="*" element={<StoreLayout />}>
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
              </Suspense>
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
