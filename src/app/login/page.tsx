import type { Metadata } from "next";
import { AuthFrame } from "../../components/layout/auth-frame";
import { LoginForm } from "../../components/login-form";

export const metadata: Metadata = { title: "Sign in" };

type LoginPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const xErrorParam = params?.error;
  const xError = Array.isArray(xErrorParam) ? xErrorParam[0] : xErrorParam;

  return (
    <AuthFrame
      title="Run your X message campaigns from one place."
      description="Sign in with the X account you want to send from. You can add more accounts later, and disconnect any of them at any time."
    >
      <LoginForm xError={xError} />
    </AuthFrame>
  );
}
