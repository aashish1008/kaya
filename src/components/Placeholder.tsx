import './Placeholder.css';

/** Temporary card shown until a tab's real screen is built. */
export function Placeholder({ children }: { children: string }) {
  return (
    <section className="placeholder" aria-label="Coming soon">
      <p className="placeholder__title">Coming soon</p>
      <p className="placeholder__body">{children}</p>
    </section>
  );
}
