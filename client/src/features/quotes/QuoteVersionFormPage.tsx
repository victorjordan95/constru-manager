import { useMemo, useEffect } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useForm, useFieldArray, useWatch, Controller } from 'react-hook-form'
import type { Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuote, useAddVersion } from './hooks'
import { useProducts } from '@/features/products/hooks'
import { useKits } from '@/features/kits/hooks'
import { formatCurrency } from '@/lib/format'
import { maskCurrency, parseCurrencyInput, centsToMasked } from '@/lib/currencyInput'
import { SectionCard } from './SectionCard'
import type { SectionPayload, QuoteItemPayload } from './types'
import { PageLoading } from '@/components/PageLoading'
import { PlusIcon } from '@/components/PlusIcon'

// ── Multi-section schema ───────────────────────────────────────────────────────
const sectionItemSchema = z.object({
  type: z.enum(['product', 'kit']),
  productId: z.string(),
  kitId: z.string(),
  quantity: z.string(),
})

const sectionSchema = z.object({
  name: z.string().min(1),
  laborCostStr: z.string(),
  collapsed: z.boolean(),
  items: z.array(sectionItemSchema).min(1),
})

const multiSectionFormSchema = z.object({
  sections: z.array(sectionSchema).min(1),
  discountStr: z.string(),
})

// ── Legacy schema (flat items) ────────────────────────────────────────────────
const legacyFormSchema = z.object({
  items: z.array(z.object({
    type: z.enum(['product', 'kit']),
    productId: z.string(),
    kitId: z.string(),
    quantity: z.string(),
  })).min(1),
  laborCostStr: z.string(),
  discountStr: z.string(),
})

type MultiSectionForm = z.infer<typeof multiSectionFormSchema>
type LegacyForm = z.infer<typeof legacyFormSchema>

