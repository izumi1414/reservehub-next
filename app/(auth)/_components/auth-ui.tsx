export function AuthLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-6 w-6 text-sky-600"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" />
      </svg>
      <span className="text-lg font-bold tracking-tight">ReserveHub</span>
    </div>
  );
}

export function AuthTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="mt-4 text-center text-xl font-bold">{children}</h1>;
}
