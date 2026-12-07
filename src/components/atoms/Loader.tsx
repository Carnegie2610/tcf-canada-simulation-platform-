type SpinnerSize = "xs" | "sm" | "md" | "lg";

const spinnerSizes: Record<SpinnerSize, string> = {
  xs: "h-3.5 w-3.5 border-2",
  sm: "h-4 w-4 border-2",
  md: "h-8 w-8 border-[3px]",
  lg: "h-12 w-12 border-4",
};

interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
}

/** Inline spinner — inherits text colour so it works inside any button. */
export function Spinner({ size = "sm", className = "" }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label="Chargement"
      className={`inline-block shrink-0 animate-spin rounded-full border-current border-r-transparent opacity-80 ${spinnerSizes[size]} ${className}`}
    />
  );
}

interface LoaderProps {
  /** Main message, e.g. "Chargement…" or "Évaluation en cours…". */
  label?: string;
  /** Optional secondary line, for long waits (AI scoring takes 15–45 s). */
  hint?: string;
  /** "page" fills the content area; "inline" sits inside a card. */
  variant?: "page" | "inline";
}

/**
 * Branded loading indicator: a ring in the brand colours with a pulsing core,
 * so users can tell at a glance that something is actually happening.
 */
export function Loader({ label = "Chargement…", hint, variant = "page" }: LoaderProps) {
  const wrapper =
    variant === "page"
      ? "flex min-h-[60vh] w-full items-center justify-center px-4"
      : "flex w-full items-center justify-center py-6";

  return (
    <div className={wrapper} role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="relative h-14 w-14">
          <span className="absolute inset-0 rounded-full border-4 border-[var(--slate-800)]" />
          <span className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-[var(--brand-red)] border-r-blue-500" />
          <span className="absolute inset-[18px] animate-pulse rounded-full bg-[var(--brand-red)]/70" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--slate-400)]">
          {label}
        </p>
        {hint && <p className="max-w-xs text-xs text-[var(--slate-500)]">{hint}</p>}
      </div>
    </div>
  );
}
