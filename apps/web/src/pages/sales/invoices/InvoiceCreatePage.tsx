import { useEffect, useState } from 'react';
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
  itemId: string;
  itemLabel: string;
  unitPrice: string;
  quantity: string;
}

export function InvoiceCreatePage() {
  const [params] = useSearchParams();
  const salesOrderId = params.get('salesOrderId') ?? '';
  const navigate = useNavigate();
  const push = useToastStore((s) => s.push);

  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([]);

  const { data: order, isLoading } = useQuery({
    queryKey: ['sales', 'orders', salesOrderId],
    queryFn: async () => (await api.get(`/sales/orders/${salesOrderId}`)).data,
    enabled: !!salesOrderId,
  });

  useEffect(() => {
    if (!order) return;
    setLines(
      order.lines.map((line: any) => ({
        salesOrderLineId: line.id,
        itemId: line.item_id,
        itemLabel: `${line.item_code_snapshot} — ${line.item_name_snapshot}`,
        unitPrice: line.unit_price,
        quantity: line.delivered_quantity !== '0.000' ? line.delivered_quantity : line.quantity,
      })),
    );
  }, [order]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        salesOrderId,
        invoiceDate,
        dueDate: dueDate || undefined,
        lines: lines
          .filter((l) => Number(l.quantity) > 0)
          .map((l) => ({
            salesOrderLineId: l.salesOrderLineId,
            itemId: l.itemId,
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice),
          })),
      };
      return (await api.post('/sales/invoices', payload)).data;
    },
    onSuccess: (invoice) => {
      push('Sales invoice created (draft)');
      navigate(`/sales/invoices/${invoice.id}`);
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  if (!salesOrderId) {
    return (
      <div>
        <PageHeader title="New Sales Invoice" />
        <p className="text-sm text-gray-600">
          Open a Sales Order and use "Create Invoice" there.
        </p>
      </div>
    );
  }

  if (isLoading || !order) return <LoadingState />;

  return (
    <div>
      <PageHeader
        title={`New Invoice for ${order.order_number}`}
        description="Lines default to delivered quantity; adjust as needed before saving."
      />

      <div className="mb-6 grid grid-cols-2 gap-4 rounded-lg border border-gray-200 bg-white p-4">
        <FieldWrapper label="Invoice Date">
          <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
        </FieldWrapper>
        <FieldWrapper label="Due Date">
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </FieldWrapper>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Item</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Unit Price</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Quantity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {lines.map((line, idx) => (
              <tr key={line.salesOrderLineId}>
                <td className="px-4 py-2">{line.itemLabel}</td>
                <td className="px-4 py-2">
                  <Input
                    type="number"
                    step="0.01"
                    className="w-28"
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l)),
                      )
                    }
                  />
                </td>
                <td className="px-4 py-2">
                  <Input
                    type="number"
                    step="0.001"
                    className="w-24"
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
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex gap-2">
        <Button disabled={createMutation.isPending} onClick={() => createMutation.mutate()}>
          Create Invoice (Draft)
        </Button>
        <Button variant="secondary" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
