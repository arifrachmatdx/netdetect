import { AppErrorView } from "@/components/AppErrorView";

export default function NotFound() {
  return (
    <AppErrorView
      code="404"
      title="Halaman tidak ditemukan"
      description="Alamat yang Anda buka tidak tersedia atau sudah dipindahkan. Periksa tautan, atau kembali ke beranda."
      hint="Jika Anda mengetik URL sendiri, pastikan penulisannya sudah benar."
      primaryLabel="Ke beranda"
      primaryHref="/routers"
      secondaryLabel="Ke login"
      secondaryHref="/login"
    />
  );
}
