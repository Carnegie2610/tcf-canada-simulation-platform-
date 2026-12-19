"use client";

import { useEffect } from "react";
import { PlanPicker } from "./PlanPicker";
import { lockedReason, type SkillAccess } from "@/lib/student/access";

interface PlanPickerModalProps {
  access: SkillAccess;
  skill: "ee" | "eo";
  onClose: () => void;
}

/** Shown when a student clicks a locked simulation: the plans, right there. */
export function PlanPickerModal({ access, skill, onClose }: PlanPickerModalProps) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 px-4 py-10"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-picker-title"
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-[var(--slate-700)] bg-[var(--slate-950)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="plan-picker-title" className="text-lg font-bold text-[var(--brand-white)]">
              🔒 Choisissez votre forfait
            </h2>
            <p className="mt-1 text-sm text-[var(--slate-400)]">{lockedReason(access)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg px-2 py-1 text-[var(--slate-400)] hover:bg-[var(--slate-800)] hover:text-[var(--brand-white)]"
          >
            ✕
          </button>
        </div>
        <PlanPicker focusSkill={skill} />
      </div>
    </div>
  );
}
