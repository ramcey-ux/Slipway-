import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import { api } from '../../../lib/api';
import { useAuthStore } from '../../../lib/auth-store';
import { PERMISSIONS } from '../../../lib/permissions';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { DataTable } from '../../../components/ui/DataTable';
import { Badge } from '../../../components/ui/Badge';
import { Select } from '../../../components/ui/Field';

interface Quotation {
  id: string;
  quotation_number: string;
  customer_id: string;
  quotation_date: string;
  status: string;
  total: string;
}

const STATUSES = ['', 'DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'CLOSED'];

export function QuotationsListPage() {
  const can = useAuthStore((s) => s.can);
  const navigate = useNavigate();
  const [status, setStatus] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['sales', 'quotations', status],
    queryFn: async () =>
      (
        await api.get('/sales/quotations', {
          params: { pageSize: 50, ...(status ? { status } : {}) },
        })
      ).data.data as Quotation[],
  });

  const columns: ColumnDef<Quotation>[] = [
    { header: 'Number', accessorKey: 'quotation_number' },
    { header: 'Date', accessorFn: (r) => r.quotation_date.slice(0, 10) },
    { header: 'Total', accessorKey: 'total' },
    { header: 'Status', cell: ({ row }) => <Badge status={row.original.status} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Quotations"
        description="Proposed sales to a customer"
        actions={
          can(PERMISSIONS.QUOTATIONS_CREATE) && (
            <Button onClick={() => navigate('/sales/quotations/new')}>New Quotation</Button>
          )
        }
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
        emptyTitle="No quotations yet"
        emptyDescription="Create your first quotation to get started."
        onRowClick={(row) => navigate(`/sales/quotations/${row.id}`)}
      />
    </div>
  );
}
