interface CampusLiftMarkProps {
  size?: number;
}

/** Brand mark directly adopting Examify's #172A46 frame, #F7E64A highlight bar, and #E04F5F route stroke. */
export function CampusLiftMark({ size = 30 }: CampusLiftMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 54 54"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="6" y="30" width="42" height="12" rx="3" fill="#f7e64a" />
      <rect x="10" y="10" width="32" height="32" rx="5" stroke="#172a46" strokeWidth="3.4" />
      <path
        d="M17 26l7 7 16-19"
        stroke="#e04f5f"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
