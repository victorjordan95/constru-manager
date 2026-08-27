import { useEffect, useMemo, useRef, useState } from 'react'
import { Pagination } from './Pagination'

const MOBILE_QUERY = '(max-width: 767px)'

/** Mobile accumulates every page loaded so far; desktop shows one page. */
export function sliceForPage<T>(items: T[], page: number, pageSize: number, isMobile: boolean): T[] {
  return isMobile ? items.slice(0, page * pageSize) : items.slice((page - 1) * pageSize, page * pageSize)
}

/**
 * Desktop keeps numbered pages; mobile switches to infinite scroll — the slice
 * grows when the sentinel below the list scrolls into view.
 *
 * ponytail: the whole list is already in memory, so "loading more" is just a
 * bigger slice — no query rework, no virtualization.
 */
export function usePagedList<T>(items: T[], pageSize: number) {
  const [page, setPage] = useState(1)
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches,
  )
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY)
    const onChange = () => {
      setIsMobile(mql.matches)
      setPage(1)
    }
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  // The list can shrink under us (a filter, a delete, a refetch). Without this
  // the page number outlives the pages and the user stares at an empty table.
  const safePage = Math.min(page, Math.max(1, Math.ceil(items.length / pageSize)))

  const visible = useMemo(
    () => sliceForPage(items, safePage, pageSize, isMobile),
    [items, safePage, pageSize, isMobile],
  )

  const hasMore = isMobile && visible.length < items.length

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasMore || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setPage((p) => p + 1)
      },
      { rootMargin: '240px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, visible.length])

  const pager = isMobile ? (
    hasMore ? <div ref={sentinelRef} style={{ height: 1 }} aria-hidden /> : null
  ) : (
    <Pagination total={items.length} page={safePage} pageSize={pageSize} onPageChange={setPage} />
  )

  return { visible, page: safePage, setPage, pager }
}
