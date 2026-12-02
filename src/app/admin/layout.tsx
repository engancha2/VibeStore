import { ChartColumn, AppWindow, Flag, HardDrive, MessageSquare, Plug, Settings, Users, Wallet } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { SideNav } from "@/components/SideNav";

export const metadata = { title: { default: "Admin", template: "%s · Admin" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const [pending, openReports] = await Promise.all([
    db.app.count({ where: { status: "PENDING" } }),
    db.report.count({ where: { status: "open" } }),
  ]);
  return (
    <div className="container-page grid grid-cols-1 gap-8 py-10 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside>
        <div className="lg:sticky lg:top-24">
          <SideNav
            title="Administración"
            items={[
              { href: "/admin", label: "Resumen", icon: <ChartColumn className="size-4" />, exact: true },
              {
                href: "/admin/apps",
                label: pending ? `Apps (${pending} pendientes)` : "Apps",
                icon: <AppWindow className="size-4" />,
              },
              {
                href: "/admin/reports",
                label: openReports ? `Denuncias (${openReports})` : "Denuncias",
                icon: <Flag className="size-4" />,
              },
              { href: "/admin/users", label: "Usuarios", icon: <Users className="size-4" /> },
              { href: "/admin/reviews", label: "Reseñas", icon: <MessageSquare className="size-4" /> },
              { href: "/admin/sales", label: "Ventas", icon: <Wallet className="size-4" /> },
              { href: "/admin/plans", label: "Planes", icon: <HardDrive className="size-4" /> },
              { href: "/admin/integrations", label: "Integraciones", icon: <Plug className="size-4" /> },
              { href: "/admin/settings", label: "Ajustes", icon: <Settings className="size-4" /> },
            ]}
          />
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
