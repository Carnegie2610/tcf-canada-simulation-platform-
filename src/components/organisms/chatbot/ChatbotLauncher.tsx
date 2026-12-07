"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { Spinner } from "@/components/atoms/Loader";
import { capture } from "@/lib/posthog";
import { isChatbotHiddenOnPath } from "@/lib/chatbot/widget";

// The panel (messages, form, storage) is only downloaded the first time the
// visitor opens the assistant, so it adds nothing to the first page load.
const loadPanel = () => import("./ChatbotPanel").then((m) => m.ChatbotPanel);
const ChatbotPanel = dynamic(loadPanel, {
  ssr: false,
  loading: () => (
    <div className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--slate-800)] text-[var(--slate-200)] shadow-lg">
      <Spinner size="sm" />
    </div>
  ),
});

interface ChatbotLauncherProps {
  /**
   * "aboveWhatsApp" on public pages, where the WhatsApp button already sits in
   * the bottom-right corner; "corner" in the student dashboard.
   */
  placement?: "corner" | "aboveWhatsApp";
}

export function ChatbotLauncher({ placement = "corner" }: ChatbotLauncherProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    // give focus back to the launcher once it is rendered again
    requestAnimationFrame(() => buttonRef.current?.focus());
  }, []);

  if (isChatbotHiddenOnPath(pathname)) return null;

  if (open) return <ChatbotPanel onClose={close} />;

  const position = placement === "aboveWhatsApp" ? "bottom-24 right-6" : "bottom-6 right-6";

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => {
        setOpen(true);
        capture("chatbot_opened", { path: pathname });
      }}
      // warm the panel chunk as soon as the visitor shows intent
      onPointerEnter={() => void loadPanel()}
      onFocus={() => void loadPanel()}
      aria-label="Ouvrir l'assistant Objectif 4C2"
      aria-haspopup="dialog"
      className={`fixed ${position} z-50 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[var(--brand-red)] to-blue-600 text-2xl text-white shadow-lg transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--slate-950)]`}
    >
      <span aria-hidden="true">💬</span>
    </button>
  );
}
