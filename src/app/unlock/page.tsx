import { UnlockForm } from "../../components/unlock-form";

type UnlockPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function UnlockPage({ searchParams }: UnlockPageProps) {
  const params = await searchParams;
  const nextParam = params?.next;
  const next = (Array.isArray(nextParam) ? nextParam[0] : nextParam) || "/dashboard";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-black px-6 py-12">
      <div className="flex w-full max-w-md flex-col items-center text-center">
        <div className="mb-12 flex items-center justify-center gap-2">
          <div className="flex items-center gap-1 font-space-grotesk">
            <span className="text-4xl font-bold text-white">BLACK</span>
            <span className="h-10 w-1 bg-orange-500" />
            <span className="text-4xl font-bold text-white">WALL</span>
          </div>
        </div>

        <p className="mb-12 text-sm uppercase tracking-widest text-gray-400">
          Enter the password to continue
        </p>

        <UnlockForm next={safeNext} />
      </div>
    </main>
  );
}
