"use client";

import { Check, Circle, X } from "lucide-react";

export type PasswordChecks = {
  minLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
};

export function getPasswordChecks(password: string): PasswordChecks {
  return {
    minLength: password.length >= 6,
    hasLetter: /[a-zA-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^a-zA-Z0-9]/.test(password),
  };
}

export function getPasswordScore(password: string): number {
  if (!password) return 0;
  const c = getPasswordChecks(password);
  let score = 0;
  if (c.minLength) score += 1;
  if (password.length >= 10) score += 1;
  if (c.hasLetter) score += 1;
  if (c.hasNumber) score += 1;
  if (c.hasSymbol) score += 1;
  return Math.min(4, score);
}

export function getPasswordLabel(score: number): { text: string; tone: string } {
  if (score <= 0) return { text: "Belum diisi", tone: "idle" };
  if (score === 1) return { text: "Lemah", tone: "weak" };
  if (score === 2) return { text: "Cukup", tone: "fair" };
  if (score === 3) return { text: "Kuat", tone: "good" };
  return { text: "Sangat kuat", tone: "strong" };
}

const RULES: { key: keyof PasswordChecks; label: string; hint?: string }[] = [
  { key: "minLength", label: "Minimal 6 karakter", hint: "wajib" },
  { key: "hasLetter", label: "Mengandung huruf" },
  { key: "hasNumber", label: "Mengandung angka" },
  { key: "hasSymbol", label: "Mengandung simbol (!@#…)" },
];

type Props = {
  password: string;
};

export function PasswordStrength({ password }: Props) {
  const checks = getPasswordChecks(password);
  const score = getPasswordScore(password);
  const meta = getPasswordLabel(score);
  const typing = password.length > 0;

  return (
    <div className="pwd-meter" aria-live="polite">
      <div className="pwd-meter__head">
        <span className="pwd-meter__title">Kekuatan password</span>
        <span className={`pwd-meter__badge pwd-meter__badge--${meta.tone}`}>{meta.text}</span>
      </div>

      <div className="pwd-meter__bars" role="meter" aria-valuenow={score} aria-valuemin={0} aria-valuemax={4}>
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`pwd-meter__bar ${typing && score >= i ? `is-on is-${meta.tone}` : ""}`}
          />
        ))}
      </div>

      <ul className="pwd-meter__rules">
        {RULES.map((rule) => {
          const ok = checks[rule.key];
          const state = !typing ? "idle" : ok ? "ok" : "miss";
          return (
            <li key={rule.key} className={`pwd-meter__rule is-${state}`}>
              <span className="pwd-meter__rule-icon" aria-hidden>
                {!typing ? (
                  <Circle className="h-3 w-3" />
                ) : ok ? (
                  <Check className="h-3 w-3" strokeWidth={3} />
                ) : (
                  <X className="h-3 w-3" strokeWidth={3} />
                )}
              </span>
              <span>
                {rule.label}
                {rule.hint ? <em> · {rule.hint}</em> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
