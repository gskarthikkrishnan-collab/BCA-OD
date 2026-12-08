# Digital OD — Academic On-Duty Request & Approval Platform

A minimal, animated Digital On-Duty (OD) platform for **BCA** students (Years 1, 2, 3), Faculty / Class Advisors, and HOD built with **React, Vite, TypeScript, Tailwind CSS v4, Motion for React, TanStack Query, React Hook Form + Zod, jsQR Camera Scanning, Cloudinary Uploads, and Firebase (Google Auth & Cloud Firestore)**.

---

## 1. Google Sign-In & Role Policy

- **Google-only Authentication**: Users sign in exclusively via Google (`signInWithPopup`).
- **Allowed Domain & Role Mapping**: Defined in [src/lib/authPolicy.ts](file:///d:/College/projects/Zyro%20OD/src/lib/authPolicy.ts) and mirrored server-side in [firestore.rules](file:///d:/College/projects/Zyro%20OD/firestore.rules):
  - **Students**: Any Google account ending with `@alphagroup.edu` (Department: BCA, Years: 1, 2, 3)
  - **HOD (temporary test email)**: `gskarthikkrishnan@gmail.com`
  - **Faculty / Staff (temporary test email)**: `karthikkrishnangs@gmail.com`
  - **Updating for production**: Update `HOD_EMAIL` and `FACULTY_EMAILS` in `src/lib/authPolicy.ts` and `isHodEmail()` / `isFacultyEmail()` in `firestore.rules`.

---

## 2. Cloudinary Setup (PDF & Image Proof Uploads)

1. Sign in to [cloudinary.com](https://cloudinary.com) and copy your **Cloud Name** from the Dashboard.
2. Go to **Settings → Upload → Upload Presets → Add upload preset**:
   - **Signing Mode**: `Unsigned`
   - **Upload preset name**: e.g. `digital_od_unsigned`
   - Save the preset.
3. Go to **Settings → Security** and enable **"Allow delivery of PDF and ZIP files"** so Faculty & HOD can open uploaded PDF proofs directly via `secure_url`.
4. Fill these two values in `.env`:
   ```env
   VITE_CLOUDINARY_CLOUD_NAME=your_cloud_name
   VITE_CLOUDINARY_UPLOAD_PRESET=your_unsigned_preset_name
   VITE_CLOUDINARY_FOLDER=digital-od
   ```

---

## 3. Firebase Setup & Running Locally

1. Install dependencies (`npm install`).
2. Ensure `.env` has your `VITE_FIREBASE_*` and `VITE_CLOUDINARY_*` values.
3. In the Firebase Console:
   - Enable **Authentication → Sign-in method → Google**.
   - Create **Cloud Firestore** database and publish `firestore.rules`.
4. Start locally:
   ```bash
   npm run dev
   ```
