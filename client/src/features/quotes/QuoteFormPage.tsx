import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useForm, useFieldArray, useWatch, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useCreateQuote } from './hooks'
import { useClients } from '@/features/clients/hooks'
import { useProducts } from '@/features/products/hooks'
import { useKits } from '@/features/kits/hooks'
import { formatCurrency } from '@/lib/format'
import { maskCurrency, parseCurrencyInput } from '@/lib/currencyInput'
import type { QuoteItemPayload } from './types'

const itemSchema = z.object({
  type: z.enum(['product', 'kit']),
  productId: z.string(),
  kitId: z.string(),
  quantity: z.string(),
})

const formSchema = z.object({
  clientId: z.string().min(1, 'Selecione um cliente'),
  serviceType: z.string().optional(),
  validUntil: z.string().optional(),
  laborCostStr: z.string().default(''),
  discountStr: z.string().default(''),
  discountType: z.enum(['R$', '%']).default('R$'),
  cashDiscountPercent: z.coerce.number().int().min(0).max(100).default(5),
  maxInstallments: z.coerce.number().int().min(1).max(60).default(3),
  items: z.array(itemSchema).min(1),
})

type FormValues = z.infer<typeof formSchema>

export function QuoteFormPage() {
  const navigate = useNavigate()
  const { data: clients } = useClients()
  const { data: products } = useProducts()
  const { data: kits } = useKits()
  const createMutation = useCreateQuote()

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      clientId: '',
      serviceType: '',
      validUntil: '',
      laborCostStr: '',
      discountStr: '',
      discountType: 'R$',
      cashDiscountPercent: 5,
      maxInstallments: 3,
      items: [{ type: 'product', productId: '', kitId: '', quantity: '1' }],
    },
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'items' })

  const watchedItems = useWatch({ control, name: 'items' })
  const laborCostStr = useWatch({ control, name: 'laborCostStr' })
  const discountStr = useWatch({ control, name: 'discountStr' })
  const discountType = useWatch({ control, name: 'discountType' })
  const cashDiscountPercent = useWatch({ control, name: 'cashDiscountPercent' })

  const productPriceMap = useMemo(
    () => new Map(products?.map((p) => [p.id, p.finalPrice]) ?? []),
    [products],
  )
  const kitPriceMap = useMemo(
    () => new Map(kits?.map((k) => [k.id, k.totalPrice]) ?? []),
    [kits],
  )

  const laborCostCents = parseCurrencyInput(laborCostStr)

  const subtotal = useMemo(
    () =>
      (watchedItems ?? []).reduce((sum, row) => {
        const qty = parseInt(row.quantity, 10)
        if (isNaN(qty) || qty < 1) return sum
        if (row.type === 'product') return sum + (productPriceMap.get(row.productId) ?? 0) * qty
        return sum + (kitPriceMap.get(row.kitId) ?? 0) * qty
      }, 0),
    [watchedItems, productPriceMap, kitPriceMap],
  )

  const base = subtotal + laborCostCents

  const discountCents = useMemo(() => {
    if (discountType === '%') {
      const pct = parseFloat(String(discountStr).replace(',', '.'))
      if (isNaN(pct) || pct <= 0) return 0
      return Math.round(base * Math.min(pct, 100) / 100)
    }
    return parseCurrencyInput(String(discountStr))
  }, [discountStr, discountType, base])

  const total = base - discountCents

  async function onSubmit(data: FormValues) {
    const validItems: QuoteItemPayload[] = data.items
      .map((row) => {
        const qty = parseInt(row.quantity, 10)
        if (isNaN(qty) || qty < 1) return null
        if (row.type === 'product' && row.productId) return { productId: row.productId, quantity: qty }
        if (row.type === 'kit' && row.kitId) return { kitId: row.kitId, quantity: qty }
        return null
      })
      .filter((x): x is QuoteItemPayload => x !== null)

    if (validItems.length === 0) {
      setError('root', { message: 'Adicione pelo menos um item ao orçamento.' })
      return
    }

    try {
      const quote = await createMutation.mutateAsync({
        clientId: data.clientId,
        items: validItems,
        laborCost: laborCostCents,
        discount: discountCents,
        serviceType: data.serviceType?.trim() || undefined,
        cashDiscountPercent: Math.max(0, Math.min(100, data.cashDiscountPercent)),
        maxInstallments: Math.max(1, Math.min(60, data.maxInstallments)),
        validUntil: data.validUntil || undefined,
      })
      void navigate({ to: '/quotes/$id', params: { id: quote.id } })
    } catch (err: unknown) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code
      const message =
        code === 'CLIENT_NOT_FOUND' ? 'Cliente não encontrado ou inativo.' :
        code === 'INVALID_PRODUCT' || code === 'INVALID_KIT' ? 'Um ou mais itens não encontrados ou inativos.' :
        'Erro ao criar orçamento. Tente novamente.'
      setError('root', { message })
    }
  }

  const inputStyle: React.CSSProperties = {
    padding: 'var(--space-1)',
    borderRadius: 4,
    border: '1px solid var(--color-neutral-300)',
    fontSize: '1rem',
    width: '100%',
  }

  const labelTextStyle: React.CSSProperties = {
    fontSize: '0.875rem',
    color: 'var(--color-neutral-600)',
    fontWeight: 500,
  }

  const isPending = createMutation.isPending

  return (
    <div style={{ maxWidth: 720 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Novo Orçamento</h1>

      {errors.root && (
        <p style={{ color: 'var(--color-danger)', background: 'var(--color-danger-bg)', padding: 'var(--space-1)', borderRadius: 4, marginBottom: 'var(--space-2)' }}>
          {errors.root.message}
        </p>
      )}

      <form
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-3)',
          borderRadius: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          border: '1px solid var(--color-neutral-300)',
        }}
      >
        {/* Cliente */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={labelTextStyle}>Cliente *</span>
          <select {...register('clientId')} style={inputStyle}>
            <option value="">Selecione um cliente</option>
            {clients?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {errors.clientId && (
            <span style={{ fontSize: '0.75rem', color: 'var(--color-danger)' }}>{errors.clientId.message}</span>
          )}
        </label>

        {/* Tipo de serviço */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={labelTextStyle}>Tipo / Título do serviço</span>
          <input
            type="text"
            {...register('serviceType')}
            placeholder="Ex: Instalação de Pressurizador"
            style={inputStyle}
          />
        </label>

        {/* Válido até */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={labelTextStyle}>Válido até</span>
          <input
            type="date"
            {...register('validUntil')}
            min={new Date().toISOString().slice(0, 10)}
            style={{ ...inputStyle, width: 180 }}
          />
        </label>

        {/* Itens */}
        <div>
          <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500, marginBottom: 'var(--space-1)' }}>
            Itens *
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {fields.map((field, index) => (
              <div key={field.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select
                  {...register(`items.${index}.type`)}
                  onChange={(e) => {
                    setValue(`items.${index}.type`, e.target.value as 'product' | 'kit')
                    setValue(`items.${index}.productId`, '')
                    setValue(`items.${index}.kitId`, '')
                  }}
                  style={{ ...inputStyle, width: 110, flexShrink: 0 }}
                >
                  <option value="product">Produto</option>
                  <option value="kit">Kit</option>
                </select>

                {watchedItems[index]?.type === 'kit' ? (
                  <select
                    {...register(`items.${index}.kitId`)}
                    required
                    style={{ ...inputStyle, flex: 1 }}
                  >
                    <option value="">Selecione um kit</option>
                    {kits?.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name} — {formatCurrency(k.totalPrice)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    {...register(`items.${index}.productId`)}
                    required
                    style={{ ...inputStyle, flex: 1 }}
                  >
                    <option value="">Selecione um produto</option>
                    {products?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatCurrency(p.finalPrice)}{p.unit ? ` / ${p.unit}` : ''}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="number"
                  min="1"
                  {...register(`items.${index}.quantity`)}
                  required
                  style={{ ...inputStyle, width: 80, flexShrink: 0 }}
                />

                {fields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    style={{
                      background: 'var(--color-danger-bg)',
                      color: 'var(--color-danger)',
                      border: 'none',
                      borderRadius: 4,
                      padding: '4px 8px',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => append({ type: 'product', productId: '', kitId: '', quantity: '1' })}
            style={{
              marginTop: 8,
              background: 'none',
              border: '1px dashed var(--color-neutral-300)',
              padding: '6px var(--space-2)',
              borderRadius: 4,
              cursor: 'pointer',
              color: 'var(--color-primary)',
              fontSize: '0.875rem',
              width: '100%',
            }}
          >
            + Adicionar item
          </button>
        </div>

        {/* Mão de obra + desconto + desconto à vista + parcelas */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 'var(--space-2)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Mão de obra (R$)</span>
            <Controller
              control={control}
              name="laborCostStr"
              render={({ field }) => (
                <input
                  inputMode="numeric"
                  value={field.value}
                  onChange={(e) => field.onChange(maskCurrency(e.target.value))}
                  style={inputStyle}
                  placeholder="0,00"
                />
              )}
            />
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Desconto</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <Controller
                control={control}
                name="discountType"
                render={({ field }) => (
                  <select
                    value={field.value}
                    onChange={(e) => {
                      field.onChange(e.target.value)
                      setValue('discountStr', '')
                    }}
                    style={{ ...inputStyle, width: 56, flexShrink: 0 }}
                  >
                    <option value="R$">R$</option>
                    <option value="%">%</option>
                  </select>
                )}
              />
              <Controller
                control={control}
                name="discountStr"
                render={({ field }) => (
                  <input
                    inputMode="numeric"
                    value={field.value}
                    onChange={(e) =>
                      field.onChange(
                        discountType === '%'
                          ? e.target.value.replace(/[^0-9,.]/g, '')
                          : maskCurrency(e.target.value),
                      )
                    }
                    style={inputStyle}
                    placeholder={discountType === '%' ? '0' : '0,00'}
                  />
                )}
              />
            </div>
            {discountType === '%' && discountCents > 0 && (
              <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>
                = {formatCurrency(discountCents)}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Desconto à vista (%)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="number"
                min="0"
                max="100"
                {...register('cashDiscountPercent')}
                style={{ ...inputStyle, width: 70 }}
              />
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-500)' }}>%</span>
            </div>
            {total > 0 && Number(cashDiscountPercent) > 0 && (
              <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>
                À vista: {formatCurrency(Math.round(total * (1 - Number(cashDiscountPercent) / 100)))}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Máx. parcelas</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="number"
                min="1"
                max="60"
                {...register('maxInstallments')}
                style={{ ...inputStyle, width: 70 }}
              />
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-500)' }}>x</span>
            </div>
          </div>
        </div>

        {/* Preview */}
        <div
          style={{
            background: 'var(--color-success-bg)',
            border: '1px solid var(--color-success)',
            padding: 'var(--space-1) var(--space-2)',
            borderRadius: 4,
            fontSize: '0.875rem',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ color: 'var(--color-neutral-600)' }}>
            Subtotal: {formatCurrency(subtotal)} · M.O.: +{formatCurrency(laborCostCents)} · Desconto: -{formatCurrency(discountCents)}
          </span>
          <strong style={{ color: 'var(--color-success)' }}>Total: {formatCurrency(total)}</strong>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-1)', paddingTop: 'var(--space-1)' }}>
          <button
            type="submit"
            disabled={isPending}
            style={{
              background: 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: 'var(--space-1) var(--space-2)',
              borderRadius: 4,
              cursor: isPending ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              opacity: isPending ? 0.7 : 1,
            }}
          >
            {isPending ? 'Criando...' : 'Criar Orçamento'}
          </button>
          <button
            type="button"
            onClick={() => void navigate({ to: '/quotes' })}
            style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  )
}
