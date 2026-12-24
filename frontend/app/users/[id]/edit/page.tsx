"use client";

import { useParams } from "next/navigation";
import { UserAccountForm } from "@/components/UserAccountForm";

export default function EditUserPage() {
  const params = useParams();
  const id = Number(params.id);
  return <UserAccountForm mode="edit" userId={Number.isFinite(id) ? id : undefined} />;
}
