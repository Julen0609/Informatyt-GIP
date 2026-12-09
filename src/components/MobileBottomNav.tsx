"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Users,
  Plus,
  Laptop,
  Package
} from "lucide-react";

export default function MobileBottomNav() {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    {
      name: "Interventions",
      path: "/interventions",
      icon: Briefcase,
      isCenter: false
    },
    {
      name: "Clients",
      path: "/clients",
      icon: Users,
      isCenter: false
    },
    {
      name: "Nouveau",
      path: "/",
      icon: Plus,
      isCenter: true
    },
    {
      name: "Appareils",
      path: "/materiel",
      icon: Laptop,
      isCenter: false
    },
    {
      name: "Catalogue",
      path: "/catalogue",
      icon: Package,
      isCenter: false
    }
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#161b22]/95 backdrop-blur-xl border-t border-[#30363d] md:hidden px-2 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-2xl">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.path === "/" ? pathname === "/" : pathname.startsWith(item.path);

        if (item.isCenter) {
          return (
            <Link
              key={item.path}
              href={item.path}
              onDoubleClick={(e) => {
                e.preventDefault();
                sessionStorage.removeItem("gip_new_intervention_draft");
                window.location.href = "/";
              }}
              title="Double-clic pour réinitialiser et créer une nouvelle intervention"
              className="relative -top-3.5 flex flex-col items-center group cursor-pointer select-none"
            >
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 ${
                  isActive
                    ? "bg-gradient-to-tr from-blue-500 to-indigo-600 text-white ring-4 ring-blue-500/30 scale-105 shadow-blue-500/40"
                    : "bg-gradient-to-tr from-blue-600 to-indigo-600 text-white hover:scale-105 shadow-blue-900/50"
                }`}
              >
                <Plus className="w-6 h-6" strokeWidth={2.5} />
              </div>
              <span className="text-[10px] font-bold text-blue-400 mt-0.5 tracking-tight">
                Nouveau
              </span>
            </Link>
          );
        }

        return (
          <Link
            key={item.path}
            href={item.path}
            onDoubleClick={(e) => {
              if (item.path === "/interventions") {
                e.preventDefault();
                router.push("/interventions?tab=paiements");
              }
            }}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all duration-150 cursor-pointer ${
              isActive
                ? "text-blue-400 font-bold scale-105"
                : "text-[#8b949e] hover:text-white"
            }`}
          >
            <div
              className={`p-1 rounded-lg transition-colors ${
                isActive ? "bg-blue-500/15" : "bg-transparent"
              }`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-medium mt-0.5 tracking-tight">
              {item.name}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
