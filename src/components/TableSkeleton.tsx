"use client";

import React from "react";

interface TableSkeletonProps {
  rows?: number;
  type?: "interventions" | "payments";
}

export default function TableSkeleton({ rows = 8, type = "interventions" }: TableSkeletonProps) {
  return (
    <div className="bg-[#161b22] rounded-2xl border border-[#30363d] overflow-hidden shadow-xl animate-pulse select-none">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#30363d] bg-[#1c2128]/70 text-[#8b949e]">
              {type === "interventions" ? (
                <>
                  <th className="p-3 w-10"><div className="w-4 h-4 bg-[#21262d] rounded" /></th>
                  <th className="p-3"><div className="h-3 w-14 bg-[#21262d] rounded" /></th>
                  <th className="p-3"><div className="h-3 w-20 bg-[#21262d] rounded" /></th>
                  <th className="p-3"><div className="h-3 w-20 bg-[#21262d] rounded" /></th>
                  <th className="p-3"><div className="h-3 w-16 bg-[#21262d] rounded" /></th>
                  <th className="p-3"><div className="h-3 w-20 bg-[#21262d] rounded" /></th>
                  <th className="p-3"><div className="h-3 w-24 bg-[#21262d] rounded" /></th>
                  <th className="p-3 text-center"><div className="h-3 w-24 bg-[#21262d] rounded mx-auto" /></th>
                  <th className="p-3 text-right"><div className="h-3 w-16 bg-[#21262d] rounded ml-auto" /></th>
                  <th className="p-3 text-center w-20"><div className="h-3 w-12 bg-[#21262d] rounded mx-auto" /></th>
                </>
              ) : (
                <>
                  <th className="p-3"><div className="h-3 w-20 bg-[#21262d] rounded" /></th>
                  <th className="p-3"><div className="h-3 w-24 bg-[#21262d] rounded" /></th>
                  <th className="p-3 text-center"><div className="h-3 w-16 bg-[#21262d] rounded mx-auto" /></th>
                  <th className="p-3"><div className="h-3 w-24 bg-[#21262d] rounded" /></th>
                  <th className="p-3"><div className="h-3 w-16 bg-[#21262d] rounded" /></th>
                  <th className="p-3 text-right"><div className="h-3 w-20 bg-[#21262d] rounded ml-auto" /></th>
                  <th className="p-3 text-center"><div className="h-3 w-20 bg-[#21262d] rounded mx-auto" /></th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#30363d]/50">
            {Array.from({ length: rows }).map((_, idx) => (
              <tr key={idx} className="hover:bg-white/[0.02]">
                {type === "interventions" ? (
                  <>
                    <td className="p-3">
                      <div className="w-4 h-4 bg-[#21262d] rounded" />
                    </td>
                    <td className="p-3 space-y-1.5">
                      <div className="h-3.5 w-20 bg-[#21262d] rounded" />
                      <div className="h-2.5 w-14 bg-[#21262d]/60 rounded" />
                    </td>
                    <td className="p-3 space-y-1.5">
                      <div className="h-3.5 w-28 bg-[#21262d] rounded" />
                      <div className="h-2.5 w-18 bg-[#21262d]/60 rounded" />
                    </td>
                    <td className="p-3">
                      <div className="h-6 w-24 bg-[#21262d] rounded-xl" />
                    </td>
                    <td className="p-3">
                      <div className="h-5 w-16 bg-[#21262d]/80 rounded-lg" />
                    </td>
                    <td className="p-3">
                      <div className="h-5 w-20 bg-[#21262d]/80 rounded-lg" />
                    </td>
                    <td className="p-3 space-y-1">
                      <div className="h-3.5 w-24 bg-[#21262d] rounded" />
                      <div className="h-3.5 w-20 bg-[#21262d] rounded" />
                    </td>
                    <td className="p-3">
                      <div className="flex flex-col items-center gap-1">
                        <div className="w-6 h-6 rounded-full bg-[#21262d]" />
                        <div className="w-6 h-6 rounded-full bg-[#21262d]" />
                      </div>
                    </td>
                    <td className="p-3 text-right space-y-1.5">
                      <div className="h-4 w-20 bg-[#21262d] rounded ml-auto" />
                      <div className="h-2.5 w-14 bg-[#21262d]/60 rounded ml-auto" />
                    </td>
                    <td className="p-3">
                      <div className="grid grid-cols-2 gap-1 w-fit mx-auto">
                        <div className="w-6 h-6 rounded bg-[#21262d]/80" />
                        <div className="w-6 h-6 rounded bg-[#21262d]/80" />
                        <div className="w-6 h-6 rounded bg-[#21262d]/80" />
                        <div className="w-6 h-6 rounded bg-[#21262d]/80" />
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="p-3">
                      <div className="h-3.5 w-20 bg-[#21262d] rounded" />
                    </td>
                    <td className="p-3">
                      <div className="h-3.5 w-24 bg-[#21262d] rounded" />
                    </td>
                    <td className="p-3">
                      <div className="h-5 w-20 bg-[#21262d] rounded-full mx-auto" />
                    </td>
                    <td className="p-3 space-y-1">
                      <div className="h-3.5 w-28 bg-[#21262d] rounded" />
                      <div className="h-2.5 w-16 bg-[#21262d]/60 rounded" />
                    </td>
                    <td className="p-3">
                      <div className="h-4 w-16 bg-[#21262d] rounded" />
                    </td>
                    <td className="p-3 text-right">
                      <div className="h-4 w-20 bg-[#21262d] rounded ml-auto" />
                    </td>
                    <td className="p-3">
                      <div className="h-5 w-20 bg-[#21262d] rounded-full mx-auto" />
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
