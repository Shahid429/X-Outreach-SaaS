type LoginFormProps = {
  xError?: string;
};

const ERROR_COPY: Record<string, string> = {
  rate_limited: "Too many sign-in attempts. Wait a few minutes, then try again.",
  x_config_missing: "This workspace is missing its X app credentials. Ask the owner to add them.",
  x_oauth_access_denied: "You declined access on X. Sign in again and choose Authorize app to continue.",
  x_oauth_state_mismatch: "That sign-in link expired. Start again from here.",
};

export function LoginForm({ xError }: LoginFormProps) {
  return (
    <div>
      {xError ? (
        <p role="alert" className="mb-5 border-l-4 border-[#ff7a70] bg-ink-raised px-4 py-3 text-sm leading-6">
          {ERROR_COPY[xError] ?? "X couldn't complete the sign-in. Try again, or check the X app's callback URL."}
        </p>
      ) : null}
      <a href="/api/x/auth/start" className="btn-primary h-12 w-full px-6 text-base sm:w-auto">
        Sign in with X
      </a>
    </div>
  );
}
