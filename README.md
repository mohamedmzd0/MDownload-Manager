<p align="center">
  <img src="docs/brand/logo-512.png" width="110" alt="MyIDM logo" />
</p>

<h1 align="center">MyIDM</h1>

<p align="center">
  Free download manager for Windows — files, videos and playlists<br/>
  برنامج مجاني لإدارة التنزيلات على ويندوز — ملفات وفيديوهات وقوائم تشغيل
</p>

<p align="center">
  <a href="https://github.com/mohamedmzd0/MDownload-Manager/releases/latest"><b>⬇ Download / تنزيل</b></a>
  &nbsp;·&nbsp; <a href="#english">English</a>
  &nbsp;·&nbsp; <a href="#arabic">العربية</a>
</p>

![MyIDM main window](docs/screenshot-main.png)

<a id="english"></a>

## English

### Features

- Fast downloads with several connections per file
- Pause and resume, even after a restart
- Videos and playlists from YouTube, Facebook, Instagram, TikTok, X and more, or MP3 audio only
- Works with Chrome and Edge
- English and Arabic, no ads, no account

### 1. Install

You need Windows 10 or 11 (64-bit).

1. Open the [latest release](https://github.com/mohamedmzd0/MDownload-Manager/releases/latest) and download **`MyIDM-Setup-1.0.0.exe`**.
2. Open the file. If Windows shows "Windows protected your PC", click **More info → Run anyway**. It appears because the app is not code-signed.
3. Click **Install**, then open **MyIDM** from the Desktop.

**For 1080p/4K video and MP3**, also install FFmpeg. Open PowerShell, run this, then restart MyIDM:

```powershell
winget install Gyan.FFmpeg
```

### 2. Connect your browser (Chrome / Edge)

1. In MyIDM, open **Settings → Browser Integration** and click **Copy path** next to **Extension folder**.
2. In the browser, open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Turn on **Developer mode**.
4. Click **Load unpacked**, paste the path and select the folder.
5. Back in MyIDM, click **Test connection**. You should see **✓ Connected**.

Browser downloads now go to MyIDM, and right-clicking a link shows **Download with MyIDM**. Keep MyIDM running; when it is closed, the browser downloads normally.

### 3. Use it

Click **New Download**, paste a link, choose the quality if it is a video, and download.

### Problems?

| Problem | Fix |
|---|---|
| Extension is not connected | Open MyIDM, then press **Reload** on the extension in the extensions page |
| No 1080p, 4K or MP3 | Install FFmpeg (step 1) and restart MyIDM |
| YouTube says "Sign in to confirm you're not a bot" | **Settings → Media → Use browser cookies**, choose your browser, then close that browser before downloading |

<a id="arabic"></a>

<div dir="rtl">

## العربية

### المميزات

- تنزيل سريع بأكثر من اتصال لكل ملف
- إيقاف مؤقت واستئناف، حتى بعد إعادة تشغيل الجهاز
- تنزيل الفيديوهات وقوائم التشغيل من YouTube وFacebook وInstagram وTikTok وX وغيرها، أو الصوت فقط MP3
- يعمل مع Chrome وEdge
- بالعربية والإنجليزية، بدون إعلانات وبدون حساب

### 1. التثبيت

تحتاج إلى Windows 10 أو 11 (64 بت).

1. افتح [آخر إصدار](https://github.com/mohamedmzd0/MDownload-Manager/releases/latest) ونزّل الملف **`MyIDM-Setup-1.0.0.exe`**.
2. افتح الملف. إذا ظهرت رسالة "Windows protected your PC" فاضغط **More info** ثم **Run anyway**. تظهر الرسالة لأن البرنامج غير موقّع رقميًا.
3. اضغط **Install**، ثم افتح **MyIDM** من سطح المكتب.

لتغيير لغة البرنامج إلى العربية: افتح **Settings**، ثم **About**، ثم **Language**، واختر **العربية**.

**لفيديوهات 1080p و4K وملفات MP3** ثبّت FFmpeg أيضًا. افتح PowerShell ونفّذ هذا الأمر، ثم أعد تشغيل MyIDM:

</div>

```powershell
winget install Gyan.FFmpeg
```

<div dir="rtl">

### 2. الربط مع المتصفح (Chrome / Edge)

1. في MyIDM افتح **الإعدادات ← التكامل مع المتصفح**، واضغط **نسخ المسار** بجانب **مجلد الإضافة**.
2. في المتصفح افتح `chrome://extensions` (في Chrome) أو `edge://extensions` (في Edge).
3. فعّل **وضع المطور** (Developer mode).
4. اضغط **Load unpacked** (تحميل غير محزوم)، والصق المسار واختر المجلد.
5. ارجع إلى MyIDM واضغط **اختبار الاتصال**. يجب أن تظهر **✓ متصل**.

الآن تنتقل تنزيلات المتصفح إلى MyIDM، ويظهر خيار **تنزيل باستخدام MyIDM** عند الضغط على أي رابط بزر الفأرة الأيمن. اترك MyIDM يعمل في الخلفية؛ وإذا أغلقته ينزّل المتصفح الملفات بشكل عادي.

### 3. الاستخدام

اضغط **تنزيل جديد**، والصق الرابط، واختر الجودة إذا كان فيديو، ثم ابدأ التنزيل.

### حل المشاكل

| المشكلة | الحل |
|---|---|
| الإضافة غير متصلة | افتح MyIDM، ثم اضغط **Reload** على الإضافة في صفحة الإضافات |
| لا تظهر جودة 1080p أو 4K أو MP3 | ثبّت FFmpeg (الخطوة 1) وأعد تشغيل MyIDM |
| YouTube يطلب تسجيل الدخول للتأكد من أنك لست روبوتًا | **الإعدادات ← الوسائط ← استخدام ملفات تعريف المتصفح**، واختر متصفحك، ثم أغلقه قبل التنزيل |

</div>

---

Created by [Mohamed Abdelaziz](https://mohamed-eldeeb.web.app) · [Developer guide](docs/DEVELOPMENT.md)
