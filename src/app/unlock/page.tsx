import type { Metadata } from "next";
import { AuthFrame } from "../../components/layout/auth-frame";
import { UnlockForm } from "../../components/unlock-form";

export const metadata: Metadata = { title: "Unlock" };

type UnlockPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function UnlockPage({ searchParams }: UnlockPageProps) {
  const params = await searchParams;
  const nextParam = params?.next;
  const next = (Array.isArray(nextParam) ? nextParam[0] : nextParam) || "/dashboard";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  return (
    <AuthFrame title="This workspace is private." description="Enter the workspace password to continue.">
      <UnlockForm next={safeNext} />
    </AuthFrame>
  );
}
