import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { GlobalHeader } from "@/components/dashboard/global-header";
import { RouteBar } from "@/components/dashboard/route-bar";
import { Sidebar } from "@/components/dashboard/sidebar";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return (
    <div>
      <GlobalHeader profileName={profile.name} profileRole={profile.role} />
      <Sidebar profileName={profile.name} profileRole={profile.role} />
      <div className="pt-[52px] pl-[50px] transition-[padding] duration-150">
        <RouteBar />
        <main className="h-[calc(100dvh-80px)] overflow-y-auto bg-[var(--bg-app)] p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
