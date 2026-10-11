import { Helmet } from 'react-helmet-async'

/** Archivo variable (width 62–125) for brand-register screens; the app shell does not load it. */
export function BrandFonts() {
  return (
    <Helmet>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,300..900&display=swap" />
    </Helmet>
  )
}

/** Brand mark: a solid L plus five smaller blocks. Color comes from `currentColor`. */
export function CantrusMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3h5v13h13v5H3z" fill="currentColor" />
      <path d="M11 3h2v2h-2zM15 3h2v2h-2zM19 3h2v2h-2zM19 7h2v2h-2zM19 11h2v2h-2z" fill="currentColor" opacity=".55" />
    </svg>
  )
}
