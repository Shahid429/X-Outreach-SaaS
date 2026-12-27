import { redirect } from "next/navigation";
import { AppShell } from "../../components/layout/app-shell";
import { ToastProvider } from "../../components/ui/toast";
import { getXAuthContext } from "../../lib/auth/x-auth-context";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const auth = await getXAuthContext();
  if (!auth) {
    redirect("/login");
  }

  return (
    <ToastProvider>
      <AppShell username={auth.username}>{children}</AppShell>
    </ToastProvider>
  );
}
