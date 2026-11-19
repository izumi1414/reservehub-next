import Image from "next/image";
import { AuthLogo } from "./_components/auth-ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-1 items-center justify-center px-4 py-10">
      <Image
        src="/login-background-image.png"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover"
      />
      <main className="relative w-full max-w-[360px] rounded-2xl bg-white/90 p-6 text-slate-900 shadow-xl backdrop-blur-sm">
        <AuthLogo />
        {children}
      </main>
    </div>
  );
}
