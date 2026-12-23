"use client";

import type { ButtonHTMLAttributes } from "react";

/** Tombol submit yang minta konfirmasi dulu. */
export function ConfirmButton({
  message,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { message: string }) {
  return (
    <button
      {...props}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    />
  );
}
