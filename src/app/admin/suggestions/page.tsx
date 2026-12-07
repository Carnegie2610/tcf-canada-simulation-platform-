import { SuggestionBoard } from "@/components/organisms/admin/SuggestionBoard";

// Access is enforced by proxy.ts (admin/super_admin) and the admin layout;
// the API routes re-check the role server-side.
export default function SuggestionsAdminPage() {
  return <SuggestionBoard />;
}
