import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Spinner } from "@/components/ui/spinner";

// Shared page shell primitives. Every page composes the same blocks; these
// components are the single DOM shape for each so CSS can lean on them.
// Visual styling lives in styles/signal-box.css (.page-heading, .section-title,
// ...); controls come from shadcn/ui (components/ui), themed in style.css.

/**
 * Page header: a back link when the page sits under another, the title, an
 * optional lede and actions, and an optional facts row (seed, node, time).
 */
export function PageHeading({
  id,
  title,
  lede,
  actions,
  back,
  meta,
  actionsLive,
}: {
  id: string;
  title: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  meta?: ReactNode;
  actionsLive?: "polite" | "assertive";
}) {
  return (
    <header className="page-heading">
      {back && <a className="back-link" href={back.href}>{back.label}</a>}
      <div className="page-heading-row">
        <div className="page-heading-text">
          <h1 id={id}>{title}</h1>
          {lede && <p className="lede">{lede}</p>}
        </div>
        {actions && <div className="heading-actions" {...(actionsLive ? { "aria-live": actionsLive } : {})}>{actions}</div>}
      </div>
      {meta && <div className="page-heading-meta">{meta}</div>}
    </header>
  );
}

/** Standalone section header outside a panel: h2 + muted note + optional action. */
export function SectionTitle({
  title,
  note,
  action,
  className,
}: {
  title: string;
  note?: ReactNode;
  /** Right-side control, e.g. a show/hide disclosure button. */
  action?: ReactNode;
  className?: string;
}) {
  const noteNode = note !== undefined
    && (typeof note === "string" || typeof note === "number" ? <span>{note}</span> : note);
  return (
    <div className={`section-title${className ? ` ${className}` : ""}`}>
      <h2>{title}</h2>
      {action !== undefined
        ? <div className="section-title-end">{noteNode}{action}</div>
        : noteNode}
    </div>
  );
}

/** Header inside a panel: h2 + muted note, baseline aligned. */
export function PanelTitle({
  title,
  note,
  action,
  eyebrow,
  id,
  tone,
  className,
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  eyebrow?: string;
  id?: string;
  tone?: "pdes" | "soc";
  className?: string;
}) {
  const classes = ["panel-title", tone ? `panel-title--${tone}` : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <div className={classes}>
      <div className="panel-title-main">
        {eyebrow && <p className="panel-kicker">{eyebrow}</p>}
        <h2 id={id}>{title}</h2>
      </div>
      {note && <span>{note}</span>}
      {action}
    </div>
  );
}

type NoticeKind = "error" | "warning" | "info";

const NOTICE_VARIANT = { error: "danger", warning: "caution", info: "active" } as const;

/** Inline message banner. Errors are role="alert", everything else role="status". */
export function Notice({
  kind,
  children,
  className,
}: {
  kind: NoticeKind;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Alert
      variant={NOTICE_VARIANT[kind]}
      className={`notice${className ? ` ${className}` : ""}`}
      role={kind === "error" ? "alert" : "status"}
    >
      <div>{children}</div>
    </Alert>
  );
}

/**
 * A titled section that opens and closes: the title, a muted note beside it,
 * and a chevron that turns. Built on shadcn's Collapsible; the content is
 * mounted only while open.
 */
export function Disclosure({
  title,
  note,
  open,
  defaultOpen = false,
  onOpenChange,
  children,
  className,
}: {
  title: ReactNode;
  note?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  const [inner, setInner] = useState(defaultOpen);
  const isOpen = open ?? inner;
  const change = (next: boolean) => { if (open === undefined) setInner(next); onOpenChange?.(next); };
  return (
    <Collapsible open={isOpen} onOpenChange={change} className={`disclosure-block${className ? ` ${className}` : ""}`}>
      <CollapsibleTrigger className="group/disclosure flex w-full cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1 rounded-sm text-left text-base font-bold focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 translate-y-0.5 self-start transition-transform duration-150 group-data-[state=open]/disclosure:rotate-90" />
        <span>{title}</span>
        {note && <span className="text-sm font-medium text-muted-foreground">{note}</span>}
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-4">{children}</CollapsibleContent>
    </Collapsible>
  );
}

/** An empty or failed view: what happened, and what to do next. */
export function EmptyState({
  icon,
  title,
  children,
  className,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`empty-state${className ? ` ${className}` : ""}`}>
      {icon}
      <strong>{title}</strong>
      {children}
    </div>
  );
}

/** A quiet line while data loads. */
export function LoadingState({ children }: { children: string }) {
  return (
    <div className="loading-state" role="status">
      <Spinner aria-hidden="true" />
      {children}…
    </div>
  );
}

export type StatItem = {
  /** Small muted label above the value. */
  label: ReactNode;
  /** Primary stat value. */
  value: ReactNode;
  /** Muted annotation rendered after the value inside the same dd. */
  small?: ReactNode;
  /** Extra row under the value (styled by the variant, e.g. <em>). */
  note?: ReactNode;
  /** Span the full strip width (meta params rows). */
  wide?: boolean;
  /** Tone classes for value coloring (count-warn / count-bad style hooks live with the variant). */
  tone?: "warn" | "bad";
  /** Extra class on the item wrapper. */
  className?: string;
  /** Extra class on the dd element (e.g. "time-value"). */
  valueClassName?: string;
};

/**
 * Horizontal stat strip. Replaces the five hand-rolled variants
 * (summary-strip, meta-strip, traffic-tiles, pdes-summary-grid, attack-metrics)
 * with one DOM shape; `variant` keeps each page's original look via CSS modifiers.
 */
export function StatStrip({
  items,
  variant,
  className,
  extra,
  live,
}: {
  items: StatItem[];
  variant: "summary" | "meta" | "tiles" | "pdes" | "soc";
  className?: string;
  /** Trailing node inside the strip (e.g. the cluster refresh-state chip). */
  extra?: ReactNode;
  live?: boolean;
}) {
  return (
    <dl
      className={`stat-strip stat-strip--${variant}${className ? ` ${className}` : ""}`}
      {...(live ? { "aria-live": "polite" as const } : {})}
    >
      {items.map((item, index) => (
        <div
          className={`stat-item${item.wide ? " stat-wide" : ""}${item.tone ? ` tone-${item.tone}` : ""}${item.className ? ` ${item.className}` : ""}`}
          key={index}
        >
          <dt>{item.label}</dt>
          <dd className={item.valueClassName}>
            {item.value}
            {item.small !== undefined && <small>{item.small}</small>}
          </dd>
          {item.note !== undefined && item.note}
        </div>
      ))}
      {extra}
    </dl>
  );
}
