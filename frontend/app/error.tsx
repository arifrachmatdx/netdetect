"use client";

import { useEffect } from "react";
import { AppErrorView } from "@/components/AppErrorView";
import { userFacingError } from "@/lib/api";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Keep technical detail in the console only — never on the UI.
    console.error(error);
  }, [error]);

  const friendly = userFacingError(error, "Halaman ini sedang bermasalah. Coba muat ulang.");

  return (
    <AppErrorView
      code="!"
      title="Ada gangguan sementara"
      description={friendly}
      hint="Data Anda aman. Coba lagi, atau kembali ke beranda jika masalah berlanjut."
      primaryLabel="Coba lagi"
      onPrimary={reset}
      secondaryLabel="Ke beranda"
      secondaryHref="/routers"
    />
  );
}
