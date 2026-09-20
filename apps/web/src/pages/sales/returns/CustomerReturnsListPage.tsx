import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import { api } from '../../../lib/api';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable } from '../../../components/ui/DataTable';
import { Badge } from '../../../components/ui/Badge';

interface ReturnDoc {
  id: string;
  return_number: string;
  return_date: string;
  status: string;
}

export function CustomerReturnsListPage() {
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['sales', 'customer-returns'],
    queryFn: async () =>
      (await api.get('/sales/customer-returns', { params: { pageSize: 50 } })).data.data as ReturnDoc[],
  });

  const columns: ColumnDef<ReturnDoc>[] = [
    { header: 'Number', accessorKey: 'return_number' },
    { header: 'Date', accessorFn: (r) => r.return_date.slice(0, 10) },
    { header: 'Status', cell: ({ row }) => <Badge status={row.original.status} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Customer Returns"
        description="Posting a return increases physical stock back into the warehouse."
      />
      <DataTable
        columns={columns}
        data={data ?? []}
        isLoading={isLoading}
        emptyTitle="No customer returns yet"
        emptyDescription="Create a return from a delivered Sales Order."
        onRowClick={(row) => navigate(`/sales/customer-returns/${row.id}`)}
      />
    </div>
  );
}
