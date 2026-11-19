import type { ComponentProps } from "react";

type TextAreaFieldProps = ComponentProps<"textarea"> & { label: string; hint?: string };

export function TextAreaField({ label, hint, id, ...props }: TextAreaFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-600">
        {label}
      </label>
      <textarea
        id={id}
        aria-describedby={hintId}
        className="mt-2 block min-h-28 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        {...props}
      />
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}
