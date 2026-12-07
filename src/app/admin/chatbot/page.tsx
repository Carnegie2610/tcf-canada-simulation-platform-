import { ChatbotAdminPanel } from "@/components/organisms/admin/ChatbotAdminPanel";

// Access is enforced by proxy.ts (admin/super_admin) and the admin layout;
// the API routes re-check the role server-side.
export default function ChatbotAdminPage() {
  return <ChatbotAdminPanel />;
}
