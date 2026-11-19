type Props = {
  className?: string;
};

/**
 * Studio seal: a shared-stem J/M ligature inside a brass ring.
 * The monogram inherits text color; the ring stays brass in light and dark.
 */
export function BrandMark({ className = "" }: Props) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="32" cy="32" r="29" stroke="#C6A46A" strokeWidth="2" />
      <path
        d="M27 46.5V14.5l10.4 14L48 14.5v32M27 14.5v32c0 7.2-7.4 8.8-9.2 3.2"
        stroke="currentColor"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="miter"
      />
    </svg>
  );
}
