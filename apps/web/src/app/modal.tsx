import type { ReactNode } from "react";

export function Modal({
  children,
  className,
  label,
  onDismiss,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
  onDismiss?: () => void;
}) {
  return (
    <dialog
      className={className}
      aria-label={label}
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
    >
      {children}
    </dialog>
  );
}
