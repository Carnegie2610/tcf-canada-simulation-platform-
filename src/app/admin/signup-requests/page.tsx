import { redirect } from "next/navigation";

// Sign-up requests became plan orders (self-service sign-up).
export default function SignupRequestsPage() {
  redirect("/admin/orders");
}
