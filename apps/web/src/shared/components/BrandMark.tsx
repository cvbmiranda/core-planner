interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'h-8 w-8' }: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      aria-hidden="true"
      className={className}
    >
      <rect width="512" height="512" rx="112" fill="#0f172a" />
      <rect x="44" y="44" width="424" height="424" rx="92" fill="#1e293b" />
      <path
        d="M366 177 A134 134 0 1 0 366 335"
        fill="none"
        stroke="#6366f1"
        strokeWidth="48"
        strokeLinecap="round"
      />
      <circle cx="354" cy="256" r="34" fill="#10b981" />
    </svg>
  );
}
