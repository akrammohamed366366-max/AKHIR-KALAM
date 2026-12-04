# بازار سوايا

متجر إلكتروني ولوحة إدارة تعمل على خطة Firebase المجانية (Spark) باستخدام Firebase Authentication وCloud Firestore وFirebase Hosting.

> **ملاحظة مهمة:** هذا المشروع يعمل بالكامل على خطة Firebase المجانية (Spark) — مفيش Cloud Functions ولا Cloud Storage فمفيش فواتير.

## المتطلبات

- Node.js 18 أو أحدث
- حساب Firebase ومشروع على خطة Spark
- ملف متغيرات البيئة `.env.local` (انسخ `.env.example` وأضف مفاتيح Firebase الخاصة بك)

## إعداد متغيرات البيئة (`.env.local`)

1. انسخ ملف القالب `.env.example` إلى `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. افتح لوحة تحكم Firebase -> `Project Settings` -> `General` -> `Your apps` وانسخ القيم إلى `.env.local`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_ADMIN_EMAIL` (البريد الإلكتروني لحساب مدير المتجر)
   - `VITE_APPCHECK_SITE_KEY` (اختياري للإنتاج فقط)

> ملف `.env.local` مستبعد تلقائيًا في `.gitignore` ولن يتم رفعه على GitHub لحماية بيانات مشروعك.

## التشغيل المحلي

```bash
npm install
npm run dev
```

للتحقق من الأنواع قبل البناء:

```bash
npm run typecheck
```

## الربط والرفع على GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<USERNAME>/<REPO_NAME>.git
git push -u origin main
```

عند ربط المستودع بأي خدمة نشر تلقائي (مثل GitHub Actions أو Vercel أو Netlify)، أضف نفس متغيرات البيئة الموجودة في `.env.example` داخل إعدادات **Environment Variables / Secrets** الخاصة بالمنصة قبل تشغيل `npm run build`.

## النشر

اتبع الخطوات التالية بالترتيب لنشر المتجر على Firebase Hosting:

1. تثبيت أداة سطر أوامر Firebase عالميًا:
   ```bash
   npm i -g firebase-tools
   ```
2. تسجيل الدخول بحساب Google المرتبط بمشروع Firebase:
   ```bash
   firebase login
   ```
3. ربط المجلد بمشروع Firebase الخاص بك (أو استبدال `[YOUR_PROJECT_ID]` داخل `.firebaserc`):
   ```bash
   firebase use --add
   ```
4. بناء نسخة الإنتاج:
   ```bash
   npm run build
   ```
5. نشر ملفات الاستضافة (`dist`) على Firebase Hosting:
   ```bash
   npm run deploy
   ```
6. **إضافة الدومين المخصص (لو موجود):** من لوحة تحكم Firebase افتح `Authentication` ثم `Settings` ثم `Authorized domains` وأضف الدومين المخصص ودومين الاستضافة ليعمل تسجيل الدخول بشكل سليم.
7. **نشر قواعد Firestore:** تأكد من نشر محتوى ملف `firestore.rules` (المضبوط على بريد الإدارة `akrammohamed366366@gmail.com`) من لوحة تحكم Firebase (`Firestore Database` -> `Rules` -> `Publish`) أو بالأمر:
   ```bash
   firebase deploy --only firestore:rules
   ```
