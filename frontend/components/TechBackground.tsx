type Props = {
  className?: string;
};

/** Lightweight CSS-only tech atmosphere — no canvas, no continuous JS. */
export function TechBackground({ className = "" }: Props) {
  return (
    <div
      className={`tech-bg pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden
    >
      <div className="tech-bg__base" />
      <div className="tech-bg__orb tech-bg__orb--a" />
      <div className="tech-bg__orb tech-bg__orb--b" />
      <div className="tech-bg__orb tech-bg__orb--c" />
      <div className="tech-bg__grid" />
      <div className="tech-bg__beam" />
      <div className="tech-bg__vignette" />
    </div>
  );
}
