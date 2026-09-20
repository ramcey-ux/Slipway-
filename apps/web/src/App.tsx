import { Navigate, Route, Routes } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { Toaster } from './components/ui/Toaster';
import { DashboardPage } from './pages/sales/DashboardPage';
import { QuotationsListPage } from './pages/sales/quotations/QuotationsListPage';
import { QuotationCreatePage } from './pages/sales/quotations/QuotationCreatePage';
import { QuotationDetailPage } from './pages/sales/quotations/QuotationDetailPage';
import { SalesOrdersListPage } from './pages/sales/orders/SalesOrdersListPage';
import { SalesOrderDetailPage } from './pages/sales/orders/SalesOrderDetailPage';
import { DeliveriesListPage } from './pages/sales/deliveries/DeliveriesListPage';
import { DeliveryCreatePage } from './pages/sales/deliveries/DeliveryCreatePage';
import { DeliveryDetailPage } from './pages/sales/deliveries/DeliveryDetailPage';
import { CustomerReturnsListPage } from './pages/sales/returns/CustomerReturnsListPage';
import { CustomerReturnCreatePage } from './pages/sales/returns/CustomerReturnCreatePage';
import { CustomerReturnDetailPage } from './pages/sales/returns/CustomerReturnDetailPage';
import { InvoicesListPage } from './pages/sales/invoices/InvoicesListPage';
import { InvoiceCreatePage } from './pages/sales/invoices/InvoiceCreatePage';
import { InvoiceDetailPage } from './pages/sales/invoices/InvoiceDetailPage';
import { CustomersPage } from './pages/foundation/CustomersPage';
import { ItemsPage } from './pages/foundation/ItemsPage';
import { WarehousesPage } from './pages/foundation/WarehousesPage';

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Navigate to="/sales/dashboard" replace />} />

          <Route path="/sales/dashboard" element={<DashboardPage />} />

          <Route path="/sales/quotations" element={<QuotationsListPage />} />
          <Route path="/sales/quotations/new" element={<QuotationCreatePage />} />
          <Route path="/sales/quotations/:id" element={<QuotationDetailPage />} />

          <Route path="/sales/orders" element={<SalesOrdersListPage />} />
          <Route path="/sales/orders/:id" element={<SalesOrderDetailPage />} />

          <Route path="/sales/deliveries" element={<DeliveriesListPage />} />
          <Route path="/sales/deliveries/new" element={<DeliveryCreatePage />} />
          <Route path="/sales/deliveries/:id" element={<DeliveryDetailPage />} />

          <Route path="/sales/customer-returns" element={<CustomerReturnsListPage />} />
          <Route path="/sales/customer-returns/new" element={<CustomerReturnCreatePage />} />
          <Route path="/sales/customer-returns/:id" element={<CustomerReturnDetailPage />} />

          <Route path="/sales/invoices" element={<InvoicesListPage />} />
          <Route path="/sales/invoices/new" element={<InvoiceCreatePage />} />
          <Route path="/sales/invoices/:id" element={<InvoiceDetailPage />} />

          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/items" element={<ItemsPage />} />
          <Route path="/warehouses" element={<WarehousesPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </>
  );
}
