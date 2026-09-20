import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { LoadingState, ErrorState } from '../../components/ui/States';

interface Summary {
  quotationsPending: number;
  quotationsAccepted: number;
  openOrders: number;
  partiallyDeliveredOrders: number;
  ordersAwaitingDelivery: number;
  deliveriesLast30Days: number;
  invoicesAwaitingAction: number;
  customerReturns: number;
  openOrdersValue: string;
}

function StatTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
    </div>
  );
}

export function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['sales', 'dashboard'],
    queryFn: async () => (await api.get<Summary>('/sales/dashboard/summary')).data,
  });

  return (
    <div>
      <PageHeader title="Sales Dashboard" description="Live snapshot of the Sales pipeline" />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={(error as Error).message} />}
      {data && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <StatTile label="Quotations Pending" value={data.quotationsPending} />
          <StatTile label="Quotations Accepted" value={data.quotationsAccepted} />
          <StatTile label="Open Orders" value={data.openOrders} />
          <StatTile label="Awaiting Delivery" value={data.ordersAwaitingDelivery} />
          <StatTile label="Partially Delivered" value={data.partiallyDeliveredOrders} />
          <StatTile label="Deliveries (30d)" value={data.deliveriesLast30Days} />
          <StatTile label="Invoices Awaiting Action" value={data.invoicesAwaitingAction} />
          <StatTile label="Customer Returns" value={data.customerReturns} />
          <StatTile label="Open Orders Value" value={`KES ${data.openOrdersValue}`} />
        </div>
      )}
    </div>
  );
}
