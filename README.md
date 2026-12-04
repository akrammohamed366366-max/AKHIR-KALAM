# بازار سوايا

متجر إلكتروني ولوحة إدارة تعمل على خطة Firebase المجانية (Spark) باستخدام Firebase Authentication وCloud Firestore وFirebase Hosting.

> **ملاحظة مهمة:** هذا المشروع يعمل بالكامل على خطة Firebase المجانية (Spark) — مفيش Cloud Functions ولا Cloud Storage فمفيش فواتير.

## المتطلبات

- Node.js 18 أو أحدث
- حساب Firebase ومشروع على خطة Spark
- تعبئة متغيرات البيئة في `.env.local` (انسخ `.env.example` وأضف بيانات مشروعك عند الحاجة)

## التشغيل المحلي

```bash
npm install
npm run dev
```

للتحقق من الأنواع قبل البناء:

```bash
npm run typecheck
```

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
