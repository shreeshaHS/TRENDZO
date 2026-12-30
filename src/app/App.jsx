import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../hooks/useAuth';
import { CartProvider } from '../hooks/useCart';
import { WishlistProvider } from '../hooks/useWishlist';
import { ToastProvider } from '../hooks/useToast';
import { AdminLayout } from '../layouts/AdminLayout';
import { StaffLayout } from '../layouts/StaffLayout';
import { StoreLayout } from '../layouts/StoreLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { StaffProtectedRoute } from './StaffProtectedRoute';
import { StoreProtectedRoute } from '../components/store/StoreProtectedRoute';

// Phase 1 Admin Pages
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { ProductsPage } from '../pages/ProductsPage';
import { ProductFormPage } from '../pages/ProductFormPage';
import { CategoriesPage } from '../pages/CategoriesPage';
import { BrandsPage } from '../pages/BrandsPage';
import { AttributesPage } from '../pages/AttributesPage';
import { InventoryPage } from '../pages/InventoryPage';
import { InventoryMovementsPage } from '../pages/InventoryMovementsPage';
import { SuppliersPage } from '../pages/SuppliersPage';
import { OrdersPage } from '../pages/OrdersPage';
import { OrderDetailPage } from '../pages/OrderDetailPage';
import { ReturnsPage } from '../pages/ReturnsPage';
import { CustomersPage } from '../pages/CustomersPage';
import { CouponsPage } from '../pages/CouponsPage';
import { PromotionsPage } from '../pages/PromotionsPage';
import { BannersPage } from '../pages/BannersPage';
import { TaxSettingsPage } from '../pages/TaxSettingsPage';
import { ShippingSettingsPage } from '../pages/ShippingSettingsPage';
import { PaymentsPage } from '../pages/PaymentsPage';
import { PaymentDetailPage } from '../pages/PaymentDetailPage';
import { InvoicesPage } from '../pages/InvoicesPage';
import { AdminUsersPage } from '../pages/AdminUsersPage';
import { RolesPage } from '../pages/RolesPage';
import { StaffTasksAdminPage } from '../pages/StaffTasksAdminPage';
import { ActivityLogsPage } from '../pages/ActivityLogsPage';
import { NotificationsPage } from '../pages/NotificationsPage';
import { WebsiteSettingsPage } from '../pages/WebsiteSettingsPage';

// Phase 2 Customer Storefront Pages
import { HomePage } from '../pages/store/HomePage';
import { CatalogPage } from '../pages/store/CatalogPage';
import { BrandsDirectoryPage } from '../pages/store/BrandsDirectoryPage';
import { ProductDetailPage } from '../pages/store/ProductDetailPage';
import {
  CustomerLoginPage,
  CustomerRegisterPage,
  ForgotPasswordPage,
} from '../pages/store/CustomerAuthPages';
import { WishlistPage } from '../pages/store/WishlistPage';
import { CartPage } from '../pages/store/CartPage';
import { CheckoutPage } from '../pages/store/CheckoutPage';
import { OrderSuccessPage } from '../pages/store/OrderSuccessPage';
import { AccountPage } from '../pages/store/AccountPage';
import { AddressesPage } from '../pages/store/AddressesPage';
import { CustomerOrdersPage } from '../pages/store/CustomerOrdersPage';
import {
  ContactPage,
  PrivacyPolicyPage,
  ReturnPolicyPage,
  ShippingPolicyPage,
  TermsPage,
} from '../pages/store/PolicyPages';

// Phase 3 Staff Panel Pages
import { StaffLoginPage } from '../pages/staff/StaffLoginPage';
import { StaffDashboardPage } from '../pages/staff/StaffDashboardPage';
import { StaffOrdersPage } from '../pages/staff/StaffOrdersPage';
import { StaffProductsPage } from '../pages/staff/StaffProductsPage';
import { StaffSupportPage } from '../pages/staff/StaffSupportPage';
import { StaffDeliveriesPage } from '../pages/staff/StaffDeliveriesPage';
import { StaffTasksPage } from '../pages/staff/StaffTasksPage';
import { StaffReportsPage } from '../pages/staff/StaffReportsPage';
import { StaffActivityPage } from '../pages/staff/StaffActivityPage';
import { StaffProfilePage } from '../pages/staff/StaffProfilePage';
import { AuthCallbackPage } from '../pages/AuthCallbackPage';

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

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
