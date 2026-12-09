"use client";

import React from "react";

export default function MaterielGridSkeleton() {
  return (
    <div className="bg-[#161b22] rounded-2xl border border-[#30363d] overflow-hidden shadow-xl animate-pulse select-none">
      {/* MOBILE CARDS VIEW (< md) */}
      <div className="block md:hidden p-3.5 space-y-3.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-[#0d1117] border border-[#30363d] rounded-2xl p-4 flex flex-col justify-between space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#21262d]" />
                <div className="space-y-1.5">
                  <div className="h-4 w-28 bg-[#21262d] rounded" />
                  <div className="h-2.5 w-36 bg-[#21262d]/60 rounded" />
                </div>
              </div>
              <div className="h-5 w-12 rounded-full bg-[#21262d]" />
            </div>

            <div className="bg-[#161b22]/70 rounded-xl p-2.5 border border-[#30363d]/40 flex items-center justify-between">
              <div className="space-y-1">
                <div className="h-3.5 w-32 bg-[#21262d] rounded" />
                <div className="h-2.5 w-20 bg-[#21262d]/60 rounded" />
              </div>
              <div className="h-4 w-24 bg-[#21262d] rounded" />
            </div>

            <div className="flex items-center justify-between border-t border-[#30363d]/50 pt-2.5">
              <div className="flex items-center gap-1.5">
                <div className="w-8 h-8 rounded-lg bg-[#21262d]" />
                <div className="w-8 h-8 rounded-lg bg-[#21262d]" />
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-7 w-20 rounded-xl bg-[#21262d]" />
                <div className="h-7 w-16 rounded-xl bg-[#21262d]" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* DESKTOP TABLE VIEW (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#30363d] bg-[#0d1117] text-[#8b949e]">
              <th className="py-3 px-4"><div className="h-3 w-16 bg-[#21262d] rounded" /></th>
              <th className="py-3 px-4"><div className="h-3 w-20 bg-[#21262d] rounded" /></th>
              <th className="py-3 px-4"><div className="h-3 w-28 bg-[#21262d] rounded" /></th>
              <th className="py-3 px-4 text-center"><div className="h-3 w-20 bg-[#21262d] rounded mx-auto" /></th>
              <th className="py-3 px-4 text-right"><div className="h-3 w-24 bg-[#21262d] rounded ml-auto" /></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#30363d]/50">
            {Array.from({ length: 6 }).map((_, idx) => (
              <tr key={idx} className="hover:bg-white/[0.02]">
                <td className="py-3.5 px-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#21262d]" />
                    <div className="space-y-1">
                      <div className="h-3.5 w-28 bg-[#21262d] rounded font-mono" />
                      <div className="h-2.5 w-20 bg-[#21262d]/60 rounded" />
                    </div>
                  </div>
                </td>
                <td className="py-3.5 px-4 space-y-1">
                  <div className="h-3.5 w-32 bg-[#21262d] rounded" />
                  <div className="h-2.5 w-24 bg-[#21262d]/60 rounded" />
                </td>
                <td className="py-3.5 px-4 space-y-1">
                  <div className="h-3.5 w-36 bg-[#21262d] rounded" />
                  <div className="h-2.5 w-20 bg-[#21262d]/60 rounded" />
                </td>
                <td className="py-3.5 px-4 text-center">
                  <div className="h-5 w-14 rounded-full bg-[#21262d] mx-auto" />
                </td>
                <td className="py-3.5 px-4 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <div className="w-7 h-7 rounded-lg bg-[#21262d]" />
                    <div className="w-7 h-7 rounded-lg bg-[#21262d]" />
                    <div className="h-7 w-18 rounded-xl bg-[#21262d]" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
