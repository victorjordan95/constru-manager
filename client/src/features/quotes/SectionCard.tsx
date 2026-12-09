import { useFieldArray } from 'react-hook-form'
import type { Control, UseFormRegister, UseFormSetValue, UseFormWatch } from 'react-hook-form'
import { formatCurrency } from '@/lib/format'
import { maskCurrency, parseCurrencyInput } from '@/lib/currencyInput'
import { maskQuantityInput, tryParseQuantity } from '@/lib/quantity'
import { sumQuoteItems } from './quoteCalc'

export interface SectionFormItem {
  type: 'product' | 'kit'
  productId: string
  kitId: string
  quantity: string
}

export interface SectionFormValue {
  name: string
  laborCostStr: string
  collapsed: boolean
  items: SectionFormItem[]
}

export interface ProductOption {
  id: string
  name: string
  finalPrice: number
  unit: string | null
}

export interface KitOption {
  id: string
  name: string
  totalPrice: number
}

interface SectionCardProps {
  index: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: Control<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register: UseFormRegister<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setValue: UseFormSetValue<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  watch: UseFormWatch<any>
  onRemove: () => void
  canRemove: boolean
  products: ProductOption[]
  kits: KitOption[]
  productPriceMap: Map<string, number>
  kitPriceMap: Map<string, number>
}

const inputStyle: React.CSSProperties = {
  padding: 'var(--space-1)',
  borderRadius: 4,
  border: '1px solid var(--color-neutral-300)',
  fontSize: '1rem',
  width: '100%',
}

export function SectionCard({
  index,
  control,
  register,
  setValue,
  watch,
  onRemove,
  canRemove,
  products,
  kits,
  productPriceMap,
  kitPriceMap,
}: SectionCardProps) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: `sections.${index}.items`,
  })

  const sectionName: string = watch(`sections.${index}.name`) ?? ''
  const laborCostStr: string = watch(`sections.${index}.laborCostStr`) ?? ''
  const collapsed: boolean = watch(`sections.${index}.collapsed`) ?? false
  const sectionItems: SectionFormItem[] = watch(`sections.${index}.items`) ?? []

  const laborCentValue = parseCurrencyInput(laborCostStr)

  const sectionSubtotal = sumQuoteItems(sectionItems, productPriceMap, kitPriceMap) + laborCentValue

  // Suppress unused warning — sectionName is used in placeholder/display
  void sectionName

  return (
    <div style={{ border: '1.5px solid var(--color-primary)', borderRadius: 8, overflow: 'hidden' }}>
      {/* Header */}
      <div
        style={{
          background: 'var(--color-primary)',
          color: 'var(--color-surface)',
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          cursor: 'pointer',
        }}
        onClick={() => setValue(`sections.${index}.collapsed`, !collapsed)}
      >
        <span style={{ fontSize: 12, userSelect: 'none', flexShrink: 0 }}>{collapsed ? '▶' : '▼'}</span>
        <span style={{ fontSize: '0.75rem', opacity: 0.7, flexShrink: 0 }}>Seção {index + 1} —</span>
        <input
          {...register(`sections.${index}.name`)}
          placeholder="Nome do serviço"
          onClick={(e) => e.stopPropagation()}
          style={{
            background: 'transparent',
            border: 'none',
            borderBottom: '1px solid rgba(255,255,255,0.4)',
            color: 'var(--color-surface)',
            fontWeight: 600,
            fontSize: '0.875rem',
            flex: 1,
            outline: 'none',
          }}
        />
        <span style={{ fontSize: '0.75rem', color: '#90cdf4', flexShrink: 0 }}>
          {formatCurrency(sectionSubtotal)}
        </span>
        {canRemove && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRemove() }}
            style={{
              background: 'none',
              border: 'none',
              color: 'rgba(255,255,255,0.6)',
              cursor: 'pointer',
              fontSize: '0.75rem',
              flexShrink: 0,
              padding: '0 4px',
            }}
          >
            ✕ remover
          </button>
        )}
      </div>

      {/* Body */}
      {!collapsed && (
        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {fields.map((field, itemIndex) => {
            const itemType: 'product' | 'kit' = watch(`sections.${index}.items.${itemIndex}.type`) ?? 'product'
            const itemQuantity: string = sectionItems[itemIndex]?.quantity ?? ''
            const quantityInvalid = itemQuantity !== '' && tryParseQuantity(itemQuantity) === null
            return (
              <div key={field.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select
                  {...register(`sections.${index}.items.${itemIndex}.type`)}
                  onChange={(e) => {
                    setValue(`sections.${index}.items.${itemIndex}.type`, e.target.value as 'product' | 'kit')
                    setValue(`sections.${index}.items.${itemIndex}.productId`, '')
                    setValue(`sections.${index}.items.${itemIndex}.kitId`, '')
                  }}
                  style={{ ...inputStyle, width: 100, flexShrink: 0 }}
                >
                  <option value="product">Produto</option>
                  <option value="kit">Kit</option>
                </select>

                {itemType === 'kit' ? (
                  <select
                    {...register(`sections.${index}.items.${itemIndex}.kitId`)}
                    style={{ ...inputStyle, flex: 1 }}
                  >
                    <option value="">Selecione um kit</option>
                    {kits.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name} — {formatCurrency(k.totalPrice)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    {...register(`sections.${index}.items.${itemIndex}.productId`)}
                    style={{ ...inputStyle, flex: 1 }}
                  >
                    <option value="">Selecione um produto</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatCurrency(p.finalPrice)}{p.unit ? ` / ${p.unit}` : ''}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  inputMode="decimal"
                  aria-label="Quantidade"
                  value={itemQuantity}
                  onChange={(e) =>
                    setValue(`sections.${index}.items.${itemIndex}.quantity`, maskQuantityInput(e.target.value))
                  }
                  placeholder="1"
                  style={{ ...inputStyle, width: 70, flexShrink: 0, borderColor: quantityInvalid ? 'var(--color-danger)' : undefined }}
                />

                {fields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(itemIndex)}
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
              {quantityInvalid && (
                <span style={{ fontSize: '0.75rem', color: 'var(--color-danger)' }}>
                  Informe uma quantidade válida (maior que zero, até 3 casas decimais).
                </span>
              )}
              </div>
            )
          })}

          <button
            type="button"
            onClick={() => append({ type: 'product', productId: '', kitId: '', quantity: '1' })}
            style={{
              background: 'none',
              border: '1px dashed var(--color-neutral-300)',
              padding: '4px var(--space-2)',
              borderRadius: 4,
              cursor: 'pointer',
              color: 'var(--color-primary)',
              fontSize: '0.875rem',
              alignSelf: 'flex-start',
            }}
          >
            + item
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500, whiteSpace: 'nowrap' }}>
                Mão de obra (R$)
              </span>
              <input
                inputMode="numeric"
                value={laborCostStr}
                onChange={(e) => setValue(`sections.${index}.laborCostStr`, maskCurrency(e.target.value))}
                style={{ ...inputStyle, width: 120 }}
                placeholder="0,00"
              />
            </label>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: '0.875rem', color: 'var(--color-success)', fontWeight: 600 }}>
              Subtotal: {formatCurrency(sectionSubtotal)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
