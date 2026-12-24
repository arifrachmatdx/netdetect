# NetDetect — Multi-Router MikroTik Monitor

Stack:

- **Backend:** FastAPI (Python) + SQLite
- **Frontend:** Next.js + Tailwind

Alur: **Login → kelola banyak router → dashboard per router** (sidebar: Ringkasan, Perangkat, Blokir Domain, Log Domain, Pengaturan).

Pendaftaran publik **tidak tersedia**. Setelah clone, login memakai akun yang di-seed otomatis saat backend pertama kali dijalankan.

Aplikasi Flask lama di root (`app/`, `run.py`) masih ada sebagai referensi / legacy.

---

## Akun seed (setelah clone)

Saat API start, `bootstrap` membuat / memastikan akun staf berikut ada:

| Role | Email | Password awal |
|------|-------|----------------|
| Super Admin | `superadmin@netdetect.com` | `ChangeMe-SuperAdmin1!` |
| Admin | `admin@netdetect.com` | `ChangeMe-Admin1!` |

- **Super Admin** — mengelola akun Admin & User, serta seluruh fitur.
- **Admin** — mengelola akun User dan router sesuai wewenang.

Ganti password segera setelah login pertama (lewat kelola akun / edit user), terutama sebelum dipakai di lingkungan nyata.

Definisi seed ada di `backend/app/bootstrap.py` (`SEED_SUPER_ADMIN`, `SEED_ADMIN`).

---

## Cara menjalankan

### 1. Backend API

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # jika belum ada
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API: http://127.0.0.1:8000  
Docs: http://127.0.0.1:8000/docs

### 2. Frontend

```bash
cd frontend
cp .env.local.example .env.local   # jika belum ada
npm install
npm run dev
```

UI: http://127.0.0.1:3000

### 3. Pakai

1. Buka http://127.0.0.1:3000 → **Login** dengan akun seed di atas  
2. **Tambah router** (IP, port API `8728`, user/pass MikroTik)  
3. Klik router → masuk dashboard sidebar  
4. (Opsional) Super Admin / Admin menambah akun User lewat menu **Akun**

---

## Keamanan

- Password akun di-hash (bcrypt)
- Password API MikroTik di DB dienkripsi (Fernet dari `SECRET_KEY`)
- Akses router hanya milik user yang login (JWT)
- Halaman daftar publik dinonaktifkan; akun baru dibuat oleh Super Admin / Admin

Ganti `SECRET_KEY` di `backend/.env` dan password akun seed sebelum dipakai serius.
