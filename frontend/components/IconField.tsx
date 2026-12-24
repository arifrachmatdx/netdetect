import { LucideIcon } from "lucide-react";
import { InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  icon: LucideIcon;
  label: string;
};

export function IconField({ icon: Icon, label, id, className = "", ...rest }: Props) {
  const fieldId = id || label.toLowerCase().replace(/\s+/g, "-");
  return (
    <label className="block space-y-1.5 text-sm font-medium text-slate-400" htmlFor={fieldId}>
      {label}
      <div className="input-shell">
        <span className="input-shell__icon" aria-hidden>
          <Icon className="h-4 w-4" strokeWidth={2} />
        </span>
        <input id={fieldId} className={`input-shell__field ${className}`} {...rest} />
      </div>
    </label>
  );
}
