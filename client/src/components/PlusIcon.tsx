/** Drawn plus for "new" actions; replaces the typed "+" glyph so every create button shares one icon. */
export function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      style={{ flex: 'none', marginRight: 6, verticalAlign: '-3px' }}
    >
      <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
    </svg>
  )
}
