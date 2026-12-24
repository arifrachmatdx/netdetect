"use client";

type Props = {
  /** Full viewport overlay (default). Use false for in-layout panel. */
  fullScreen?: boolean;
  className?: string;
};

/** Modern tech loader — no text, motion only. */
export function LoadingScreen({ fullScreen = true, className = "" }: Props) {
  return (
    <div
      className={`loading-screen ${fullScreen ? "loading-screen--full" : ""} ${className}`}
      role="status"
      aria-busy="true"
      aria-label="Memuat"
    >
      <div className="loading-screen__stage" aria-hidden>
        <span className="loading-screen__grid" />
        <span className="loading-screen__glow" />
        <span className="loading-screen__orbit loading-screen__orbit--outer" />
        <span className="loading-screen__orbit loading-screen__orbit--mid" />
        <span className="loading-screen__orbit loading-screen__orbit--inner" />
        <span className="loading-screen__spinner loading-screen__spinner--a">
          <span className="loading-screen__dot loading-screen__dot--a" />
        </span>
        <span className="loading-screen__spinner loading-screen__spinner--b">
          <span className="loading-screen__dot loading-screen__dot--b" />
        </span>
        <span className="loading-screen__spinner loading-screen__spinner--c">
          <span className="loading-screen__dot loading-screen__dot--c" />
        </span>
        <span className="loading-screen__beam" />
        <span className="loading-screen__core">
          <span className="loading-screen__core-pulse" />
        </span>
      </div>
    </div>
  );
}
