import { HardDrive, KeyRound, LayoutGrid, Library, UserRound, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { SideNav } from "@/components/SideNav";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireUser("/dashboard");
  return (
    <div className="container-page grid grid-cols-1 gap-8 py-10 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside>
        <div className="lg:sticky lg:top-24">
          <SideNav
            title="Mi panel"
            items={[
              { href: "/dashboard", label: "Mis apps", icon: <LayoutGrid className="size-4" />, exact: true },
              { href: "/dashboard/library", label: "Mi biblioteca", icon: <Library className="size-4" /> },
              { href: "/dashboard/keys", label: "API keys para IA", icon: <KeyRound className="size-4" /> },
              { href: "/dashboard/storage", label: "Almacenamiento", icon: <HardDrive className="size-4" /> },
              { href: "/dashboard/payouts", label: "Ventas y cobros", icon: <Wallet className="size-4" /> },
              { href: "/dashboard/profile", label: "Perfil", icon: <UserRound className="size-4" /> },
            ]}
          />
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
