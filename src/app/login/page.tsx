import { LoginForm } from "../../components/login-form";

type LoginPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const xErrorParam = params?.error;
  const xError = Array.isArray(xErrorParam) ? xErrorParam[0] : xErrorParam;

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-black px-6 py-12">
      <div className="flex w-full max-w-md flex-col items-center text-center">
        {/* BLACKWALL Logo */}
        <div className="mb-12 flex items-center justify-center gap-2">
          <div className="flex items-center gap-1 font-space-grotesk">
            <span className="text-4xl font-bold text-white">BLACK</span>
            <span className="h-10 w-1 bg-orange-500" />
            <span className="text-4xl font-bold text-white">WALL</span>
          </div>
        </div>

        {/* Tagline */}
        <p className="mb-12 text-sm uppercase tracking-widest text-gray-400">
          Beyond the wall
        </p>

        {/* Login Form */}
        <LoginForm xError={xError} />
      </div>
    </main>
  );
}
