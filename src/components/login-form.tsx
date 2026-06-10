type LoginFormProps = {
  xError?: string;
};

export function LoginForm({ xError }: LoginFormProps) {
  return (
    <div className="w-full">
      <a
        href="/api/x/auth/start"
        className="inline-flex w-full items-center justify-center rounded-lg bg-orange-500 px-6 py-4 text-lg font-semibold text-white transition hover:bg-orange-600 active:scale-95"
      >
        Continue with X
      </a>

      {xError ? (
        <div className="mt-6 rounded-lg border border-orange-300/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-100">
          <p className="font-medium">Login Error</p>
          <p className="mt-1 text-xs opacity-90">Please check your X app settings and try again.</p>
        </div>
      ) : null}
    </div>
  );
}
