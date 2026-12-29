import { Helmet } from 'react-helmet-async'
import archivoFontUrl from '../assets/fonts/archivo-variable-latin.woff2?url'

/**
 * Archivo variable (width 62–125, weight 400–860) for brand-register screens; the app shell
 * does not load it. Self-hosted (same file Google Fonts served, latin subset) so visitors
 * avoid the fonts.googleapis.com/fonts.gstatic.com connections; weight range narrowed from
 * the default 300–900 to the 400–860 the app actually uses.
 */
export function BrandFonts() {
  return (
    <Helmet>
      <link rel="preload" href={archivoFontUrl} as="font" type="font/woff2" crossOrigin="anonymous" />
      <style>{`
        @font-face {
          font-family: 'Archivo';
          font-style: normal;
          font-weight: 400 860;
          font-stretch: 62% 125%;
          font-display: swap;
          src: url('${archivoFontUrl}') format('woff2');
        }
      `}</style>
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
