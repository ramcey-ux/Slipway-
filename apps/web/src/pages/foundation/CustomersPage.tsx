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

interface Customer {
  id: string;
  customer_code: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
}

const schema = z.object({
  customerCode: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
  city: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const columns: ColumnDef<Customer>[] = [
  { header: 'Code', accessorKey: 'customer_code' },
  { header: 'Name', accessorKey: 'name' },
  { header: 'Email', accessorKey: 'email' },
  { header: 'Phone', accessorKey: 'phone' },
  { header: 'City', accessorKey: 'city' },
];

export function CustomersPage() {
  const can = useAuthStore((s) => s.can);
  const push = useToastStore((s) => s.push);
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => (await api.get('/customers', { params: { pageSize: 100 } })).data.data as Customer[],
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  });

  const createMutation = useMutation({
    mutationFn: async (values: FormValues) =>
      api.post('/customers', { ...values, email: values.email || undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      push('Customer created');
      reset();
      setShowForm(false);
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Placeholder customer master (stands in for the real Phase 4 module)"
        actions={
          can(PERMISSIONS.CUSTOMERS_MANAGE) && (
            <Button onClick={() => setShowForm((s) => !s)}>
              {showForm ? 'Cancel' : 'New Customer'}
            </Button>
          )
        }
      />

      {showForm && (
        <form
          onSubmit={handleSubmit((v) => createMutation.mutate(v))}
          className="mb-6 grid grid-cols-2 gap-4 rounded-lg border border-gray-200 bg-white p-4"
        >
          <FieldWrapper label="Customer Code" error={errors.customerCode?.message}>
            <Input {...register('customerCode')} />
          </FieldWrapper>
          <FieldWrapper label="Name" error={errors.name?.message}>
            <Input {...register('name')} />
          </FieldWrapper>
          <FieldWrapper label="Email" error={errors.email?.message}>
            <Input {...register('email')} />
          </FieldWrapper>
          <FieldWrapper label="Phone">
            <Input {...register('phone')} />
          </FieldWrapper>
          <FieldWrapper label="City">
            <Input {...register('city')} />
          </FieldWrapper>
          <div className="col-span-2">
            <Button type="submit" disabled={isSubmitting}>
              Save Customer
            </Button>
          </div>
        </form>
      )}

      <DataTable columns={columns} data={data ?? []} isLoading={isLoading} emptyTitle="No customers yet" />
    </div>
  );
}
