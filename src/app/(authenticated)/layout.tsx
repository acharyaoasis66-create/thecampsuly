import { AppShell } from "@/app/components/app-shell";
import { getAuthenticatedAppContext } from "@/lib/supabase/authenticated-app-context";

export interface AuthenticatedLayoutProps {
  readonly children: React.ReactNode;
}

export default async function AuthenticatedLayout({ children }: AuthenticatedLayoutProps) {
  const { profile } = await getAuthenticatedAppContext();
  return <AppShell profile={profile} active={null}>{children}</AppShell>;
}
