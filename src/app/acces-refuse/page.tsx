"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ShieldAlert, LogOut, Mail } from "lucide-react";

export default function AccessDeniedPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.email) {
        setEmail(user.email);
      }
    });
  }, []);

  const handleLogout = async () => {
    setLoading(true);
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn("Logout error:", e);
    } finally {
      router.replace("/login");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0d1117] p-4 text-[#c9d1d9]">
      <div className="w-full max-w-md bg-[#161b22] border border-[#30363d] rounded-2xl p-8 shadow-2xl space-y-6 text-center animate-in fade-in zoom-in-95 duration-200">
        <div className="mx-auto w-16 h-16 flex items-center justify-center rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 shadow-[0_0_25px_rgba(239,68,68,0.15)]">
          <ShieldAlert className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-white tracking-wide">
            Accès Refusé
          </h1>
          <p className="text-sm text-[#8b949e] leading-relaxed">
            Votre compte n'est pas enregistré en tant que <span className="text-white font-medium">technicien</span>. Vous ne disposez pas des autorisations nécessaires pour accéder à ce logiciel.
          </p>
        </div>

        {email && (
          <div className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs text-[#8b949e]">
            <Mail className="w-4 h-4 text-blue-400 flex-shrink-0" />
            <span className="font-mono text-gray-300 truncate max-w-[280px]">
              {email}
            </span>
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            onClick={handleLogout}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 disabled:opacity-50 text-white py-3 rounded-xl font-semibold transition-all text-sm shadow-lg shadow-red-950/40 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{loading ? "Déconnexion..." : "Retour à la connexion"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
