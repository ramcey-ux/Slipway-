import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../../lib/api';
import { useToastStore } from '../../../lib/toast-store';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { FieldWrapper, Input, Select } from '../../../components/ui/Field';
import { LoadingState } from '../../../components/ui/States';

interface LineDraft {
  salesOrderLineId: string;
  itemLabel: string;
  ordered: number;
  delivered: number;
  outstanding: number;
  available: number;
  quantity: string;
  locationId: string;
}

export function DeliveryCreatePage() {
  const [params] = useSearchParams();
  const salesOrderId = params.get('salesOrderId') ?? '';
  const navigate = useNavigate();
  const push = useToastStore((s) => s.push);

  const [warehouseId, setWarehouseId] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [lines, setLines] = useState<LineDraft[]>([]);

  const { data: order, isLoading } = useQuery({
    queryKey: ['sales', 'orders', salesOrderId],
    queryFn: async () => (await api.get(`/sales/orders/${salesOrderId}`)).data,
    enabled: !!salesOrderId,
  });

  const { data: locations } = useQuery({
    queryKey: ['warehouses', warehouseId, 'locations'],
    queryFn: async () => (await api.get(`/warehouses/${warehouseId}/locations`)).data,
    enabled: !!warehouseId,
  });

  useEffect(() => {
    if (!order) return;
    setWarehouseId(order.warehouse_id);
  }, [order]);

  useEffect(() => {
    if (!order) return;
    let cancelled = false;
    (async () => {
      const draftLines: LineDraft[] = [];
      for (const line of order.lines) {
        const outstanding = Number(line.quantity) - Number(line.delivered_quantity);
        if (outstanding <= 0) continue;
        const stockRes = await api.get(`/items/${line.item_id}/stock`);
        const available = stockRes.data
          .filter((s: any) => s.warehouse_id === order.warehouse_id)
          .reduce((sum: number, s: any) => sum + Number(s.quantity), 0);
        draftLines.push({
          salesOrderLineId: line.id,
          itemLabel: `${line.item_code_snapshot} — ${line.item_name_snapshot}`,
          ordered: Number(line.quantity),
          delivered: Number(line.delivered_quantity),
          outstanding,
          available,
          quantity: '',
          locationId: '',
        });
      }
      if (!cancelled) setLines(draftLines);
    })();
    return () => {
      cancelled = true;
    };
  }, [order]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        salesOrderId,
        deliveryDate,
        warehouseId,
        lines: lines
          .filter((l) => Number(l.quantity) > 0)
          .map((l) => ({
            salesOrderLineId: l.salesOrderLineId,
            quantity: Number(l.quantity),
            locationId: l.locationId || undefined,
          })),
      };
      return (await api.post('/sales/deliveries', payload)).data;
    },
    onSuccess: (delivery) => {
      push('Delivery created (draft)');
      navigate(`/sales/deliveries/${delivery.id}`);
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  const hasAnyQuantity = useMemo(() => lines.some((l) => Number(l.quantity) > 0), [lines]);

  if (!salesOrderId) {
    return (
      <div>
        <PageHeader title="New Delivery" />
        <p className="text-sm text-gray-600">
          Open a Sales Order and use "Create Delivery" there — a delivery must be created against a
          specific order.
        </p>
      </div>
    );
  }

  if (isLoading || !order) return <LoadingState />;

  return (
    <div>
      <PageHeader
        title={`New Delivery for ${order.order_number}`}
        description="Only the outstanding (ordered minus already delivered) quantity can be delivered."
      />

      <div className="mb-6 grid grid-cols-2 gap-4 rounded-lg border border-gray-200 bg-white p-4">
        <FieldWrapper label="Warehouse">
          <Input value={order.warehouse_id === warehouseId ? 'Order warehouse' : warehouseId} disabled />
        </FieldWrapper>
        <FieldWrapper label="Delivery Date">
          <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
        </FieldWrapper>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Item</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Ordered</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Previously Delivered</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Outstanding</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Available Stock</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Deliver Now</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Location</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {lines.map((line, idx) => (
              <tr key={line.salesOrderLineId}>
                <td className="px-4 py-2">{line.itemLabel}</td>
                <td className="px-4 py-2">{line.ordered}</td>
                <td className="px-4 py-2">{line.delivered}</td>
                <td className="px-4 py-2 font-medium">{line.outstanding}</td>
                <td className="px-4 py-2">{line.available}</td>
                <td className="px-4 py-2">
                  <Input
                    type="number"
                    step="0.001"
                    className="w-24"
                    max={line.outstanding}
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                      )
                    }
                  />
                </td>
                <td className="px-4 py-2">
                  <Select
                    className="w-40"
                    value={line.locationId}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, locationId: e.target.value } : l)),
                      )
                    }
                  >
                    <option value="">Default</option>
                    {locations?.map((loc: any) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.code}
                      </option>
                    ))}
                  </Select>
                </td>
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-gray-500">
                  This order has no outstanding quantity left to deliver.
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
          Create Delivery (Draft)
        </Button>
        <Button variant="secondary" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
