import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '../../lib/api';
import { useAuthStore } from '../../lib/auth-store';
import { useToastStore } from '../../lib/toast-store';
import { PERMISSIONS } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { FieldWrapper, Input } from '../../components/ui/Field';

interface Warehouse {
  id: string;
  code: string;
  name: string;
}

interface Location {
  id: string;
  code: string;
  name: string;
}

const whSchema = z.object({ code: z.string().min(1), name: z.string().min(1) });
const locSchema = z.object({ code: z.string().min(1), name: z.string().min(1) });
type WhForm = z.infer<typeof whSchema>;
type LocForm = z.infer<typeof locSchema>;

function LocationsPanel({ warehouseId }: { warehouseId: string }) {
  const can = useAuthStore((s) => s.can);
  const push = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['warehouses', warehouseId, 'locations'],
    queryFn: async () => (await api.get(`/warehouses/${warehouseId}/locations`)).data as Location[],
  });

  const { register, handleSubmit, reset } = useForm<LocForm>({ resolver: zodResolver(locSchema) });

  const createLocation = useMutation({
    mutationFn: async (values: LocForm) => api.post(`/warehouses/${warehouseId}/locations`, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouses', warehouseId, 'locations'] });
      push('Location added');
      reset();
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  return (
    <div className="mt-2 rounded-md bg-gray-50 p-3">
      <p className="mb-2 text-xs font-semibold uppercase text-gray-500">Locations</p>
      <ul className="mb-2 space-y-1 text-sm text-gray-700">
        {data?.map((loc) => (
          <li key={loc.id}>
            {loc.code} — {loc.name}
          </li>
        ))}
        {data?.length === 0 && <li className="text-gray-400">No locations yet</li>}
      </ul>
      {can(PERMISSIONS.WAREHOUSES_MANAGE) && (
        <form
          onSubmit={handleSubmit((v) => createLocation.mutate(v))}
          className="flex items-end gap-2"
        >
          <Input placeholder="Code (e.g. A-01)" className="w-32" {...register('code')} />
          <Input placeholder="Name" className="w-48" {...register('name')} />
          <Button type="submit" variant="secondary">
            Add
          </Button>
        </form>
      )}
    </div>
  );
}

export function WarehousesPage() {
  const can = useAuthStore((s) => s.can);
  const push = useToastStore((s) => s.push);
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => (await api.get('/warehouses')).data as Warehouse[],
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<WhForm>({
    resolver: zodResolver(whSchema),
  });

  const createMutation = useMutation({
    mutationFn: async (values: WhForm) => api.post('/warehouses', values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      push('Warehouse created');
      reset();
      setShowForm(false);
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  return (
    <div>
      <PageHeader
        title="Warehouses"
        description="Placeholder warehouse/location hierarchy (stands in for the real Phase 5 module)"
        actions={
          can(PERMISSIONS.WAREHOUSES_MANAGE) && (
            <Button onClick={() => setShowForm((s) => !s)}>
              {showForm ? 'Cancel' : 'New Warehouse'}
            </Button>
          )
        }
      />

      {showForm && (
        <form
          onSubmit={handleSubmit((v) => createMutation.mutate(v))}
          className="mb-6 grid grid-cols-2 gap-4 rounded-lg border border-gray-200 bg-white p-4"
        >
          <FieldWrapper label="Code" error={errors.code?.message}>
            <Input {...register('code')} />
          </FieldWrapper>
          <FieldWrapper label="Name" error={errors.name?.message}>
            <Input {...register('name')} />
          </FieldWrapper>
          <div className="col-span-2">
            <Button type="submit" disabled={isSubmitting}>
              Save Warehouse
            </Button>
          </div>
        </form>
      )}

      {isLoading && <p className="text-sm text-gray-500">Loading...</p>}
      <div className="space-y-3">
        {data?.map((wh) => (
          <div key={wh.id} className="rounded-lg border border-gray-200 bg-white p-4">
            <button
              className="flex w-full items-center justify-between text-left"
              onClick={() => setExpanded(expanded === wh.id ? null : wh.id)}
            >
              <span className="font-medium text-gray-900">
                {wh.code} — {wh.name}
              </span>
              <span className="text-xs text-gray-400">
                {expanded === wh.id ? 'Hide locations' : 'Show locations'}
              </span>
            </button>
            {expanded === wh.id && <LocationsPanel warehouseId={wh.id} />}
          </div>
        ))}
        {data?.length === 0 && !isLoading && (
          <p className="text-sm text-gray-500">No warehouses yet.</p>
        )}
      </div>
    </div>
  );
}
