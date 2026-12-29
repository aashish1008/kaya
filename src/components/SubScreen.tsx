import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import './screen.css';

type Props = {
  title: string;
  eyebrow?: string | undefined;
  /** Where Back goes; default: browser back. */
  backTo?: string | undefined;
  backLabel?: string;
  /** Back goes back in history when there is one (backTo only for a direct link). */
  historyBack?: boolean;
  /** Sticky bottom buttons. */
  actions?: ReactNode;
  /** Runs instead of going back; call `goBack` to go (e.g. after asking "Discard plate?"). */
  onBack?: (goBack: () => void) => void;
  children: ReactNode;
};

/** A pushed screen (no tab bar): back button, eyebrow, 26 px title, sticky bottom actions. */
export function SubScreen({
  title,
  eyebrow,
  backTo,
  backLabel = 'Back',
  historyBack = false,
  actions,
  onBack,
  children,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = () => {
    if (historyBack && location.key !== 'default') navigate(-1);
    else if (backTo) navigate(backTo, historyBack ? { replace: true } : undefined);
    else navigate(-1);
  };
  const back = () => (onBack ? onBack(goBack) : goBack());
  const heading = useRef<HTMLHeadingElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const hasActions = actions != null;
  // The toast sits just above the bottom buttons (pushed screens have no tab bar).
  useEffect(() => {
    const el = actionsRef.current;
    if (!hasActions || !el) return;
    const root = document.documentElement.style;
    const place = () =>
      root.setProperty('--toast-bottom', `${Math.round(el.getBoundingClientRect().height) + 8}px`);
    place();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.removeProperty('--toast-bottom');
    };
  }, [hasActions]);
  useEffect(() => {
    heading.current?.focus();
  }, [title]);
  return (
    <div className="sub">
      <main className="sub__body">
        <div className="sub__head">
          <button type="button" className="back-btn" aria-label={backLabel} onClick={back}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <div className="sub__head-text">
            {eyebrow ? <p className="sub__eyebrow">{eyebrow}</p> : null}
            <h1 className="sub__title" ref={heading} tabIndex={-1}>
              {title}
            </h1>
          </div>
        </div>
        {children}
      </main>
      {actions ? (
        <div className="bottom-actions" ref={actionsRef}>
          {actions}
        </div>
      ) : null}
    </div>
  );
}

type RowProps = {
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  tone?: 'accent' | 'good' | 'muted' | undefined;
  onClick?: (() => void) | undefined;
  label?: string;
  disabled?: boolean;
};

/** A row in a list card: title + sub on the left, value on the right (mockup pattern). */
export function ListRow({ title, sub, value, tone, onClick, label, disabled }: RowProps) {
  const body = (
    <>
      <span className="list-row__main">
        <span className="list-row__title">{title}</span>
        {sub ? <span className="list-row__sub">{sub}</span> : null}
      </span>
      {value != null ? (
        <span className={`list-row__value${tone ? ` tone-${tone}` : ''}`}>{value}</span>
      ) : null}
    </>
  );
  return onClick ? (
    <button
      type="button"
      className="list-row"
      onClick={onClick}
      aria-label={label}
      disabled={disabled}
    >
      {body}
    </button>
  ) : (
    <div className="list-row">{body}</div>
  );
}

/** List card with dividers between rows. */
export function ListCard({
  title,
  children,
  accent = false,
  label,
}: {
  title?: string;
  children: ReactNode[];
  accent?: boolean;
  label?: string;
}) {
  const rows = children.filter(Boolean);
  return (
    <section
      className={`list-card${accent ? ' list-card--accent' : ''}`}
      aria-label={label ?? title}
    >
      {title ? <span className="list-card__title">{title}</span> : null}
      {rows.map((row, i) => (
        <div key={i} style={{ display: 'contents' }}>
          {/* Plain lists have dividers; titled summary cards (e.g. "This week so far") don't. */}
          {i > 0 && !title ? <div className="list-card__divider" aria-hidden="true" /> : null}
          {row}
        </div>
      ))}
    </section>
  );
}
