"use client";

import React from "react";

export default function StatsDashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse select-none">
      {/* TOP SECTION: 2 LARGE CHART SLOTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 h-[320px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#21262d]" />
              <div className="space-y-1.5">
                <div className="h-4 w-36 bg-[#21262d] rounded-md" />
                <div className="h-2.5 w-24 bg-[#21262d]/60 rounded-md" />
              </div>
            </div>
            <div className="h-6 w-20 rounded-lg bg-[#21262d]" />
          </div>
          {/* Chart area placeholder */}
          <div className="h-48 w-full bg-[#0d1117]/60 rounded-xl border border-[#30363d]/40 flex items-center justify-center">
            <div className="w-32 h-32 rounded-full border-4 border-[#21262d] border-t-transparent" />
          </div>
        </div>

        <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 h-[320px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#21262d]" />
              <div className="space-y-1.5">
                <div className="h-4 w-40 bg-[#21262d] rounded-md" />
                <div className="h-2.5 w-28 bg-[#21262d]/60 rounded-md" />
              </div>
            </div>
            <div className="h-6 w-24 rounded-lg bg-[#21262d]" />
          </div>
          {/* Chart bars placeholder */}
          <div className="h-48 w-full bg-[#0d1117]/60 rounded-xl border border-[#30363d]/40 flex items-end justify-around p-4 gap-2">
            <div className="w-8 h-20 bg-[#21262d] rounded-t" />
            <div className="w-8 h-32 bg-[#21262d] rounded-t" />
            <div className="w-8 h-16 bg-[#21262d] rounded-t" />
            <div className="w-8 h-28 bg-[#21262d] rounded-t" />
            <div className="w-8 h-40 bg-[#21262d] rounded-t" />
            <div className="w-8 h-24 bg-[#21262d] rounded-t" />
          </div>
        </div>
      </div>

      {/* PRIMARY METRICS GRID (6 Compact Slots) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3 sm:gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="bg-[#161b22] border border-[#30363d] rounded-2xl p-4 flex flex-col justify-between h-[116px]"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-20 bg-[#21262d] rounded-md" />
              <div className="w-7 h-7 rounded-lg bg-[#21262d]" />
            </div>
            <div className="space-y-1.5">
              <div className="h-6 w-28 bg-[#21262d] rounded-lg" />
              <div className="h-2.5 w-16 bg-[#21262d]/60 rounded" />
            </div>
          </div>
        ))}
      </div>

      {/* SECONDARY METRICS GRID (3 Wide Slots) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="2xl:col-span-2 bg-[#161b22] border border-[#30363d] rounded-2xl p-5 flex flex-col justify-between h-[130px]"
          >
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <div className="h-3.5 w-28 bg-[#21262d] rounded-md" />
                <div className="h-2.5 w-20 bg-[#21262d]/60 rounded" />
              </div>
              <div className="w-8 h-8 rounded-xl bg-[#21262d]" />
            </div>
            <div className="space-y-2">
              <div className="h-2 w-full rounded-full bg-[#21262d]" />
              <div className="flex justify-between items-center">
                <div className="h-3 w-16 bg-[#21262d] rounded" />
                <div className="h-3 w-14 bg-[#21262d] rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* DETAILED ANALYSIS SECTION SKELETON */}
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-6 h-[340px] flex flex-col justify-between">
        <div className="flex items-center justify-between border-b border-[#30363d]/60 pb-4">
          <div className="space-y-1.5">
            <div className="h-5 w-48 bg-[#21262d] rounded-md" />
            <div className="h-3 w-32 bg-[#21262d]/60 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-24 rounded-xl bg-[#21262d]" />
            <div className="h-8 w-24 rounded-xl bg-[#21262d]" />
          </div>
        </div>
        <div className="h-48 w-full bg-[#0d1117]/60 rounded-xl border border-[#30363d]/40 flex items-center justify-center">
          <div className="space-y-2 text-center">
            <div className="h-3.5 w-40 bg-[#21262d] rounded mx-auto" />
            <div className="h-2.5 w-24 bg-[#21262d]/60 rounded mx-auto" />
          </div>
        </div>
      </div>
    </div>
  );
}
