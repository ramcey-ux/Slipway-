import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../../../lib/api';
import { useToastStore } from '../../../lib/toast-store';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { FieldWrapper, Input, Select } from '../../../components/ui/Field';

const lineSchema = z.object({
  itemId: z.string().min(1, 'Required'),
  quantity: z.coerce.number().min(0.001),
  unitPrice: z.coerce.number().min(0).optional(),
  discountAmount: z.coerce.number().min(0).optional(),
  taxRate: z.coerce.number().min(0).optional(),
});

const schema = z.object({
  customerId: z.string().min(1, 'Required'),
  quotationDate: z.string().min(1, 'Required'),
  validUntil: z.string().optional(),
  currency: z.string().min(1).default('KES'),
  notes: z.string().optional(),
  lines: z.array(lineSchema).min(1, 'Add at least one line'),
});
type FormValues = z.infer<typeof schema>;

export function QuotationCreatePage() {
  const navigate = useNavigate();
  const push = useToastStore((s) => s.push);

  const { data: customers } = useQuery({
    queryKey: ['customers', 'options'],
    queryFn: async () => (await api.get('/customers', { params: { pageSize: 100 } })).data.data,
  });
  const { data: items } = useQuery({
    queryKey: ['items', 'options'],
    queryFn: async () => (await api.get('/items', { params: { pageSize: 100 } })).data.data,
  });

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      currency: 'KES',
      quotationDate: new Date().toISOString().slice(0, 10),
      lines: [{ itemId: '', quantity: 1 }],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const watchedLines = watch('lines');

  const createMutation = useMutation({
    mutationFn: async (values: FormValues) => (await api.post('/sales/quotations', values)).data,
    onSuccess: (data) => {
      push('Quotation created');
      navigate(`/sales/quotations/${data.id}`);
    },
    onError: (err) => push((err as Error).message, 'error'),
  });

  function estimatedLineTotal(index: number) {
    const line = watchedLines?.[index];
    if (!line) return '0.00';
    const item = items?.find((i: any) => i.id === line.itemId);
    const unitPrice = line.unitPrice ?? Number(item?.retail_price ?? 0);
    const gross = (line.quantity || 0) * unitPrice;
    const afterDiscount = gross - (line.discountAmount || 0);
    const tax = afterDiscount * ((line.taxRate || 0) / 100);
    return (afterDiscount + tax).toFixed(2);
  }

  return (
    <div>
      <PageHeader title="New Quotation" />
      <form
        onSubmit={handleSubmit((v) => createMutation.mutate(v))}
        className="space-y-6 rounded-lg border border-gray-200 bg-white p-6"
      >
        <div className="grid grid-cols-3 gap-4">
          <FieldWrapper label="Customer" error={errors.customerId?.message}>
            <Select {...register('customerId')}>
              <option value="">Select customer</option>
              {customers?.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.customer_code} — {c.name}
                </option>
              ))}
            </Select>
          </FieldWrapper>
          <FieldWrapper label="Quotation Date" error={errors.quotationDate?.message}>
            <Input type="date" {...register('quotationDate')} />
          </FieldWrapper>
          <FieldWrapper label="Valid Until">
            <Input type="date" {...register('validUntil')} />
          </FieldWrapper>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-700">Lines</p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => append({ itemId: '', quantity: 1 })}
            >
              Add Line
            </Button>
          </div>
          {errors.lines?.message && (
            <p className="mb-2 text-xs text-red-600">{errors.lines.message}</p>
          )}
          <div className="space-y-3">
            {fields.map((field, index) => (
              <div
                key={field.id}
                className="grid grid-cols-12 items-end gap-2 rounded-md border border-gray-100 bg-gray-50 p-3"
              >
                <div className="col-span-4">
                  <FieldWrapper label="Item" error={errors.lines?.[index]?.itemId?.message}>
                    <Select {...register(`lines.${index}.itemId` as const)}>
                      <option value="">Select item</option>
                      {items?.map((i: any) => (
                        <option key={i.id} value={i.id}>
                          {i.item_code} — {i.name}
                        </option>
                      ))}
                    </Select>
                  </FieldWrapper>
                </div>
                <div className="col-span-2">
                  <FieldWrapper label="Qty" error={errors.lines?.[index]?.quantity?.message}>
                    <Input
                      type="number"
                      step="0.001"
                      {...register(`lines.${index}.quantity` as const)}
                    />
                  </FieldWrapper>
                </div>
                <div className="col-span-2">
                  <FieldWrapper label="Unit Price">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Retail price"
                      {...register(`lines.${index}.unitPrice` as const)}
                    />
                  </FieldWrapper>
                </div>
                <div className="col-span-1">
                  <FieldWrapper label="Disc.">
                    <Input
                      type="number"
                      step="0.01"
                      {...register(`lines.${index}.discountAmount` as const)}
                    />
                  </FieldWrapper>
                </div>
                <div className="col-span-1">
                  <FieldWrapper label="Tax %">
                    <Input
                      type="number"
                      step="0.01"
                      {...register(`lines.${index}.taxRate` as const)}
                    />
                  </FieldWrapper>
                </div>
                <div className="col-span-1 text-sm font-medium text-gray-700">
                  {estimatedLineTotal(index)}
                </div>
                <div className="col-span-1">
                  <Button type="button" variant="ghost" onClick={() => remove(index)}>
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <FieldWrapper label="Notes">
          <textarea
            {...register('notes')}
            rows={3}
            className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </FieldWrapper>

        <div className="flex gap-2">
          <Button type="submit" disabled={isSubmitting}>
            Save Quotation
          </Button>
          <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
