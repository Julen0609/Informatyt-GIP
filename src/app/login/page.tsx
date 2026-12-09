"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Laptop, Key, Mail, AlertCircle, Loader } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      // 1. Sign in with password via Supabase Auth
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (authError) throw authError;

      if (data?.user) {
        const { data: tech, error: techError } = await supabase
          .from("techniciens")
          .select("id")
          .ilike("email", email.trim())
          .maybeSingle();

        if (techError) throw techError;

        if (!tech) {
          // If not a registered technician, redirect to dedicated access denied page
          router.push("/acces-refuse");
          return;
        }

        // Successfully logged in and authorized
        router.push("/");
        router.refresh();
      }
    } catch (err: any) {
      console.error("[Login] Erreur de connexion:", err);
      let message = "Une erreur est survenue lors de la connexion.";
      if (err) {
        if (typeof err.message === "string" && err.message.trim() && err.message !== "{}") {
          message = err.message;
        } else if (typeof err.error_description === "string" && err.error_description.trim()) {
          message = err.error_description;
        } else if (typeof err.msg === "string" && err.msg.trim()) {
          message = err.msg;
        }
      }
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0d1117] p-4">
      <div className="w-full max-w-md bg-[#161b22] border border-[#30363d] rounded-2xl p-8 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="p-3 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-xl text-white">
            <Laptop className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-wide">GIP - Presta</h1>
          <p className="text-sm text-[#8b949e]">Connectez-vous avec votre compte Technicien</p>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/30 rounded-xl text-red-400 text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 w-5 h-5 text-[#8b949e]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tech@example.com"
                className="w-full pl-10 pr-4 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-all text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#8b949e] uppercase mb-1">Mot de passe</label>
            <div className="relative">
              <Key className="absolute left-3 top-3 w-5 h-5 text-[#8b949e]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500 transition-all text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white py-3 rounded-lg font-semibold transition-all text-sm"
          >
            {loading ? (
              <Loader className="w-5 h-5 animate-spin" />
            ) : (
              "Se connecter"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
