import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../../lib/api';
import { useAuthStore } from '../../../lib/auth-store';
import { useToastStore } from '../../../lib/toast-store';
import { PERMISSIONS } from '../../../lib/permissions';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { LoadingState, ErrorState } from '../../../components/ui/States';

export function SalesOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const can = useAuthStore((s) => s.can);
  const push = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: order, isLoading, error } = useQuery({
    queryKey: ['sales', 'orders', id],
    queryFn: async () => (await api.get(`/sales/orders/${id}`)).data,
  });

  function action(path: string, successMessage: string) {
    return async () => {
      try {
        await api.post(`/sales/orders/${id}/${path}`);
        queryClient.invalidateQueries({ queryKey: ['sales', 'orders', id] });
        push(successMessage);
      } catch (err) {
        push((err as Error).message, 'error');
      }
    };
  }

  if (isLoading) return <LoadingState />;
  if (error || !order) return <ErrorState message={(error as Error)?.message ?? 'Not found'} />;

  const canDeliver = ['APPROVED', 'PARTIALLY_DELIVERED'].includes(order.status);

  return (
    <div>
      <PageHeader
        title={order.order_number}
        description={`Ordered ${order.order_date.slice(0, 10)}${order.quotation_id ? ' · from Quotation' : ''}`}
        actions={
          <div className="flex gap-2">
            {order.status === 'DRAFT' && can(PERMISSIONS.ORDERS_SUBMIT) && (
              <Button onClick={action('submit', 'Order submitted')}>Submit</Button>
            )}
            {order.status === 'SUBMITTED' && can(PERMISSIONS.ORDERS_APPROVE) && (
              <Button onClick={action('approve', 'Order approved')}>Approve</Button>
            )}
            {canDeliver && can(PERMISSIONS.DELIVERIES_CREATE) && (
              <Button onClick={() => navigate(`/sales/deliveries/new?salesOrderId=${order.id}`)}>
                Create Delivery
              </Button>
            )}
            {['PARTIALLY_DELIVERED', 'FULLY_DELIVERED', 'CLOSED'].includes(order.status) &&
              can(PERMISSIONS.RETURNS_CREATE) && (
                <Button
                  variant="secondary"
                  onClick={() => navigate(`/sales/customer-returns/new?salesOrderId=${order.id}`)}
                >
                  Create Return
                </Button>
              )}
            {can(PERMISSIONS.INVOICES_CREATE) && (
              <Button
                variant="secondary"
                onClick={() => navigate(`/sales/invoices/new?salesOrderId=${order.id}`)}
              >
                Create Invoice
              </Button>
            )}
            {['DRAFT', 'SUBMITTED', 'APPROVED'].includes(order.status) &&
              can(PERMISSIONS.ORDERS_CANCEL) && (
                <Button variant="danger" onClick={action('cancel', 'Order cancelled')}>
                  Cancel
                </Button>
              )}
            {['APPROVED', 'PARTIALLY_DELIVERED', 'FULLY_DELIVERED'].includes(order.status) &&
              can(PERMISSIONS.ORDERS_CLOSE) && (
                <Button variant="secondary" onClick={action('close', 'Order closed')}>
                  Close
                </Button>
              )}
          </div>
        }
      />

      <div className="mb-6 flex items-center gap-3">
        <Badge status={order.status} />
        <span className="text-sm text-gray-500">
          Total: {order.total} {order.currency}
        </span>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Item</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Ordered</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Delivered</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Outstanding</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Returned</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Unit Price</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {order.lines.map((line: any) => (
              <tr key={line.id}>
                <td className="px-4 py-2">
                  {line.item_code_snapshot} — {line.item_name_snapshot}
                </td>
                <td className="px-4 py-2">{line.quantity} {line.uom}</td>
                <td className="px-4 py-2">{line.delivered_quantity}</td>
                <td className="px-4 py-2">
                  {(Number(line.quantity) - Number(line.delivered_quantity)).toFixed(3)}
                </td>
                <td className="px-4 py-2">{line.returned_quantity}</td>
                <td className="px-4 py-2">{line.unit_price}</td>
                <td className="px-4 py-2 font-medium">{line.line_total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
