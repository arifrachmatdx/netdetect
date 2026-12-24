"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

/** Hotspot digabung ke halaman Perangkat — redirect agar link lama tetap jalan. */
export default function HotspotRedirectPage() {
  const { id } = useParams();
  const router = useRouter();

  useEffect(() => {
    router.replace(`/routers/${id}/devices`);
  }, [id, router]);

  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">
      Mengalihkan ke Perangkat & Hotspot…
    </div>
  );
}
