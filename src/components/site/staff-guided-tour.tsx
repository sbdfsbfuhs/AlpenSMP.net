import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

export type StaffTourStep = {
  target: string;
  title: string;
  description: string;
  onEnter?: () => void;
};

type HighlightRect = {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

type TooltipPosition = {
  top: number;
  left: number;
};

const HIGHLIGHT_GUTTER = 8;

export function StaffGuidedTour({
  steps,
  onClose,
  onComplete,
}: {
  steps: readonly StaffTourStep[];
  onClose: () => void;
  onComplete: () => void;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [highlight, setHighlight] = useState<HighlightRect | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState<TooltipPosition>({ top: 16, left: 16 });
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const dialogRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const activeStep = steps[stepIndex];
  const activeStepRef = useRef(activeStep);
  activeStepRef.current = activeStep;
  const activeTarget = activeStep?.target;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(preference.matches);
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    activeStepRef.current?.onEnter?.();
  }, [stepIndex]);

  useEffect(() => {
    if (!activeTarget) {
      onClose();
      return;
    }

    let resizeObserver: ResizeObserver | null = null;
    let updatePosition = () => undefined;
    const frame = window.requestAnimationFrame(() => {
      const targetElement = document.getElementById(activeTarget);
      if (!targetElement) {
        setHighlight(null);
        return;
      }
      for (let ancestor = targetElement.parentElement; ancestor; ancestor = ancestor.parentElement) {
        if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
      }

      targetElement.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "center",
        inline: "nearest",
      });

      updatePosition = () => {
        const bounds = targetElement.getBoundingClientRect();
        const left = Math.min(
          Math.max(HIGHLIGHT_GUTTER, bounds.left - HIGHLIGHT_GUTTER),
          window.innerWidth - HIGHLIGHT_GUTTER,
        );
        const top = Math.min(
          Math.max(HIGHLIGHT_GUTTER, bounds.top - HIGHLIGHT_GUTTER),
          window.innerHeight - HIGHLIGHT_GUTTER,
        );
        const right = Math.min(
          window.innerWidth - HIGHLIGHT_GUTTER,
          Math.max(left, bounds.right + HIGHLIGHT_GUTTER),
        );
        const bottom = Math.min(
          window.innerHeight - HIGHLIGHT_GUTTER,
          Math.max(top, bounds.bottom + HIGHLIGHT_GUTTER),
        );
        const nextHighlight = {
          top,
          left,
          right,
          bottom,
          width: Math.max(0, right - left),
          height: Math.max(0, bottom - top),
        };
        setHighlight(nextHighlight);

        const tooltipHeight = tooltipRef.current?.getBoundingClientRect().height ?? 220;
        const tooltipWidth = Math.min(416, window.innerWidth - 32);
        let tooltipLeft = Math.min(
          Math.max(16, left + nextHighlight.width / 2 - tooltipWidth / 2),
          window.innerWidth - tooltipWidth - 16,
        );
        let tooltipTop: number;

        if (window.innerWidth < 640) {
          tooltipLeft = 16;
          tooltipTop = Math.max(16, window.innerHeight - tooltipHeight - 16);
        } else {
          if (nextHighlight.width > tooltipWidth + 32) {
            if (left >= tooltipWidth + 32) tooltipLeft = left - tooltipWidth - 16;
            else if (window.innerWidth - right >= tooltipWidth + 32) tooltipLeft = right + 16;
          }
          const below = bottom + 14;
          tooltipTop = below + tooltipHeight <= window.innerHeight - 16
            ? below
            : Math.max(16, top - tooltipHeight - 14);
        }

        setTooltipPosition({ top: tooltipTop, left: tooltipLeft });
      };
      updatePosition();
      if (stepIndex === 0) dialogRef.current?.focus();
      resizeObserver = typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updatePosition);
      resizeObserver?.observe(targetElement);
      window.addEventListener("scroll", updatePosition, true);
      window.addEventListener("resize", updatePosition);
    });

    return () => {
      window.cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [activeTarget, onClose, reducedMotion, stepIndex]);

  if (typeof document === "undefined" || !activeStep) return null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
    if (!buttons?.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (document.activeElement === dialogRef.current) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const maskStyle = {
    backgroundColor: "rgba(12, 8, 9, 0.78)",
  };
  const mask = highlight ? (
    <>
      <div className="absolute left-0 right-0 top-0" style={{ ...maskStyle, height: highlight.top }} />
      <div className="absolute bottom-0 left-0 right-0" style={{ ...maskStyle, top: highlight.bottom }} />
      <div className="absolute left-0" style={{ ...maskStyle, top: highlight.top, width: highlight.left, height: highlight.height }} />
      <div className="absolute right-0" style={{ ...maskStyle, top: highlight.top, left: highlight.right, height: highlight.height }} />
      <div
        aria-hidden="true"
        className="absolute rounded-xl border-2 border-white shadow-[0_0_0_2px_var(--color-brand)]"
        style={{
          top: highlight.top,
          left: highlight.left,
          width: highlight.width,
          height: highlight.height,
        }}
      />
    </>
  ) : (
    <div className="absolute inset-0" style={maskStyle} />
  );

  return createPortal(
    <div className="fixed inset-0 z-[150]" onKeyDown={handleKeyDown}>
      <div className="absolute inset-0" aria-hidden="true">
        {mask}
      </div>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="staff-tour-title"
        aria-describedby="staff-tour-description"
        tabIndex={-1}
        className="fixed z-[152] max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-5 text-fg shadow-2xl"
        style={{ top: tooltipPosition.top, left: tooltipPosition.left }}
      >
        <div className="flex justify-end">
          <button type="button" className="btn-ghost min-h-9 px-3 py-1 text-sm" onClick={onClose}>
            Beenden
          </button>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2 id="staff-tour-title" className="mt-3 text-lg font-bold">{activeStep.title}</h2>
          <p id="staff-tour-description" className="mt-2 text-sm leading-6 text-muted">{activeStep.description}</p>
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-xs text-faint" aria-live="polite">
            Schritt {stepIndex + 1} von {steps.length}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-ghost"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
            >
              Zurück
            </button>
            <button
              type="button"
              className="btn-brand"
              onClick={() => {
                if (stepIndex === steps.length - 1) onComplete();
                else setStepIndex((current) => current + 1);
              }}
            >
              {stepIndex === steps.length - 1 ? "Verstanden" : "Weiter"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
