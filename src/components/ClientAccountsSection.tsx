import React, { useState } from "react";
import { Plus, Trash2, Eye, EyeOff, ShieldCheck, Mail, Globe, Laptop } from "lucide-react";
import CustomSelect from "@/components/CustomSelect";
import { CompteClient, CompteClientType, COMPTE_CLIENT_TYPE_OPTIONS } from "@/types/compteClient";

interface ClientAccountsSectionProps {
  accounts: CompteClient[];
  onChange: (accounts: CompteClient[]) => void;
  className?: string;
}

export function ClientAccountsSection({
  accounts,
  onChange,
  className = ""
}: ClientAccountsSectionProps) {
  const [visiblePasswords, setVisiblePasswords] = useState<Record<number, boolean>>({});

  const togglePasswordVisibility = (index: number) => {
    setVisiblePasswords(prev => ({ ...prev, [index]: !prev[index] }));
  };

  const handleAddAccount = () => {
    onChange([
      ...accounts,
      { type: "Google", nom_boite: null, email: "@gmail.com", password: "" }
    ]);
  };

  const handleRemoveAccount = (index: number) => {
    onChange(accounts.filter((_, i) => i !== index));
  };

  const handleUpdateAccount = (index: number, patch: Partial<CompteClient>) => {
    onChange(
      accounts.map((acc, i) => {
        if (i !== index) return acc;
        const updated = { ...acc, ...patch };

        // Si le type change, adapter les champs et les terminaisons par défaut
        if (patch.type && patch.type !== acc.type) {
          if (patch.type !== "Mail") {
            updated.nom_boite = null;
          }

          const currentEmail = (acc.email || "").trim();
          if (patch.type === "Google") {
            if (!currentEmail || currentEmail === "@icloud.com") {
              updated.email = "@gmail.com";
            } else if (currentEmail.endsWith("@icloud.com")) {
              updated.email = currentEmail.replace(/@icloud\.com$/i, "@gmail.com");
            }
          } else if (patch.type === "Apple") {
            if (!currentEmail || currentEmail === "@gmail.com") {
              updated.email = "@icloud.com";
            } else if (currentEmail.endsWith("@gmail.com")) {
              updated.email = currentEmail.replace(/@gmail\.com$/i, "@icloud.com");
            }
          } else if (patch.type === "Mail") {
            if (currentEmail === "@gmail.com" || currentEmail === "@icloud.com") {
              updated.email = "";
            }
          }
        }

        return updated;
      })
    );
  };

  const handleEmailBlur = (index: number) => {
    const acc = accounts[index];
    if (!acc) return;
    const raw = (acc.email || "").trim();
    if (!raw) return;

    if (acc.type === "Google") {
      if (raw === "@gmail.com") return;
      if (!raw.includes("@")) {
        handleUpdateAccount(index, { email: `${raw}@gmail.com` });
      } else if (raw.endsWith("@")) {
        handleUpdateAccount(index, { email: `${raw}gmail.com` });
      }
    } else if (acc.type === "Apple") {
      if (raw === "@icloud.com") return;
      if (!raw.includes("@")) {
        handleUpdateAccount(index, { email: `${raw}@icloud.com` });
      } else if (raw.endsWith("@")) {
        handleUpdateAccount(index, { email: `${raw}icloud.com` });
      }
    }
  };

  const handleEmailFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val === "@gmail.com" || val === "@icloud.com") {
      const input = e.target;
      setTimeout(() => {
        input.setSelectionRange(0, 0);
      }, 0);
    }
  };

  const accountTypeOptions = [
    {
      value: "Google",
      label: "Google",
      icon: <img src="/logos/google.webp" alt="Google" className="w-3.5 h-3.5 object-contain shrink-0" />
    },
    {
      value: "Apple",
      label: "Apple",
      icon: <img src="/logos/apple.svg" alt="Apple" className="w-3.5 h-3.5 object-contain invert brightness-200 shrink-0" />
    },
    {
      value: "Mail",
      label: "Mail",
      icon: <Mail className="w-3.5 h-3.5 text-blue-400 shrink-0" />
    }
  ];

  return (
    <div className={`space-y-2.5 ${className}`}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-white flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
          <span>Comptes Clients ({accounts.length})</span>
        </label>
        <button
          type="button"
          onClick={handleAddAccount}
          className="px-2.5 py-1 bg-blue-950/40 border border-blue-800/50 hover:bg-blue-900/60 text-blue-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 cursor-pointer shadow-sm hover:scale-[1.02]"
        >
          <Plus className="w-3 h-3" />
          <span>Ajouter un compte</span>
        </button>
      </div>

      {accounts.length === 0 ? (
        <div className="p-3 bg-[#0d1117] border border-dashed border-[#30363d] rounded-xl text-center text-xs text-[#8b949e]">
          Aucun compte client enregistré (Google, Apple, Mail). Cliquez sur &quot;Ajouter un compte&quot; pour en ajouter un.
        </div>
      ) : (
        <div className="space-y-2">
          {accounts.map((acc, idx) => {
            const isMail = acc.type === "Mail";
            const isGoogle = acc.type === "Google";
            const isApple = acc.type === "Apple";
            const showPass = visiblePasswords[idx] ?? false;

            const emailPlaceholder = isGoogle
              ? "identifiant@gmail.com"
              : isApple
              ? "identifiant@icloud.com"
              : "Adresse mail / Identifiant";

            return (
              <div
                key={idx}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 bg-[#0d1117] border border-[#30363d] rounded-xl transition-all hover:border-[#3b82f6]/40"
              >
                {/* 1. Type selector */}
                <div className="flex items-center gap-1.5 shrink-0 min-w-[130px]">
                  <CustomSelect
                    value={acc.type}
                    options={accountTypeOptions}
                    className="min-w-[125px]"
                    onChange={(selected) => {
                      handleUpdateAccount(idx, { type: selected as CompteClientType });
                    }}
                  />
                </div>

                {/* 2. Nom de la boîte (visible uniquement en cas de type 'Mail') */}
                {isMail && (
                  <div className="w-full sm:w-52 shrink-0 animate-in fade-in zoom-in-95 duration-150">
                    <input
                      type="text"
                      placeholder="Nom boîte (ex: Orange, Free...)"
                      value={acc.nom_boite || ""}
                      onChange={(e) => handleUpdateAccount(idx, { nom_boite: e.target.value })}
                      className="w-full bg-[#161b22] border border-blue-500/40 rounded-lg px-2.5 py-1.5 text-xs text-blue-200 placeholder-[#8b949e] focus:outline-none focus:border-blue-400 font-medium"
                    />
                  </div>
                )}

                {/* 3. Identifiant / Mail avec terminaison automatique et personnalisable */}
                <div className="flex-1 min-w-0">
                  <input
                    type="email"
                    placeholder={emailPlaceholder}
                    value={acc.email}
                    onFocus={handleEmailFocus}
                    onBlur={() => handleEmailBlur(idx)}
                    onChange={(e) => handleUpdateAccount(idx, { email: e.target.value })}
                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* 4. Mot de passe avec toggle visibilité */}
                <div className="w-full sm:w-44 shrink-0 relative flex items-center">
                  <input
                    type={showPass ? "text" : "password"}
                    placeholder="Mot de passe"
                    value={acc.password || ""}
                    onChange={(e) => handleUpdateAccount(idx, { password: e.target.value })}
                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg pl-2.5 pr-8 py-1.5 text-xs text-amber-200 font-mono placeholder-[#8b949e] focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => togglePasswordVisibility(idx)}
                    className="absolute right-2 text-[#8b949e] hover:text-white p-0.5 rounded cursor-pointer transition-colors"
                    title={showPass ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  >
                    {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* 5. Bouton supprimer */}
                <button
                  type="button"
                  onClick={() => handleRemoveAccount(idx)}
                  className="p-1.5 text-[#8b949e] hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-all cursor-pointer shrink-0 self-center"
                  title="Supprimer ce compte"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ClientAccountsSection;
