import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { useAuthStore } from '../../lib/auth-store';
import { api } from '../../lib/api';
import { useQueryClient } from '@tanstack/react-query';

const NAV_SECTIONS = [
  {
    title: 'Sales',
    items: [
      { to: '/sales/dashboard', label: 'Dashboard' },
      { to: '/sales/quotations', label: 'Quotations' },
      { to: '/sales/orders', label: 'Sales Orders' },
      { to: '/sales/deliveries', label: 'Deliveries' },
      { to: '/sales/customer-returns', label: 'Customer Returns' },
      { to: '/sales/invoices', label: 'Sales Invoices' },
    ],
  },
  {
    title: 'Foundation',
    items: [
      { to: '/customers', label: 'Customers' },
      { to: '/items', label: 'Items' },
      { to: '/warehouses', label: 'Warehouses' },
    ],
  },
];

export function AppShell() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleLogout() {
    await api.post('/auth/logout');
    queryClient.clear();
    navigate('/login');
  }

  return (
    <div className="flex h-full min-h-screen">
      <aside className="flex w-64 flex-shrink-0 flex-col border-r border-gray-200 bg-white">
        <div className="border-b border-gray-200 px-4 py-4">
          <p className="text-sm font-semibold text-gray-900">Slipways ERP</p>
          <p className="text-xs text-gray-500">Phase 7 — Sales</p>
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title}>
              <p className="px-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                {section.title}
              </p>
              <div className="mt-1 space-y-0.5">
                {section.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      clsx(
                        'block rounded-md px-2 py-1.5 text-sm font-medium',
                        isActive
                          ? 'bg-brand-50 text-brand-700'
                          : 'text-gray-600 hover:bg-gray-50',
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-gray-200 px-4 py-3">
          <p className="truncate text-sm font-medium text-gray-800">{user?.fullName}</p>
          <p className="truncate text-xs text-gray-500">{user?.email}</p>
          <button
            onClick={handleLogout}
            className="mt-2 text-xs font-medium text-brand-600 hover:underline"
          >
            Log out
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
