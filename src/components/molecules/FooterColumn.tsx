import Link from "next/link";

interface FooterLink {
  label: string;
  href: string;
}

interface FooterColumnProps {
  title: string;
  links: FooterLink[];
  /** Extra list items rendered after the links (e.g. a button). */
  children?: React.ReactNode;
}

export function FooterColumn({ title, links, children }: FooterColumnProps) {
  return (
    <div className="space-y-4">
      <h4 className="font-display text-sm font-bold uppercase tracking-widest text-[var(--slate-400)]">
        {title}
      </h4>
      <ul className="space-y-2.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="text-sm text-[var(--slate-500)] transition-colors hover:text-[var(--slate-200)]"
            >
              {link.label}
            </Link>
          </li>
        ))}
        {children}
      </ul>
    </div>
  );
}
