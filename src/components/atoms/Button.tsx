import Link from "next/link";
import { type ButtonHTMLAttributes } from "react";
import { Spinner } from "@/components/atoms/Loader";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Text shown while loading. Defaults to the button's own label. */
  loadingText?: string;
  href?: string;
}

const variantStyles: Record<Variant, string> = {
  primary: "bg-[var(--brand-red)] hover:bg-red-600 text-white shadow-lg shadow-red-900/30",
  secondary: "bg-[var(--slate-800)] hover:bg-[var(--slate-700)] text-[var(--slate-200)] border border-[var(--slate-700)]",
  ghost: "text-[var(--slate-300)] hover:text-[var(--slate-200)]",
};

const sizeStyles: Record<Size, string> = {
  sm: "px-3 py-1.5 text-xs rounded-md",
  md: "px-5 py-2.5 text-sm rounded-lg",
  lg: "px-8 py-4 text-base rounded-xl",
};

const base =
  "inline-flex items-center justify-center font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--brand-red)] disabled:opacity-50 cursor-pointer";

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  loadingText,
  href,
  className = "",
  children,
  disabled,
  ...props
}: ButtonProps) {
  const classes = `${base} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;

  const content = loading ? (
    <span className="flex items-center gap-2">
      <Spinner size="sm" />
      {loadingText ?? children}
    </span>
  ) : (
    children
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    );
  }

  return (
    <button className={classes} disabled={disabled || loading} aria-busy={loading} {...props}>
      {content}
    </button>
  );
}
