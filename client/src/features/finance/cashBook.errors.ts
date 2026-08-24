import type { AxiosError } from 'axios'

export function getCashBookRequestErrorMessage(error: unknown): string {
  const axiosError = error as AxiosError<{ error?: string; code?: string }>
  const code = axiosError.response?.data?.code

  if (code === 'AUTOMATIC_TRANSACTION') {
    return 'Este lançamento é automático e não pode ser alterado manualmente.'
  }

  if (code === 'NOT_FOUND') {
    return 'Lançamento não encontrado.'
  }

  if (code === 'VALIDATION_ERROR') {
    return 'Os dados enviados são inválidos. Revise os campos e tente novamente.'
  }

  return axiosError.response?.data?.error ?? 'Não foi possível salvar o lançamento.'
}
