"use client";

import React, { useEffect, useRef, useState, createContext, useContext } from "react";

export const ChartInViewContext = createContext<boolean>(false);

export function useChartInView() {
  return useContext(ChartInViewContext);
}

interface ScrollRevealChartProps {
  children: React.ReactNode | ((inView: boolean) => React.ReactNode);
  className?: string;
  delay?: number;
}

/**
 * ScrollRevealChart wraps a chart widget and triggers entrance animations
 * when the chart enters the viewport upon scrolling.
 */
export default function ScrollRevealChart({
  children,
  className = "",
  delay = 0,
}: ScrollRevealChartProps) {
  const [inView, setInView] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Check if element is already within the viewport on mount
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 80) {
      // Small timeout to allow initial render paint before animating
      const t = setTimeout(() => setInView(true), 100);
      return () => clearTimeout(t);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true);
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.15,
        rootMargin: "0px 0px -40px 0px",
      }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <ChartInViewContext.Provider value={inView}>
      <div
        ref={containerRef}
        className={`transition-all duration-700 cubic-bezier(0.16, 1, 0.3, 1) transform ${
          inView
            ? "opacity-100 translate-y-0 scale-100 chart-in-view"
            : "opacity-0 translate-y-8 scale-[0.985]"
        } ${className}`}
        style={{ transitionDelay: inView ? `${delay}ms` : "0ms" }}
      >
        {typeof children === "function" ? children(inView) : children}
      </div>
    </ChartInViewContext.Provider>
  );
}
