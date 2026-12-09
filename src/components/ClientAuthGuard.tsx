"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Sidebar from "@/components/Sidebar";
import MobileBottomNav from "@/components/MobileBottomNav";
import { LogOut, Loader, Lock } from "lucide-react";
import { trackRoute } from "@/lib/navigationHistory";
import { SidebarProvider, useSidebar } from "@/lib/sidebarContext";

function AuthenticatedLayout({ children, session }: { children: React.ReactNode; session: any }) {
  const router = useRouter();
  const { isCollapsed } = useSidebar();

  return (
    <div className="min-h-screen flex bg-[#0d1117] text-[#c9d1d9] font-sans w-full max-w-full relative">
      <Sidebar />
      <main className={`flex-1 ml-0 ${isCollapsed ? "md:ml-20" : "md:ml-72"} transition-[margin] duration-300 min-h-screen p-3 sm:p-5 md:p-6 xl:p-8 pb-24 md:pb-8 w-full min-w-0 max-w-full overflow-x-hidden`}>
        {children}
      </main>

      {/* Bottom Right Floating User Status & Logout */}
      <div className="fixed bottom-4 right-4 z-40 hidden items-center gap-3 px-3.5 py-1.5 bg-[#161b22]/90 backdrop-blur-md border border-[#30363d] rounded-full shadow-2xl text-xs">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <span className="text-gray-300 font-mono text-[11px] font-medium" title={session?.user?.email}>
          {session?.user?.email}
        </span>
        <div className="h-3.5 w-px bg-[#30363d]" />
        <button
          onClick={async () => {
            await supabase.auth.signOut();
            router.replace("/login");
          }}
          className="text-red-400 hover:text-red-300 flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer"
          title="Se déconnecter"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Déconnexion</span>
        </button>
      </div>

      <MobileBottomNav />
    </div>
  );
}

export default function ClientAuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<any>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  const isPublicMaterielRoute = Boolean(pathname && pathname.startsWith("/materiel/"));
  const isAccessDeniedRoute = pathname === "/acces-refuse";

  useEffect(() => {
    let isMounted = true;

    const verifySessionAndRole = async (activeSession: any) => {
      if (!isMounted) return;

      if (activeSession?.user?.email) {
        try {
          const { data: tech, error } = await supabase
            .from("techniciens")
            .select("id")
            .ilike("email", activeSession.user.email)
            .maybeSingle();

          if (!isMounted) return;

          if (!tech && !error) {
            // User is authenticated in Supabase but not a registered technician
            setSession(activeSession);
            setIsCheckingAuth(false);
            if (pathname !== "/acces-refuse") {
              router.replace("/acces-refuse");
            }
            return;
          }
        } catch (err) {
          console.warn("[Auth] Tech verification error:", err);
        }

        // Valid technician user
        setSession(activeSession);
        if (pathname === "/login" || pathname === "/acces-refuse") {
          router.replace("/");
        } else {
          setIsCheckingAuth(false);
        }
      } else {
        // No active user
        setSession(null);
        if (pathname !== "/login" && !isPublicMaterielRoute && pathname !== "/acces-refuse") {
          router.replace("/login");
        } else {
          setIsCheckingAuth(false);
        }
      }
    };

    // 1. Initial Session Check
    supabase.auth
      .getSession()
      .then(({ data: { session: activeSession } }) => {
        verifySessionAndRole(activeSession);
      })
      .catch((err) => {
        console.warn("[Auth] getSession error:", err);
        if (pathname !== "/login" && !isPublicMaterielRoute && pathname !== "/acces-refuse") {
          router.replace("/login");
        } else {
          setIsCheckingAuth(false);
        }
      });

    // 2. Listen to Auth State Changes
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      verifySessionAndRole(currentSession);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [pathname, router, isPublicMaterielRoute]);

  // Track navigation stack for smart back navigation (LIFO)
  useEffect(() => {
    if (pathname) {
      trackRoute(pathname);
    }
  }, [pathname]);

  // If on /login page, display clean login screen once auth check completes
  if (pathname === "/login") {
    if (isCheckingAuth) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#0d1117] text-white">
          <Loader className="w-8 h-8 text-blue-500 animate-spin mb-3" />
          <p className="text-xs text-[#8b949e] font-mono">Vérification de session...</p>
        </div>
      );
    }
    return <>{children}</>;
  }

  // If on /acces-refuse page, display clean standalone access denied screen
  if (isAccessDeniedRoute) {
    if (isCheckingAuth) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#0d1117] text-white">
          <Loader className="w-8 h-8 text-blue-500 animate-spin mb-3" />
          <p className="text-xs text-[#8b949e] font-mono">Vérification des autorisations...</p>
        </div>
      );
    }
    return <>{children}</>;
  }

  // If on public material route without session
  if (isPublicMaterielRoute && !session) {
    if (isCheckingAuth) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#0d1117] text-white">
          <Loader className="w-8 h-8 text-blue-500 animate-spin mb-3" />
          <p className="text-xs text-[#8b949e] font-mono">Chargement du suivi de votre appareil...</p>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#0d1117] text-[#c9d1d9] font-sans w-full">
        {children}
      </div>
    );
  }

  // If checking authentication or unauthenticated on a protected page, display lock loading screen
  if (isCheckingAuth || !session) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0d1117] text-white space-y-3">
        <div className="p-4 bg-[#161b22] border border-[#30363d] rounded-2xl shadow-xl flex items-center justify-center">
          <Lock className="w-6 h-6 text-blue-400 animate-pulse" />
        </div>
        <div className="flex items-center gap-2 text-xs text-[#8b949e] font-mono">
          <Loader className="w-3.5 h-3.5 animate-spin text-blue-400" />
          <span>Accès sécurisé - Redirection...</span>
        </div>
      </div>
    );
  }

  // Authenticated user: Render full protected application layout wrapped with SidebarProvider
  return (
    <SidebarProvider>
      <AuthenticatedLayout session={session}>{children}</AuthenticatedLayout>
    </SidebarProvider>
  );
}
