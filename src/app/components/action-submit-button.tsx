"use client";

import type { ButtonHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";

type ActionSubmitButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  pendingLabel: string;
};

export function ActionSubmitButton({
  children,
  className,
  disabled,
  pendingLabel,
  ...props
}: ActionSubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button
      {...props}
      className={className}
      type="submit"
      disabled={disabled || pending}
      aria-busy={pending || undefined}
    >
      {pending ? (
        <span className="action-submit-content">
          <LoaderCircle className="action-submit-spinner" size={15} aria-hidden="true" />
          {pendingLabel}
        </span>
      ) : children}
    </button>
  );
}
