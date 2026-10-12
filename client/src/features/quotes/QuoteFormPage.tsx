import { useMemo } from 'react'
import { useNavigate, Link } from '@tanstack/react-router'
import { useForm, useFieldArray, useWatch, Controller } from 'react-hook-form'
import type { Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useCreateQuote } from './hooks'
import { useClients } from '@/features/clients/hooks'
import { useProducts } from '@/features/products/hooks'
import { useKits } from '@/features/kits/hooks'
import { useClauses } from '@/features/clauses/hooks'
import { formatCurrency, todayInputValue } from '@/lib/format'
import { maskCurrency, parseCurrencyInput } from '@/lib/currencyInput'
import { SectionCard } from './SectionCard'
import type { SectionPayload, QuoteItemPayload } from './types'
import { PlusIcon } from '@/components/PlusIcon'

const sectionItemSchema = z.object({
  type: z.enum(['product', 'kit']),
  productId: z.string(),
  kitId: z.string(),
  quantity: z.string(),
})

const sectionSchema = z.object({
  name: z.string().min(1, 'Nome da seção é obrigatório'),
  laborCostStr: z.string(),
  collapsed: z.boolean(),
  items: z.array(sectionItemSchema).min(1),
})

const formSchema = z.object({
  name: z.string().max(120).optional(),
  clientId: z.string().min(1, 'Selecione um cliente'),
  validUntil: z.string().optional(),
  sections: z.array(sectionSchema).min(1),
  discountStr: z.string(),
  discountType: z.enum(['R$', '%']),
  cashDiscountPercent: z.coerce.number().int().min(0).max(100),
  maxInstallments: z.coerce.number().int().min(1).max(60),
  selectedClauseIds: z.array(z.string()).default([]),
  customClausesText: z.string().default(''),
})

type FormValues = z.infer<typeof formSchema>

const defaultSection = (): FormValues['sections'][number] => ({
  name: '',
  laborCostStr: '',
  collapsed: false,
  items: [{ type: 'product', productId: '', kitId: '', quantity: '1' }],
})

