import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import { api } from '../../../lib/api';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable } from '../../../components/ui/DataTable';
import { Badge } from '../../../components/ui/Badge';
import { Select } from '../../../components/ui/Field';

interface SalesOrder {
  id: string;
  order_number: string;
  order_date: string;
  status: string;
  total: string;
}

const STATUSES = [
  '',
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'PARTIALLY_DELIVERED',
  'FULLY_DELIVERED',
  'CLOSED',
  'CANCELLED',
];

export function SalesOrdersListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['sales', 'orders', status],
    queryFn: async () =>
      (
        await api.get('/sales/orders', {
          params: { pageSize: 50, ...(status ? { status } : {}) },
        })
      ).data.data as SalesOrder[],
  });

  const columns: ColumnDef<SalesOrder>[] = [
    { header: 'Number', accessorKey: 'order_number' },
    { header: 'Date', accessorFn: (r) => r.order_date.slice(0, 10) },
    { header: 'Total', accessorKey: 'total' },
    { header: 'Status', cell: ({ row }) => <Badge status={row.original.status} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Sales Orders"
        description="Sales Orders are normally created by converting an accepted Quotation."
      />

      <div className="mb-4 max-w-xs">
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s || 'All statuses'}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data ?? []}
        isLoading={isLoading}
        emptyTitle="No sales orders yet"
        emptyDescription="Accept a quotation and convert it to create your first sales order."
        onRowClick={(row) => navigate(`/sales/orders/${row.id}`)}
      />
    </div>
  );
}
