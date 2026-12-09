"use client";

import React from "react";

interface CatalogueGridSkeletonProps {
  count?: number;
}

export default function CatalogueGridSkeleton({ count = 6 }: CatalogueGridSkeletonProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse select-none">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-[#0d1117] rounded-xl p-4 space-y-3.5 border border-[#30363d] flex flex-col justify-between"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 flex-1 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#21262d] shrink-0" />
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="h-4 w-3/4 max-w-[160px] bg-[#21262d] rounded-md" />
                <div className="h-2.5 w-1/2 max-w-[100px] bg-[#21262d]/60 rounded-md" />
              </div>
            </div>
            <div className="h-5 w-16 rounded-full bg-[#21262d]/80 shrink-0" />
          </div>

          {/* Pricing badges */}
          <div className="p-2.5 rounded-lg bg-[#161b22]/70 border border-[#30363d]/40 flex items-center justify-between">
            <div className="space-y-1">
              <div className="h-2 w-12 bg-[#21262d] rounded" />
              <div className="h-4 w-16 bg-[#21262d] rounded" />
            </div>
            <div className="space-y-1 text-right">
              <div className="h-2 w-12 bg-[#21262d] rounded ml-auto" />
              <div className="h-4 w-16 bg-[#21262d] rounded ml-auto" />
            </div>
          </div>

          {/* Footer Toolbar */}
          <div className="flex items-center justify-between border-t border-[#30363d]/50 pt-2.5">
            <div className="h-3 w-20 bg-[#21262d]/60 rounded" />
            <div className="flex items-center gap-1.5">
              <div className="w-6 h-6 rounded bg-[#21262d]" />
              <div className="w-6 h-6 rounded bg-[#21262d]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
