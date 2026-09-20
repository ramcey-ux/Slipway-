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

export function CustomerReturnDetailPage() {
  const { id } = useParams<{ id: string }>();
  const can = useAuthStore((s) => s.can);
  const push = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const { data: ret, isLoading, error } = useQuery({
    queryKey: ['sales', 'customer-returns', id],
    queryFn: async () => (await api.get(`/sales/customer-returns/${id}`)).data,
  });

  function action(path: string, successMessage: string) {
    return async () => {
      try {
        await api.post(`/sales/customer-returns/${id}/${path}`);
        queryClient.invalidateQueries({ queryKey: ['sales', 'customer-returns', id] });
        queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] });
        push(successMessage);
      } catch (err) {
        push((err as Error).message, 'error');
      }
    };
  }

  if (isLoading) return <LoadingState />;
  if (error || !ret) return <ErrorState message={(error as Error)?.message ?? 'Not found'} />;

  return (
    <div>
      <PageHeader
        title={ret.return_number}
        description={`Return dated ${ret.return_date.slice(0, 10)}${ret.reason ? ` · ${ret.reason}` : ''}`}
        actions={
          <div className="flex gap-2">
            {ret.status === 'DRAFT' && can(PERMISSIONS.RETURNS_SUBMIT) && (
              <Button onClick={action('submit', 'Return submitted')}>Submit</Button>
            )}
            {['DRAFT', 'SUBMITTED'].includes(ret.status) && can(PERMISSIONS.RETURNS_POST) && (
              <Button onClick={action('post', 'Return posted — stock updated')}>
                Post (Increase Stock)
              </Button>
            )}
            {['DRAFT', 'SUBMITTED'].includes(ret.status) && can(PERMISSIONS.RETURNS_CANCEL) && (
              <Button variant="danger" onClick={action('cancel', 'Return cancelled')}>
                Cancel
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 flex items-center gap-3">
        <Badge status={ret.status} />
        {ret.posted_at && (
          <span className="text-sm text-gray-500">Posted {ret.posted_at.slice(0, 19).replace('T', ' ')}</span>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Item</th>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Quantity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {ret.lines.map((line: any) => (
              <tr key={line.id}>
                <td className="px-4 py-2">
                  {line.item_code_snapshot} — {line.item_name_snapshot}
                </td>
                <td className="px-4 py-2">{line.quantity} {line.uom}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
