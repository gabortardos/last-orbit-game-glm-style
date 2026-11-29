/**
 * The Last Orbit brand mark (QA-G-013 feedback: the pictogram-brand read as a low-res
 * eyeball at small sizes). A clean vector "last lap": one elliptical orbit + the flagship
 * dot on the final arc, drawn at any size via currentColor so the top bar, hero and
 * ceremony share one mark. Pure UI — no game rules touched.
 */
export default function BrandMark({ size = 34, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      className={`brandmark ${className}`}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {/* the orbit — an ellipse tilted like a ring seen edge-on */}
      <ellipse cx="24" cy="26" rx="21" ry="8.5" transform="rotate(-16 24 26)" stroke="currentColor" strokeWidth="2.6" />
      {/* the star at the focus */}
      <circle cx="24" cy="26" r="4.4" fill="currentColor" />
      {/* the flagship on its last lap + a short motion tail */}
      <circle cx="7.4" cy="17.4" r="3.2" fill="currentColor" />
      <path d="M13.5 14.8 L19.5 11.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
    </svg>
  );
}
