import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import { api } from '../../../lib/api';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable } from '../../../components/ui/DataTable';
import { Badge } from '../../../components/ui/Badge';

interface Invoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total: string;
  status: string;
}

export function InvoicesListPage() {
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['sales', 'invoices'],
    queryFn: async () => (await api.get('/sales/invoices', { params: { pageSize: 50 } })).data.data as Invoice[],
  });

  const columns: ColumnDef<Invoice>[] = [
    { header: 'Number', accessorKey: 'invoice_number' },
    { header: 'Date', accessorFn: (r) => r.invoice_date.slice(0, 10) },
    { header: 'Total', accessorKey: 'total' },
    { header: 'Status', cell: ({ row }) => <Badge status={row.original.status} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Sales Invoices"
        description="Sales-side billing document. Full Accounts Receivable is a later phase."
      />
      <DataTable
        columns={columns}
        data={data ?? []}
        isLoading={isLoading}
        emptyTitle="No sales invoices yet"
        onRowClick={(row) => navigate(`/sales/invoices/${row.id}`)}
      />
    </div>
  );
}
