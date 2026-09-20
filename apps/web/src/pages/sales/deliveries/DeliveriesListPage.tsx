import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import { api } from '../../../lib/api';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable } from '../../../components/ui/DataTable';
import { Badge } from '../../../components/ui/Badge';

interface Delivery {
  id: string;
  delivery_number: string;
  delivery_date: string;
  status: string;
}

export function DeliveriesListPage() {
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['sales', 'deliveries'],
    queryFn: async () => (await api.get('/sales/deliveries', { params: { pageSize: 50 } })).data.data as Delivery[],
  });

  const columns: ColumnDef<Delivery>[] = [
    { header: 'Number', accessorKey: 'delivery_number' },
    { header: 'Date', accessorFn: (r) => r.delivery_date.slice(0, 10) },
    { header: 'Status', cell: ({ row }) => <Badge status={row.original.status} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Deliveries"
        description="Delivery Notes / Sales Issues. Posting a delivery reduces physical stock."
      />
      <DataTable
        columns={columns}
        data={data ?? []}
        isLoading={isLoading}
        emptyTitle="No deliveries yet"
        emptyDescription="Create a delivery from an approved Sales Order."
        onRowClick={(row) => navigate(`/sales/deliveries/${row.id}`)}
      />
    </div>
  );
}
