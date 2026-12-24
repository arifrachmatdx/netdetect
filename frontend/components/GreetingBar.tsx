"use client";

import { ReactNode, useEffect, useState } from "react";
import { Radio } from "lucide-react";
import { displayName, formatWibClock, formatWibDate, getWibGreeting } from "@/lib/wib";

type Props = {
  user?: { full_name?: string; email?: string } | null;
  actions?: ReactNode;
};

export function GreetingBar({ user, actions }: Props) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!now) {
    return <div className="h-[7.5rem] animate-pulse rounded-2xl bg-white/5" />;
  }

  const greet = getWibGreeting(now);
  const name = displayName(user);
  const clock = formatWibClock(now);
  const [hh, mm, ss] = clock.split(":");

  return (
    <div className="greeting-stack animate-fade-in">
      <div className="greeting-bar__clock" aria-live="polite">
        <div className="greeting-bar__time mono" title="Waktu WIB">
          <span className="greeting-bar__unit">{hh}</span>
          <span className="greeting-bar__colon" aria-hidden>
            :
          </span>
          <span className="greeting-bar__unit">{mm}</span>
          <span className="greeting-bar__colon" aria-hidden>
            :
          </span>
          <span className="greeting-bar__unit greeting-bar__sec">{ss}</span>
        </div>
        <p className="greeting-bar__meta">
          <span className="greeting-bar__date">{formatWibDate(now)}</span>
          <span aria-hidden>·</span>
          <span>WIB</span>
        </p>
      </div>

      <header className="greeting-bar">
        <div className="greeting-bar__identity">
          <div className="greeting-bar__mark" aria-hidden>
            <Radio className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="greeting-bar__brand">NetDetect</p>
            <h1 className="greeting-bar__hello">
              {greet}, <span>{name}</span>
            </h1>
          </div>
        </div>

        {actions ? <div className="greeting-bar__actions">{actions}</div> : null}
      </header>
    </div>
  );
}