export function QuoteFormPage() {
  const navigate = useNavigate()
  const { data: clients } = useClients()
  const { data: products } = useProducts()
  const { data: kits } = useKits()
  const { data: clauses } = useClauses()
  const createMutation = useCreateQuote()

  const { register, control, handleSubmit, setValue, setError, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(formSchema) as unknown as Resolver<FormValues>,
    defaultValues: {
      name: '',
      clientId: '',
      validUntil: '',
      sections: [defaultSection()],
      discountStr: '',
      discountType: 'R$',
      cashDiscountPercent: 5,
      maxInstallments: 3,
      selectedClauseIds: [],
      customClausesText: '',
    },
  })

  const { fields: sectionFields, append: appendSection, remove: removeSection } = useFieldArray({
    control,
    name: 'sections',
  })

  const watchedSections = useWatch({ control, name: 'sections' })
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

  const sectionSubtotals = useMemo(
    () =>
      (watchedSections ?? []).map((section) => {
        const laborCents = parseCurrencyInput(section.laborCostStr ?? '')
        const itemsTotal = (section.items ?? []).reduce((sum, row) => {
          const qty = parseInt(row.quantity, 10)
          if (isNaN(qty) || qty < 1) return sum
          if (row.type === 'product') return sum + (productPriceMap.get(row.productId) ?? 0) * qty
          return sum + (kitPriceMap.get(row.kitId) ?? 0) * qty
        }, 0)
        return itemsTotal + laborCents
      }),
    [watchedSections, productPriceMap, kitPriceMap],
  )

  const grandSubtotal = sectionSubtotals.reduce((s, t) => s + t, 0)

  const discountCents = useMemo(() => {
    if (discountType === '%') {
      const pct = parseFloat(String(discountStr).replace(',', '.'))
      if (isNaN(pct) || pct <= 0) return 0
      return Math.round(grandSubtotal * Math.min(pct, 100) / 100)
    }
    return parseCurrencyInput(String(discountStr))
  }, [discountStr, discountType, grandSubtotal])

  const total = grandSubtotal - discountCents

  async function onSubmit(data: FormValues) {
    const sections: SectionPayload[] = data.sections.map((s) => {
      const laborCost = parseCurrencyInput(s.laborCostStr)
      const items = s.items
        .map((row): QuoteItemPayload | null => {
          const qty = parseInt(row.quantity, 10)
          if (isNaN(qty) || qty < 1) return null
          if (row.type === 'product' && row.productId) return { productId: row.productId, quantity: qty }
          if (row.type === 'kit' && row.kitId) return { kitId: row.kitId, quantity: qty }
          return null
        })
        .filter((x) => x !== null) as QuoteItemPayload[]
      return { name: s.name, laborCost, items }
    })

    const hasEmptySection = sections.some((s) => s.items.length === 0)
    if (hasEmptySection) {
      setError('root', { message: 'Cada seção precisa de pelo menos um item.' })
      return
    }

    try {
      const quote = await createMutation.mutateAsync({
        ...(data.name?.trim() && { name: data.name.trim() }),
        clientId: data.clientId,
        sections,
        discount: discountCents,
        cashDiscountPercent: Math.max(0, Math.min(100, data.cashDiscountPercent)),
        maxInstallments: Math.max(1, Math.min(60, data.maxInstallments)),
        validUntil: data.validUntil || undefined,
        selectedClauseIds: data.selectedClauseIds,
        ...(data.customClausesText?.trim() && { customClausesText: data.customClausesText }),
      })
      void navigate({ to: '/quotes/$id', params: { id: quote.id } })
    } catch (err: unknown) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code
      const message =
        code === 'CLIENT_NOT_FOUND' ? 'Cliente não encontrado ou inativo.' :
        code === 'INVALID_ITEM' ? 'Um ou mais itens não encontrados ou inativos.' :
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
        {/* Nome do orçamento (opcional) */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={labelTextStyle}>Nome do orçamento <span style={{ color: 'var(--color-neutral-500)', fontWeight: 400 }}>(opcional)</span></span>
          <input
            {...register('name')}
            placeholder="ex: Reforma Cozinha, Projeto Comercial..."
            style={inputStyle}
          />
        </label>

        {/* Cliente + Válido até */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--space-2)', alignItems: 'end' }}>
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
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Válido até</span>
            <input
              type="date"
              {...register('validUntil')}
              min={todayInputValue()}
              style={{ ...inputStyle, width: 160 }}
            />
          </label>
        </div>

        {/* Seções */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {sectionFields.map((field, index) => (
            <SectionCard
              key={field.id}
              index={index}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              control={control as unknown as any}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              register={register as unknown as any}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              setValue={setValue as unknown as any}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              watch={watch as unknown as any}
              onRemove={() => removeSection(index)}
              canRemove={sectionFields.length > 1}
              products={products ?? []}
              kits={kits ?? []}
              productPriceMap={productPriceMap}
              kitPriceMap={kitPriceMap}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => appendSection(defaultSection())}
          style={{
            background: 'none',
            border: '1px dashed var(--color-primary)',
            color: 'var(--color-primary)',
            padding: '8px var(--space-2)',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: '0.875rem',
          }}
        >
          <PlusIcon />Adicionar seção
        </button>

        {/* Desconto + à vista + parcelas */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-2)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Desconto</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <Controller
                control={control}
                name="discountType"
                render={({ field }) => (
                  <select
                    value={field.value}
                    onChange={(e) => { field.onChange(e.target.value); setValue('discountStr', '') }}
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
              <input type="number" min="0" max="100" {...register('cashDiscountPercent')} style={{ ...inputStyle, width: 70 }} />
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
              <input type="number" min="1" max="60" {...register('maxInstallments')} style={{ ...inputStyle, width: 70 }} />
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-500)' }}>x</span>
            </div>
          </div>
        </div>

        {/* Preview */}
        <div style={{ background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: 'var(--color-neutral-600)' }}>
            {sectionSubtotals.map((s, i) => `Seção ${i + 1}: ${formatCurrency(s)}`).join(' · ')}
            {discountCents > 0 ? ` · Desconto: -${formatCurrency(discountCents)}` : ''}
          </span>
          <strong style={{ color: 'var(--color-success)' }}>Total: {formatCurrency(total)}</strong>
        </div>

        {/* Cláusulas */}
        <div style={{ border: '1px solid var(--color-neutral-300)', borderRadius: 8, padding: 'var(--space-2)' }}>
          <h3 style={{ fontSize: '0.875rem', fontWeight: 600, marginBottom: 'var(--space-1)', color: 'var(--color-neutral-700)' }}>
            Cláusulas do Orçamento
          </h3>
          {!clauses || clauses.length === 0 ? (
            <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
              Nenhuma cláusula cadastrada.{' '}
              <Link to="/clauses" style={{ color: 'var(--color-primary)' }}>Gerenciar cláusulas →</Link>
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 'var(--space-2)' }}>
              {clauses.map((clause) => (
                <Controller
                  key={clause.id}
                  control={control}
                  name="selectedClauseIds"
                  render={({ field }) => (
                    <label style={{ display: 'flex', gap: 8, cursor: 'pointer', alignItems: 'flex-start' }}>
                      <input
                        type="checkbox"
                        checked={field.value.includes(clause.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            field.onChange([...field.value, clause.id])
                          } else {
                            field.onChange(field.value.filter((id: string) => id !== clause.id))
                          }
                        }}
                        style={{ marginTop: 3, cursor: 'pointer', flexShrink: 0 }}
                      />
                      <span style={{ fontSize: '0.875rem' }}>
                        <strong>{clause.order}. {clause.title}</strong>
                        <span style={{ color: 'var(--color-neutral-600)', display: 'block', fontSize: '0.75rem', marginTop: 2 }}>
                          {clause.body.length > 120 ? `${clause.body.slice(0, 120)}…` : clause.body}
                        </span>
                      </span>
                    </label>
                  )}
                />
              ))}
            </div>
          )}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>
              Texto livre (cláusulas adicionais)
            </span>
            <textarea
              {...register('customClausesText')}
              rows={3}
              placeholder="Digite cláusulas ou condições adicionais aqui..."
              style={{ padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.875rem', resize: 'vertical', fontFamily: 'inherit' }}
            />
          </label>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-1)', paddingTop: 'var(--space-1)' }}>
          <button
            type="submit"
            disabled={isPending}
            style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: isPending ? 0.7 : 1 }}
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
