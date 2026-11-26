export function BagIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M8 7V6a4 4 0 0 1 8 0v1" />
      <path d="m6 8 1.2-1h9.6l1.2 1 1 12H5l1-12Z" />
      <path d="M6 8h12v4H6z" />
      <circle cx="12" cy="10" r="1.35" />
      <path d="M12 11.35v1.15" />
    </svg>
  );
}
