import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../../lib/api';
import { useToastStore } from '../../../lib/toast-store';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { FieldWrapper, Input } from '../../../components/ui/Field';
import { LoadingState } from '../../../components/ui/States';

interface LineDraft {
  salesOrderLineId: string;
  itemLabel: string;
  delivered: number;
  returned: number;
  eligible: number;
  quantity: string;
}

export function CustomerReturnCreatePage() {
  const [params] = useSearchParams();
  const salesOrderId = params.get('salesOrderId') ?? '';
  const navigate = useNavigate();
  const push = useToastStore((s) => s.push);

  const [returnDate, setReturnDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([]);

  const { data: order, isLoading } = useQuery({
    queryKey: ['sales', 'orders', salesOrderId],
    queryFn: async () => (await api.get(`/sales/orders/${salesOrderId}`)).data,
    enabled: !!salesOrderId,
  });

  useEffect(() => {
    if (!order) return;
    const draftLines: LineDraft[] = order.lines
      .map((line: any) => {
        const eligible = Number(line.delivered_quantity) - Number(line.returned_quantity);
        return {
          salesOrderLineId: line.id,
          itemLabel: `${line.item_code_snapshot} — ${line.item_name_snapshot}`,
          delivered: Number(line.delivered_quantity),
          returned: Number(line.returned_quantity),
          eligible,
          quantity: '',
        };
      })
      .filter((l: LineDraft) => l.eligible > 0);
    setLines(draftLines);
  }, [order]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        salesOrderId,
        returnDate,
        warehouseId: order.warehouse_id,
        reason: reason || undefined,
        lines: lines
          .filter((l) => Number(l.quantity) > 0)
          .map((l) => ({ salesOrderLineId: l.salesOrderLineId, quantity: Number(l.quantity) })),
      };
      return (await api.post('/sales/customer-returns', payload)).data;
    },
    onSuccess: (ret) => {
      push('Customer return created (draft)');
      navigate(`/sales/customer-returns/${ret.id}`);
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  const hasAnyQuantity = useMemo(() => lines.some((l) => Number(l.quantity) > 0), [lines]);

  if (!salesOrderId) {
    return (
      <div>
        <PageHeader title="New Customer Return" />
        <p className="text-sm text-gray-600">
          Open a delivered Sales Order and use "Create Return" there.
        </p>
      </div>
    );
  }

  if (isLoading || !order) return <LoadingState />;

  return (
    <div>
      <PageHeader
        title={`New Customer Return for ${order.order_number}`}
        description="Only quantity that has been delivered and not already returned is eligible."
      />

      <div className="mb-6 grid grid-cols-2 gap-4 rounded-lg border border-gray-200 bg-white p-4">
        <FieldWrapper label="Return Date">
          <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
        </FieldWrapper>
        <FieldWrapper label="Reason">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional" />
        </FieldWrapper>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Item</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Delivered</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Already Returned</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Eligible</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Return Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {lines.map((line, idx) => (
              <tr key={line.salesOrderLineId}>
                <td className="px-4 py-2">{line.itemLabel}</td>
                <td className="px-4 py-2">{line.delivered}</td>
                <td className="px-4 py-2">{line.returned}</td>
                <td className="px-4 py-2 font-medium">{line.eligible}</td>
                <td className="px-4 py-2">
                  <Input
                    type="number"
                    step="0.001"
                    className="w-24"
                    max={line.eligible}
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                      )
                    }
                  />
                </td>
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                  Nothing on this order is eligible for return yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex gap-2">
        <Button
          disabled={!hasAnyQuantity || createMutation.isPending}
          onClick={() => createMutation.mutate()}
        >
          Create Return (Draft)
        </Button>
        <Button variant="secondary" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
