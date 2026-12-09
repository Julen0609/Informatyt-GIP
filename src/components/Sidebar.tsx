"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  Users,
  Laptop,
  BarChart3,
  UserCheck,
  LogOut,
  Plus,
  Settings,
  Briefcase,
  Package,
  Mail,
  PanelLeftClose,
  PanelLeftOpen
} from "lucide-react";
import { useSidebar } from "@/lib/sidebarContext";

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const { isCollapsed, toggleSidebar } = useSidebar();

  useEffect(() => {
    supabase.auth
      .getUser()
      .then(({ data: { user } }) => {
        if (user?.email) {
          setUserEmail(user.email);
        }
      })
      .catch((err) => {
        console.warn("[Sidebar] getUser error:", err);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email || null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const menuItems = [
    { name: "Nouvelle Intervention", path: "/", icon: Plus },
    { name: "Interventions", path: "/interventions", icon: Briefcase },
    { name: "Clients", path: "/clients", icon: Users },
    { name: "Appareils", path: "/materiel", icon: Laptop },
    { name: "Catalogue", path: "/catalogue", icon: Package },
    { name: "Statistiques", path: "/stats", icon: BarChart3 },
    { name: "Techniciens", path: "/technicians", icon: UserCheck },
    { name: "Paramètres", path: "/settings", icon: Settings }
  ];

  return (
    <aside className={`${isCollapsed ? "w-20 p-3" : "w-72 p-6"} bg-[#161b22] border-r border-[#30363d] hidden md:flex flex-col justify-between h-screen fixed left-0 top-0 bottom-0 z-40 transition-all duration-300 select-none`}>
      <div className="space-y-6">
        {/* Brand & Toggle Button */}
        <div className={`flex items-center ${isCollapsed ? "justify-center" : "justify-between"} px-1`}>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-xl text-white shadow-md shadow-blue-900/30 shrink-0">
              <Laptop className="w-5 h-5" />
            </div>
            {!isCollapsed && (
              <div>
                <h1 className="font-bold text-base text-white tracking-wide">GIP - Presta</h1>
                <span className="text-[11px] text-[#8b949e]">Gestion Présentiel</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleSidebar}
            className={`p-1.5 text-[#8b949e] hover:text-white hover:bg-[#21262d] rounded-xl transition-all cursor-pointer ${isCollapsed ? "mt-2" : ""}`}
            title={isCollapsed ? "Déplier le menu (Agrandir)" : "Replier le menu (Gagner de la place)"}
          >
            {isCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation links */}
        <nav className="space-y-1.5">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.path;

            return (
              <Link
                key={item.path}
                href={item.path}
                onDoubleClick={(e) => {
                  if (item.path === "/") {
                    e.preventDefault();
                    sessionStorage.removeItem("gip_new_intervention_draft");
                    window.location.href = "/";
                  } else if (item.path === "/interventions") {
                    e.preventDefault();
                    router.push("/interventions?tab=paiements");
                  }
                }}
                title={
                  item.path === "/"
                    ? "Double-clic pour réinitialiser et créer une nouvelle intervention vierge"
                    : item.path === "/interventions"
                      ? "Double-clic pour ouvrir le Tableau des Factures"
                      : item.name
                }
                className={`w-full flex items-center ${isCollapsed ? "justify-center px-2 py-3" : "gap-3 px-3.5 py-2.5"} rounded-xl text-sm font-semibold transition-all duration-200 select-none ${
                  isActive
                    ? "bg-blue-600 text-white shadow-md shadow-blue-900/30"
                    : "text-[#8b949e] hover:bg-[#21262d] hover:text-white"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!isCollapsed && <span className="truncate text-xs">{item.name}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer / User & Logout */}
      <div className="pt-4 border-t border-[#30363d] space-y-2">
        {userEmail && !isCollapsed && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs font-mono text-[#8b949e]" title={userEmail}>
            <Mail className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="truncate text-white text-[11px] font-medium">{userEmail}</span>
          </div>
        )}
        <button
          onClick={handleSignOut}
          title="Déconnexion"
          className={`w-full flex items-center ${isCollapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3.5 py-2"} rounded-xl text-xs font-semibold text-red-400 hover:bg-red-950/20 hover:text-red-300 transition-all duration-200 cursor-pointer`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!isCollapsed && <span>Déconnexion</span>}
        </button>
      </div>
    </aside>
  );
}
