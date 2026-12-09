"use client";

import React from "react";

export default function TechniciansStatsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-pulse select-none">
      {/* Chart 1 Skeleton */}
      <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md bg-[#21262d]" />
          <div className="space-y-1">
            <div className="h-3.5 w-36 bg-[#21262d] rounded" />
            <div className="h-2.5 w-48 bg-[#21262d]/60 rounded" />
          </div>
        </div>
        <div className="h-44 flex items-end justify-around gap-3 pt-4 border-b border-l border-[#30363d] px-4">
          <div className="w-10 h-28 bg-[#21262d] rounded-t" />
          <div className="w-10 h-36 bg-[#21262d] rounded-t" />
          <div className="w-10 h-20 bg-[#21262d] rounded-t" />
          <div className="w-10 h-32 bg-[#21262d] rounded-t" />
        </div>
      </div>

      {/* Chart 2 Skeleton */}
      <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md bg-[#21262d]" />
          <div className="space-y-1">
            <div className="h-3.5 w-44 bg-[#21262d] rounded" />
            <div className="h-2.5 w-52 bg-[#21262d]/60 rounded" />
          </div>
        </div>
        <div className="h-44 flex items-end justify-around gap-3 pt-4 border-b border-l border-[#30363d] px-4">
          <div className="w-10 h-24 bg-[#21262d] rounded-t" />
          <div className="w-10 h-40 bg-[#21262d] rounded-t" />
          <div className="w-10 h-16 bg-[#21262d] rounded-t" />
          <div className="w-10 h-28 bg-[#21262d] rounded-t" />
        </div>
      </div>
    </div>
  );
}
