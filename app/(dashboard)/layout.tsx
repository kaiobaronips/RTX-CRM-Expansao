import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return (
    <div className="flex min-h-screen">
      <Sidebar profileName={profile.name} profileRole={profile.role} />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <main className="flex-1 bg-[var(--bg-app)] bg-dot-grid">{children}</main>
      </div>
    </div>
  );
}
