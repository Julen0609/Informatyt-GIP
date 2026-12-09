import React, { useState } from "react";
import { Copy, Check, Eye, EyeOff, ShieldCheck, Mail, Globe, Laptop, Key } from "lucide-react";
import { CompteClient } from "@/types/compteClient";

interface ClientAccountsBadgeListProps {
  accounts: CompteClient[];
  emptyMessage?: string;
  className?: string;
}

export function ClientAccountsBadgeList({
  accounts,
  emptyMessage = "Aucun compte client (Google, Apple, Mail) enregistré.",
  className = ""
}: ClientAccountsBadgeListProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<number, boolean>>({});

  const copyToClipboard = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey(null);
    }, 2000);
  };

  const toggleReveal = (idx: number) => {
    setRevealedPasswords(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  if (!accounts || accounts.length === 0) {
    return (
      <div className={`p-3 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs text-[#8b949e] italic text-center ${className}`}>
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {accounts.map((acc, idx) => {
        const isGoogle = acc.type === "Google";
        const isApple = acc.type === "Apple";
        const isMail = acc.type === "Mail";

        const badgeColor = isGoogle
          ? "bg-red-950/40 text-red-300 border-red-800/50"
          : isApple
          ? "bg-zinc-800/70 text-zinc-200 border-zinc-600/50"
          : "bg-blue-950/40 text-blue-300 border-blue-800/50";

        const typeLabel = isMail && acc.nom_boite ? `Mail • ${acc.nom_boite}` : acc.type;
        const isPassRevealed = revealedPasswords[idx] ?? false;

        return (
          <div
            key={acc.id || idx}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs transition-colors hover:border-[#30363d]/90"
          >
            {/* Left: Type badge & Email */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wide shrink-0 flex items-center gap-1.5 ${badgeColor}`}>
                {isGoogle && <img src="/logos/google.webp" alt="Google" className="w-3 h-3 object-contain shrink-0" />}
                {isApple && <img src="/logos/apple.svg" alt="Apple" className="w-3 h-3 object-contain invert brightness-200 shrink-0" />}
                {isMail && <Mail className="w-3 h-3 text-blue-400 shrink-0" />}
                <span>{typeLabel}</span>
              </span>

              <span className="text-white font-medium truncate select-all" title={acc.email}>
                {acc.email}
              </span>

              {acc.email && (
                <button
                  type="button"
                  onClick={() => copyToClipboard(acc.email, `mail-${idx}`)}
                  className="p-1 rounded hover:bg-[#21262d] text-[#8b949e] hover:text-white transition-colors cursor-pointer shrink-0"
                  title="Copier l'email"
                >
                  {copiedKey === `mail-${idx}` ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              )}
            </div>

            {/* Right: Password info & actions */}
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              {acc.password ? (
                <div className="flex items-center gap-1.5 bg-[#161b22] px-2 py-1 rounded-lg border border-[#30363d]/80">
                  <Key className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="font-mono text-xs text-amber-300">
                    {isPassRevealed ? acc.password : "••••••••"}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleReveal(idx)}
                    className="p-0.5 text-[#8b949e] hover:text-white transition-colors cursor-pointer ml-1"
                    title={isPassRevealed ? "Masquer" : "Afficher"}
                  >
                    {isPassRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(acc.password || "", `pass-${idx}`)}
                    className="p-0.5 text-amber-400 hover:text-amber-300 transition-colors cursor-pointer ml-0.5"
                    title="Copier le mot de passe"
                  >
                    {copiedKey === `pass-${idx}` ? (
                      <span className="text-[10px] font-bold text-emerald-400">Copié !</span>
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </div>
              ) : (
                <span className="text-[11px] text-[#8b949e] italic">Aucun mot de passe</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default ClientAccountsBadgeList;
