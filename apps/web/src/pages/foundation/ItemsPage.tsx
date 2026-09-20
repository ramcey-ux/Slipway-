import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ColumnDef } from '@tanstack/react-table';
import { api } from '../../lib/api';
import { useAuthStore } from '../../lib/auth-store';
import { useToastStore } from '../../lib/toast-store';
import { PERMISSIONS } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { FieldWrapper, Input } from '../../components/ui/Field';

interface Item {
  id: string;
  item_code: string;
  name: string;
  uom: string;
  retail_price: string;
  wholesale_price: string;
}

const schema = z.object({
  itemCode: z.string().min(1),
  name: z.string().min(1),
  uom: z.string().min(1).default('EA'),
  retailPrice: z.coerce.number().min(0),
  wholesalePrice: z.coerce.number().min(0),
});
type FormValues = z.infer<typeof schema>;

const columns: ColumnDef<Item>[] = [
  { header: 'Code', accessorKey: 'item_code' },
  { header: 'Name', accessorKey: 'name' },
  { header: 'UOM', accessorKey: 'uom' },
  { header: 'Retail Price', accessorKey: 'retail_price' },
  { header: 'Wholesale Price', accessorKey: 'wholesale_price' },
];

export function ItemsPage() {
  const can = useAuthStore((s) => s.can);
  const push = useToastStore((s) => s.push);
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['items'],
    queryFn: async () => (await api.get('/items', { params: { pageSize: 100 } })).data.data as Item[],
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { uom: 'EA' },
  });

  const createMutation = useMutation({
    mutationFn: async (values: FormValues) => api.post('/items', values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['items'] });
      push('Item created');
      reset({ uom: 'EA' });
      setShowForm(false);
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  return (
    <div>
      <PageHeader
        title="Items"
        description="Placeholder item master (stands in for the real Phase 5 module)"
        actions={
          can(PERMISSIONS.ITEMS_MANAGE) && (
            <Button onClick={() => setShowForm((s) => !s)}>{showForm ? 'Cancel' : 'New Item'}</Button>
          )
        }
      />

      {showForm && (
        <form
          onSubmit={handleSubmit((v) => createMutation.mutate(v))}
          className="mb-6 grid grid-cols-2 gap-4 rounded-lg border border-gray-200 bg-white p-4"
        >
          <FieldWrapper label="Item Code" error={errors.itemCode?.message}>
            <Input {...register('itemCode')} />
          </FieldWrapper>
          <FieldWrapper label="Name" error={errors.name?.message}>
            <Input {...register('name')} />
          </FieldWrapper>
          <FieldWrapper label="UOM" error={errors.uom?.message}>
            <Input {...register('uom')} />
          </FieldWrapper>
          <div />
          <FieldWrapper label="Retail Price" error={errors.retailPrice?.message}>
            <Input type="number" step="0.01" {...register('retailPrice')} />
          </FieldWrapper>
          <FieldWrapper label="Wholesale Price" error={errors.wholesalePrice?.message}>
            <Input type="number" step="0.01" {...register('wholesalePrice')} />
          </FieldWrapper>
          <div className="col-span-2">
            <Button type="submit" disabled={isSubmitting}>
              Save Item
            </Button>
          </div>
        </form>
      )}

      <DataTable columns={columns} data={data ?? []} isLoading={isLoading} emptyTitle="No items yet" />
    </div>
  );
}
