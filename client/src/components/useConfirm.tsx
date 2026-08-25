import { useState } from 'react'
import { ConfirmModal } from './ConfirmModal'

interface ConfirmOptions {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
}

export function useConfirm() {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)

  function confirm(opts: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => setState({ ...opts, resolve }))
  }

  function handleConfirm() { state?.resolve(true); setState(null) }
  function handleCancel()  { state?.resolve(false); setState(null) }

  const modal = state ? (
    <ConfirmModal
      title={state.title}
      message={state.message}
      confirmLabel={state.confirmLabel}
      danger={state.danger}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
    />
  ) : null

  return { confirm, modal }
}
