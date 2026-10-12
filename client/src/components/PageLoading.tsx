export function PageLoading() {
  return (
    <div className="page-loading" aria-busy="true" aria-label="Carregando">
      <div className="page-loading__bar" style={{ width: '65%' }} />
      <div className="page-loading__bar" />
      <div className="page-loading__bar" />
    </div>
  )
}

/** Inline placeholder for a single value (a count, a label) while it loads. */
export function SkeletonText({ width }: { width: number | string }) {
  return <span className="skeleton-text" aria-hidden="true" style={{ width }} />
}
