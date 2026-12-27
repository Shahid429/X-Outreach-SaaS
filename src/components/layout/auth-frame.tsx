import Image from "next/image";
import { Logo } from "./logo";

/** Shared frame for the two screens outside the workspace: unlock and sign in. */
export function AuthFrame({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <main className="on-ink relative flex min-h-screen flex-col overflow-hidden bg-ink px-6 py-8 text-bone sm:px-12 lg:px-20 lg:py-12">
      <Image
        src="/brand/mark-on-ink-large.webp"
        alt=""
        width={1100}
        height={1028}
        priority
        className="pointer-events-none absolute right-[5vw] top-1/2 hidden w-[42vw] max-w-3xl -translate-y-1/2 lg:block"
      />
      <Logo className="relative h-10 w-auto self-start" />
      <div className="relative my-auto w-full max-w-md py-16">
        <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-5 text-base leading-7 text-bone/70">{description}</p>
        <div className="mt-9">{children}</div>
      </div>
    </main>
  );
}
