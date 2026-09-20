import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../../../lib/api';
import { useAuthStore } from '../../../lib/auth-store';
import { useToastStore } from '../../../lib/toast-store';
import { PERMISSIONS } from '../../../lib/permissions';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { LoadingState, ErrorState } from '../../../components/ui/States';

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const can = useAuthStore((s) => s.can);
  const push = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const { data: invoice, isLoading, error } = useQuery({
    queryKey: ['sales', 'invoices', id],
    queryFn: async () => (await api.get(`/sales/invoices/${id}`)).data,
  });

  function action(path: string, successMessage: string) {
    return async () => {
      try {
        await api.post(`/sales/invoices/${id}/${path}`);
        queryClient.invalidateQueries({ queryKey: ['sales', 'invoices', id] });
        push(successMessage);
      } catch (err) {
        push((err as Error).message, 'error');
      }
    };
  }

  if (isLoading) return <LoadingState />;
  if (error || !invoice) return <ErrorState message={(error as Error)?.message ?? 'Not found'} />;

  return (
    <div>
      <PageHeader
        title={invoice.invoice_number}
        description={`Invoiced ${invoice.invoice_date.slice(0, 10)}${invoice.due_date ? ` · Due ${invoice.due_date.slice(0, 10)}` : ''}`}
        actions={
          <div className="flex gap-2">
            {invoice.status === 'DRAFT' && can(PERMISSIONS.INVOICES_SUBMIT) && (
              <Button onClick={action('submit', 'Invoice submitted')}>Submit</Button>
            )}
            {invoice.status === 'SUBMITTED' && can(PERMISSIONS.INVOICES_POST) && (
              <Button onClick={action('post', 'Invoice posted')}>Post</Button>
            )}
            {['DRAFT', 'SUBMITTED'].includes(invoice.status) && can(PERMISSIONS.INVOICES_CANCEL) && (
              <Button variant="danger" onClick={action('cancel', 'Invoice cancelled')}>
                Cancel
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 flex items-center gap-3">
        <Badge status={invoice.status} />
        <span className="text-sm text-gray-500">
          Total: {invoice.total} {invoice.currency}
        </span>
        {invoice.sales_order_id && (
          <span className="text-sm text-gray-400">Linked to Sales Order</span>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Item</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Qty</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Unit Price</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {invoice.lines.map((line: any) => (
              <tr key={line.id}>
                <td className="px-4 py-2">
                  {line.item_code_snapshot} — {line.item_name_snapshot}
                </td>
                <td className="px-4 py-2">{line.quantity} {line.uom}</td>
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
