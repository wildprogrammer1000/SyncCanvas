import { useRef, type MouseEvent, type ReactNode } from "react";

function isBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } =
    event.currentTarget.getBoundingClientRect();
  return (
    event.clientX < left ||
    event.clientX >= right ||
    event.clientY < top ||
    event.clientY >= bottom
  );
}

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
  const startedOutside = useRef(false);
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
      onPointerDownCapture={(event) => {
        startedOutside.current = isBackdrop(event);
      }}
      onClick={(event) => {
        if (startedOutside.current && isBackdrop(event)) onDismiss?.();
        startedOutside.current = false;
      }}
    >
      {children}
    </dialog>
  );
}
