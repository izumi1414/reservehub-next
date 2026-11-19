export function SubmitButton({
  pending,
  pendingLabel,
  disabled,
  children,
  className = "",
}: {
  pending: boolean;
  pendingLabel: string;
  disabled: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className={`h-9 w-full rounded-md bg-blue-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300 disabled:hover:bg-blue-300 ${className}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
