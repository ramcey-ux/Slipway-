import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../../lib/api';
import { useAuthStore } from '../../../lib/auth-store';
import { useToastStore } from '../../../lib/toast-store';
import { PERMISSIONS } from '../../../lib/permissions';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { LoadingState, ErrorState } from '../../../components/ui/States';
import { FieldWrapper, Input, Select } from '../../../components/ui/Field';

export function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const can = useAuthStore((s) => s.can);
  const push = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showConvert, setShowConvert] = useState(false);
  const [warehouseId, setWarehouseId] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));

  const { data: quotation, isLoading, error } = useQuery({
    queryKey: ['sales', 'quotations', id],
    queryFn: async () => (await api.get(`/sales/quotations/${id}`)).data,
  });

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => (await api.get('/warehouses')).data,
    enabled: showConvert,
  });

  function action(path: string, successMessage: string) {
    return async () => {
      try {
        await api.post(`/sales/quotations/${id}/${path}`);
        queryClient.invalidateQueries({ queryKey: ['sales', 'quotations', id] });
        push(successMessage);
      } catch (err) {
        push((err as Error).message, 'error');
      }
    };
  }

  const convertMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/sales/quotations/${id}/convert-to-sales-order`, {
          warehouseId,
          orderDate,
        })
      ).data,
    onSuccess: (order) => {
      push('Converted to Sales Order');
      navigate(`/sales/orders/${order.id}`);
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  if (isLoading) return <LoadingState />;
  if (error || !quotation) return <ErrorState message={(error as Error)?.message ?? 'Not found'} />;

  return (
    <div>
      <PageHeader
        title={quotation.quotation_number}
        description={`Quotation dated ${quotation.quotation_date.slice(0, 10)}`}
        actions={
          <div className="flex gap-2">
            {quotation.status === 'DRAFT' && can(PERMISSIONS.QUOTATIONS_SUBMIT) && (
              <Button onClick={action('submit', 'Quotation submitted')}>Submit</Button>
            )}
            {quotation.status === 'SENT' && can(PERMISSIONS.QUOTATIONS_ACCEPT) && (
              <Button onClick={action('accept', 'Quotation accepted')}>Accept</Button>
            )}
            {quotation.status === 'SENT' && can(PERMISSIONS.QUOTATIONS_REJECT) && (
              <Button variant="secondary" onClick={action('reject', 'Quotation rejected')}>
                Reject
              </Button>
            )}
            {['DRAFT', 'SENT'].includes(quotation.status) && can(PERMISSIONS.QUOTATIONS_CANCEL) && (
              <Button variant="danger" onClick={action('cancel', 'Quotation cancelled')}>
                Cancel
              </Button>
            )}
            {quotation.status === 'ACCEPTED' && can(PERMISSIONS.QUOTATIONS_CONVERT) && (
              <Button onClick={() => setShowConvert((s) => !s)}>
                {showConvert ? 'Close' : 'Convert to Sales Order'}
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 flex items-center gap-3">
        <Badge status={quotation.status} />
        <span className="text-sm text-gray-500">Total: {quotation.total} {quotation.currency}</span>
      </div>

      {showConvert && (
        <div className="mb-6 grid grid-cols-3 gap-4 rounded-lg border border-gray-200 bg-white p-4">
          <FieldWrapper label="Delivery Warehouse">
            <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              <option value="">Select warehouse</option>
              {warehouses?.map((w: any) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </Select>
          </FieldWrapper>
          <FieldWrapper label="Order Date">
            <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
          </FieldWrapper>
          <div className="flex items-end">
            <Button
              disabled={!warehouseId || convertMutation.isPending}
              onClick={() => convertMutation.mutate()}
            >
              Confirm Conversion
            </Button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Item</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Qty</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Unit Price</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Discount</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Tax</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {quotation.lines.map((line: any) => (
              <tr key={line.id}>
                <td className="px-4 py-2">
                  {line.item_code_snapshot} — {line.item_name_snapshot}
                </td>
                <td className="px-4 py-2">{line.quantity} {line.uom}</td>
                <td className="px-4 py-2">{line.unit_price}</td>
                <td className="px-4 py-2">{line.discount_amount}</td>
                <td className="px-4 py-2">{line.tax_amount}</td>
                <td className="px-4 py-2 font-medium">{line.line_total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
