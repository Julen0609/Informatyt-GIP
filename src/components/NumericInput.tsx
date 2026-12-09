"use client";

import React, { useState, useEffect, useRef } from "react";

export interface NumericInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  value: number | string | null | undefined;
  onChange?: (numValue: number, rawString: string) => void;
  onValueChange?: (numValue: number) => void;
  allowDecimals?: boolean;
  allowNegative?: boolean;
}

export const NumericInput = React.forwardRef<HTMLInputElement, NumericInputProps>(
  (
    {
      value,
      onChange,
      onValueChange,
      allowDecimals = true,
      allowNegative = false,
      placeholder = "0.00",
      className = "",
      onKeyDown,
      onBlur,
      onFocus,
      ...rest
    },
    ref
  ) => {
    // Internal string representation
    const [localText, setLocalText] = useState<string>(() => {
      if (value === null || value === undefined || value === "") return "";
      return String(value);
    });

    const isFocusedRef = useRef(false);

    // Sync from parent value when not actively typing or if parent value significantly changed
    useEffect(() => {
      if (!isFocusedRef.current) {
        if (value === null || value === undefined || value === "") {
          setLocalText("");
        } else {
          setLocalText(String(value));
        }
      }
    }, [value]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      // Handle Numpad Decimal / Dot / Comma
      if (
        e.code === "NumpadDecimal" ||
        e.key === "." ||
        e.key === "," ||
        e.key === "Decimal"
      ) {
        if (!allowDecimals) {
          e.preventDefault();
          return;
        }

        e.preventDefault();
        const input = e.currentTarget;
        const start = input.selectionStart ?? localText.length;
        const end = input.selectionEnd ?? localText.length;

        // If already has a dot outside selection, prevent duplicate
        const selectedText = localText.substring(start, end);
        const textWithoutSelection = localText.substring(0, start) + localText.substring(end);

        if (!textWithoutSelection.includes(".")) {
          const nextText = localText.substring(0, start) + "." + localText.substring(end);
          setLocalText(nextText);
          const parsed = nextText === "." || nextText === "" ? 0 : parseFloat(nextText) || 0;
          onChange?.(parsed, nextText);
          onValueChange?.(parsed);

          // Restore cursor position after inserted dot
          requestAnimationFrame(() => {
            if (input) {
              input.selectionStart = start + 1;
              input.selectionEnd = start + 1;
            }
          });
        }
        return;
      }

      onKeyDown?.(e);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      // Normalize comma to dot
      const normalized = raw.replace(/,/g, ".");

      // Check if valid numeric input pattern
      const regex = allowNegative
        ? (allowDecimals ? /^-?\d*\.?\d*$/ : /^-?\d*$/)
        : (allowDecimals ? /^\d*\.?\d*$/ : /^\d*$/);

      if (normalized === "" || regex.test(normalized)) {
        setLocalText(normalized);
        const parsed = (normalized === "" || normalized === "-" || normalized === ".") 
          ? 0 
          : parseFloat(normalized) || 0;
        onChange?.(parsed, normalized);
        onValueChange?.(parsed);
      }
    };

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = true;
      // Optional: if user focuses on exact '0', auto select all for easy typing
      if (localText === "0") {
        e.target.select();
      }
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = false;
      // If empty on blur, ensure parent is notified of 0
      if (localText.trim() === "" || localText === "." || localText === "-") {
        setLocalText("");
        onChange?.(0, "");
        onValueChange?.(0);
      }
      onBlur?.(e);
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={localText}
        placeholder={placeholder}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={className}
        {...rest}
      />
    );
  }
);

NumericInput.displayName = "NumericInput";
