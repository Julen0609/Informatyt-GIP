"use client";

import React from "react";

export function ClientCardSkeleton() {
  return (
    <div className="bg-[#161b22] border border-[#30363d]/80 rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4 animate-pulse relative overflow-hidden select-none">
      {/* Top Header Row: Badges */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {/* Group badge skeleton */}
          <div className="h-5 w-24 rounded-full bg-[#21262d]" />
          {/* Catalogue/Lock badge skeleton */}
          <div className="h-5 w-16 rounded-full bg-[#21262d]/60 hidden sm:block" />
        </div>
        {/* Interventions badge skeleton */}
        <div className="h-5 w-28 rounded-full bg-[#21262d]" />
      </div>

      {/* Middle Row: Avatar, Info, Actions */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          {/* Avatar circle */}
          <div className="w-11 h-11 rounded-full bg-[#21262d] flex-shrink-0" />

          {/* Text Details */}
          <div className="space-y-2.5 min-w-0 flex-1 pt-0.5">
            {/* Title */}
            <div className="h-4 w-3/4 max-w-[200px] bg-[#21262d] rounded-md" />

            {/* Contact subline */}
            <div className="h-3 w-1/2 max-w-[140px] bg-[#21262d]/70 rounded-md" />

            {/* Tag pill */}
            <div className="h-3 w-20 bg-[#21262d]/50 rounded-md" />

            {/* Contact details: Phone, Email, Address */}
            <div className="pt-1.5 space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 rounded bg-[#21262d] flex-shrink-0" />
                <div className="h-3 w-36 bg-[#21262d]/60 rounded-md" />
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 rounded bg-[#21262d] flex-shrink-0" />
                <div className="h-3 w-48 bg-[#21262d]/60 rounded-md" />
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 rounded bg-[#21262d] flex-shrink-0" />
                <div className="h-3 w-40 bg-[#21262d]/60 rounded-md" />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Quick Action buttons */}
        <div className="flex flex-col gap-1.5 flex-shrink-0">
          <div className="w-7 h-7 rounded-lg bg-[#21262d]/70" />
          <div className="w-7 h-7 rounded-lg bg-[#21262d]/70" />
          <div className="w-7 h-7 rounded-lg bg-[#21262d]/70" />
          <div className="w-7 h-7 rounded-lg bg-[#21262d]/70" />
        </div>
      </div>

      {/* Bottom Row: View All Interventions Button */}
      <div className="pt-2 border-t border-[#30363d]/50">
        <div className="w-full h-8 bg-[#0d1117] border border-[#30363d]/60 rounded-xl" />
      </div>
    </div>
  );
}

interface ClientGridSkeletonProps {
  count?: number;
}

export default function ClientGridSkeleton({ count = 6 }: ClientGridSkeletonProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
      {Array.from({ length: count }).map((_, idx) => (
        <ClientCardSkeleton key={idx} />
      ))}
    </div>
  );
}
