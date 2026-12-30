import React from "react";

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  status?: React.ReactNode;
  children: React.ReactNode;
}

export function FormField({
  label,
  htmlFor,
  hint,
  status,
  children,
}: FormFieldProps) {
  return (
    <div className="form-field-row py-[var(--space-3)] border-b border-[var(--color-border)] last:border-b-0">
      <div className="space-y-[var(--space-1)]">
        <div className="flex flex-wrap items-center gap-[var(--space-2)]">
          {htmlFor ? (
            <label
              htmlFor={htmlFor}
              className="text-[length:var(--text-sm)] font-medium text-[var(--color-text)]"
            >
              {label}
            </label>
          ) : (
            <span className="text-[length:var(--text-sm)] font-medium text-[var(--color-text)]">
              {label}
            </span>
          )}
          {status}
        </div>
        {hint && (
          <p className="text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
            {hint}
          </p>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