export function QuoteVersionFormPage() {
  const navigate = useNavigate()
  const params = useParams({ strict: false }) as { id: string }
  const { data: quote, isLoading: quoteLoading, error: quoteError } = useQuote(params.id)
  const { data: products } = useProducts()
  const { data: kits } = useKits()
  const addVersionMutation = useAddVersion()

  const isMultiSection = (quote?.activeVersion?.sections?.length ?? 0) > 0
  const nextVersionNumber = (quote?.versions.length ?? 0) + 1

  // ── Multi-section form ─────────────────────────────────────────────────────
  const multiForm = useForm<MultiSectionForm>({
    resolver: zodResolver(multiSectionFormSchema) as unknown as Resolver<MultiSectionForm>,
    defaultValues: { sections: [], discountStr: '' },
  })
  const { fields: sectionFields, append: appendSection, remove: removeSection } = useFieldArray({
    control: multiForm.control,
    name: 'sections',
  })
  const watchedSections = useWatch({ control: multiForm.control, name: 'sections' })
  const multiDiscountStr = useWatch({ control: multiForm.control, name: 'discountStr' })

  // ── Legacy form ────────────────────────────────────────────────────────────
  const legacyForm = useForm<LegacyForm>({
    resolver: zodResolver(legacyFormSchema) as unknown as Resolver<LegacyForm>,
    defaultValues: { items: [{ type: 'product', productId: '', kitId: '', quantity: '1' }], laborCostStr: '', discountStr: '' },
  })
  const { fields: legacyItemFields, append: appendLegacyItem, remove: removeLegacyItem } = useFieldArray({
    control: legacyForm.control,
    name: 'items',
  })
  const watchedLegacyItems = useWatch({ control: legacyForm.control, name: 'items' })
  const legacyLaborStr = useWatch({ control: legacyForm.control, name: 'laborCostStr' })
  const legacyDiscountStr = useWatch({ control: legacyForm.control, name: 'discountStr' })

  const productPriceMap = useMemo(
    () => new Map(products?.map((p) => [p.id, p.finalPrice]) ?? []),
    [products],
  )
  const kitPriceMap = useMemo(
    () => new Map(kits?.map((k) => [k.id, k.totalPrice]) ?? []),
    [kits],
  )

  // Pre-populate from active version (one-time)
  useEffect(() => {
    if (!quote?.activeVersion) return

    if (isMultiSection) {
      const sections = quote.activeVersion.sections.map((s) => ({
        name: s.name,
        laborCostStr: centsToMasked(s.laborCost),
        collapsed: false,
        items: s.items.map((item) => ({
          type: (item.productId ? 'product' : 'kit') as 'product' | 'kit',
          productId: item.productId ?? '',
          kitId: item.kitId ?? '',
          quantity: String(item.quantity),
        })),
      }))
      multiForm.reset({
        sections,
        discountStr: centsToMasked(quote.activeVersion.discount),
      })
    } else {
      const rows = quote.activeVersion.items.map((item) => ({
        type: (item.productId ? 'product' : 'kit') as 'product' | 'kit',
        productId: item.productId ?? '',
        kitId: item.kitId ?? '',
        quantity: String(item.quantity),
      }))
      legacyForm.reset({
        items: rows,
        laborCostStr: centsToMasked(quote.activeVersion.laborCost),
        discountStr: centsToMasked(quote.activeVersion.discount),
      })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote?.id, isMultiSection])

  // ── Computed totals (multi-section) ──────────────────────────────────────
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
  const multiGrandSubtotal = sectionSubtotals.reduce((s, t) => s + t, 0)
  const multiDiscountCents = parseCurrencyInput(String(multiDiscountStr))
  const multiTotal = multiGrandSubtotal - multiDiscountCents

  // ── Computed totals (legacy) ──────────────────────────────────────────────
  const legacySubtotal = useMemo(
    () =>
      (watchedLegacyItems ?? []).reduce((sum, row) => {
        const qty = parseInt(row.quantity, 10)
        if (isNaN(qty) || qty < 1) return sum
        if (row.type === 'product') return sum + (productPriceMap.get(row.productId) ?? 0) * qty
        return sum + (kitPriceMap.get(row.kitId) ?? 0) * qty
      }, 0),
    [watchedLegacyItems, productPriceMap, kitPriceMap],
  )
  const legacyLaborCents = parseCurrencyInput(String(legacyLaborStr))
  const legacyDiscountCents = parseCurrencyInput(String(legacyDiscountStr))
  const legacyTotal = legacySubtotal + legacyLaborCents - legacyDiscountCents

  // ── Submit handlers ────────────────────────────────────────────────────────
  async function onSubmitMulti(data: MultiSectionForm) {
    const sections: SectionPayload[] = data.sections.map((s) => ({
      name: s.name,
      laborCost: parseCurrencyInput(s.laborCostStr),
      items: s.items
        .map((row): QuoteItemPayload | null => {
          const qty = parseInt(row.quantity, 10)
          if (isNaN(qty) || qty < 1) return null
          if (row.type === 'product' && row.productId) return { productId: row.productId, quantity: qty }
          if (row.type === 'kit' && row.kitId) return { kitId: row.kitId, quantity: qty }
          return null
        })
        .filter((x) => x !== null) as QuoteItemPayload[],
    }))

    try {
      await addVersionMutation.mutateAsync({
        id: params.id,
        payload: { sections, discount: multiDiscountCents },
      })
      void navigate({ to: '/quotes/$id', params: { id: params.id } })
    } catch {
      multiForm.setError('root' as never, { message: 'Erro ao adicionar versão. Tente novamente.' } as never)
    }
  }

  async function onSubmitLegacy(data: LegacyForm) {
    const validItems = data.items
      .map((row): QuoteItemPayload | null => {
        const qty = parseInt(row.quantity, 10)
        if (isNaN(qty) || qty < 1) return null
        if (row.type === 'product' && row.productId) return { productId: row.productId, quantity: qty }
        if (row.type === 'kit' && row.kitId) return { kitId: row.kitId, quantity: qty }
        return null
      })
      .filter((x) => x !== null) as QuoteItemPayload[]

    if (validItems.length === 0) {
      legacyForm.setError('root' as never, { message: 'Adicione pelo menos um item.' } as never)
      return
    }

    try {
      await addVersionMutation.mutateAsync({
        id: params.id,
        payload: { items: validItems, laborCost: legacyLaborCents, discount: legacyDiscountCents },
      })
      void navigate({ to: '/quotes/$id', params: { id: params.id } })
    } catch {
      legacyForm.setError('root' as never, { message: 'Erro ao adicionar versão. Tente novamente.' } as never)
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

  if (quoteLoading) return <PageLoading />
  if (quoteError || !quote) return <p style={{ color: 'var(--color-danger)' }}>Orçamento não encontrado.</p>

  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{ marginBottom: 'var(--space-3)' }}>
        <Link to="/quotes/$id" params={{ id: params.id }} style={{ color: 'var(--color-primary)', fontSize: '0.875rem', textDecoration: 'none' }}>
          ← Voltar ao Orçamento
        </Link>
        <h1 style={{ fontSize: '1.5rem', marginTop: 4 }}>Nova Versão (v{nextVersionNumber})</h1>
      </div>

      {isMultiSection ? (
        /* ── Multi-section form ──────────────────────────────────────────────── */
        <form
          onSubmit={(e) => void multiForm.handleSubmit(onSubmitMulti)(e)}
          style={{ background: 'var(--color-surface)', padding: 'var(--space-3)', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', border: '1px solid var(--color-neutral-300)' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {sectionFields.map((field, index) => (
              <SectionCard
                key={field.id}
                index={index}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                control={multiForm.control as unknown as any}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                register={multiForm.register as unknown as any}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                setValue={multiForm.setValue as unknown as any}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                watch={multiForm.watch as unknown as any}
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
            onClick={() => appendSection({ name: '', laborCostStr: '', collapsed: false, items: [{ type: 'product', productId: '', kitId: '', quantity: '1' }] })}
            style={{ background: 'none', border: '1px dashed var(--color-primary)', color: 'var(--color-primary)', padding: '8px var(--space-2)', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }}
          >
            <PlusIcon />Adicionar seção
          </button>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Desconto (R$)</span>
            <Controller
              control={multiForm.control}
              name="discountStr"
              render={({ field }) => (
                <input
                  inputMode="numeric"
                  value={field.value}
                  onChange={(e) => field.onChange(maskCurrency(e.target.value))}
                  style={{ ...inputStyle, maxWidth: 160 }}
                  placeholder="0,00"
                />
              )}
            />
          </label>

          <div style={{ background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-neutral-600)' }}>
              {sectionSubtotals.map((s, i) => `Seção ${i + 1}: ${formatCurrency(s)}`).join(' · ')}
              {multiDiscountCents > 0 ? ` · Desconto: -${formatCurrency(multiDiscountCents)}` : ''}
            </span>
            <strong style={{ color: 'var(--color-success)' }}>Total: {formatCurrency(multiTotal)}</strong>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
            <button type="submit" disabled={addVersionMutation.isPending} style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: addVersionMutation.isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: addVersionMutation.isPending ? 0.7 : 1 }}>
              {addVersionMutation.isPending ? 'Salvando...' : 'Salvar Versão'}
            </button>
            <button type="button" onClick={() => void navigate({ to: '/quotes/$id', params: { id: params.id } })} style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        /* ── Legacy flat-items form ────────────────────────────────────────────── */
        <form
          onSubmit={(e) => void legacyForm.handleSubmit(onSubmitLegacy)(e)}
          style={{ background: 'var(--color-surface)', padding: 'var(--space-3)', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', border: '1px solid var(--color-neutral-300)' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {legacyItemFields.map((field, index) => {
              const itemType = watchedLegacyItems?.[index]?.type ?? 'product'
              return (
                <div key={field.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    {...legacyForm.register(`items.${index}.type`)}
                    onChange={(e) => {
                      legacyForm.setValue(`items.${index}.type`, e.target.value as 'product' | 'kit')
                      legacyForm.setValue(`items.${index}.productId`, '')
                      legacyForm.setValue(`items.${index}.kitId`, '')
                    }}
                    style={{ ...inputStyle, width: 110, flexShrink: 0 }}
                  >
                    <option value="product">Produto</option>
                    <option value="kit">Kit</option>
                  </select>
                  {itemType === 'kit' ? (
                    <select {...legacyForm.register(`items.${index}.kitId`)} required style={{ ...inputStyle, flex: 1 }}>
                      <option value="">Selecione um kit</option>
                      {kits?.map((k) => <option key={k.id} value={k.id}>{k.name} — {formatCurrency(k.totalPrice)}</option>)}
                    </select>
                  ) : (
                    <select {...legacyForm.register(`items.${index}.productId`)} required style={{ ...inputStyle, flex: 1 }}>
                      <option value="">Selecione um produto</option>
                      {products?.map((p) => <option key={p.id} value={p.id}>{p.name} — {formatCurrency(p.finalPrice)}{p.unit ? ` / ${p.unit}` : ''}</option>)}
                    </select>
                  )}
                  <input type="number" min="1" {...legacyForm.register(`items.${index}.quantity`)} required style={{ ...inputStyle, width: 80, flexShrink: 0 }} />
                  {legacyItemFields.length > 1 && (
                    <button type="button" onClick={() => removeLegacyItem(index)} style={{ background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', borderRadius: 4, padding: '4px 8px', cursor: 'pointer', flexShrink: 0 }}>×</button>
                  )}
                </div>
              )
            })}
          </div>
          <button type="button" onClick={() => appendLegacyItem({ type: 'product', productId: '', kitId: '', quantity: '1' })} style={{ background: 'none', border: '1px dashed var(--color-neutral-300)', padding: '6px var(--space-2)', borderRadius: 4, cursor: 'pointer', color: 'var(--color-primary)', fontSize: '0.875rem', width: '100%' }}>
            <PlusIcon />Adicionar item
          </button>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={labelTextStyle}>Mão de obra (R$)</span>
              <Controller control={legacyForm.control} name="laborCostStr" render={({ field }) => (
                <input inputMode="numeric" value={field.value} onChange={(e) => field.onChange(maskCurrency(e.target.value))} style={inputStyle} placeholder="0,00" />
              )} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={labelTextStyle}>Desconto (R$)</span>
              <Controller control={legacyForm.control} name="discountStr" render={({ field }) => (
                <input inputMode="numeric" value={field.value} onChange={(e) => field.onChange(maskCurrency(e.target.value))} style={inputStyle} placeholder="0,00" />
              )} />
            </label>
          </div>

          <div style={{ background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-neutral-600)' }}>Subtotal: {formatCurrency(legacySubtotal)} · M.O.: +{formatCurrency(legacyLaborCents)} · Desconto: -{formatCurrency(legacyDiscountCents)}</span>
            <strong style={{ color: 'var(--color-success)' }}>Total: {formatCurrency(legacyTotal)}</strong>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
            <button type="submit" disabled={addVersionMutation.isPending} style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: addVersionMutation.isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: addVersionMutation.isPending ? 0.7 : 1 }}>
              {addVersionMutation.isPending ? 'Salvando...' : 'Salvar Versão'}
            </button>
            <button type="button" onClick={() => void navigate({ to: '/quotes/$id', params: { id: params.id } })} style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
