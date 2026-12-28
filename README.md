 
<p align="center">
  <img src="docs/brand/logo-512.png" width="110" alt="MyIDM logo" />
</p>

<h1 align="center">MyIDM</h1>

<p align="center">
  Free download manager for Windows and macOS — files, videos and playlists<br/>
  برنامج مجاني لإدارة التنزيلات على ويندوز وماك — ملفات وفيديوهات وقوائم تشغيل
</p>

<p align="center">
  <a href="https://github.com/mohamedmzd0/MDownload-Manager/releases/latest"><b>⬇ Download / تنزيل</b></a>
  &nbsp;·&nbsp;
  <a href="#arabic">العربية</a>
  &nbsp;·&nbsp;
  <a href="#english">English</a>
</p>

---

<a id="arabic"></a>

<div dir="rtl">

## العربية

MyIDM هو برنامج مجاني لإدارة التنزيلات، متاح لأنظمة **Windows وmacOS**، ويساعدك على تنزيل الملفات والفيديوهات وقوائم التشغيل بسهولة وسرعة.

### المميزات

- تنزيل سريع باستخدام أكثر من اتصال لكل ملف.
- إيقاف التنزيل مؤقتًا واستئنافه حتى بعد إعادة تشغيل الجهاز.
- تنزيل الفيديوهات وقوائم التشغيل من YouTube وFacebook وInstagram وTikTok وX وغيرها.
- إمكانية تنزيل الصوت فقط بصيغة MP3.
- التكامل مع متصفحي Chrome وEdge.
- واجهة باللغتين العربية والإنجليزية.
- بدون إعلانات وبدون الحاجة إلى إنشاء حساب.

### 1. تحميل وتثبيت البرنامج

حمّل أحدث إصدار من [صفحة إصدارات MyIDM](https://github.com/mohamedmzd0/MDownload-Manager/releases/latest).

**Windows**

المتطلبات: Windows 10 أو 11 (64 بت).

1. حمّل الملف `MyIDM-Setup-1.0.0.exe`.
2. افتح ملف التثبيت.
3. إذا ظهرت رسالة "Windows protected your PC"، اضغط **More info → Run anyway**. تظهر هذه الرسالة لأن البرنامج غير موقّع رقميًا.
4. اضغط **Install** ثم افتح البرنامج من سطح المكتب.

**macOS**

1. حمّل أحدث إصدار مخصص لنظام macOS من [صفحة الإصدارات](https://github.com/mohamedmzd0/MDownload-Manager/releases/latest).
2. افتح ملف التثبيت أو حزمة التطبيق التي تم تنزيلها.
3. اتبع خطوات التثبيت.
4. افتح MyIDM من مجلد Applications.

إذا منع macOS تشغيل البرنامج بسبب عدم توثيقه رقميًا، راجع **System Settings → Privacy & Security**، ولا تسمح بتشغيله إلا إذا كنت تثق في مصدر الإصدار الذي قمت بتحميله.

### 2. تثبيت FFmpeg (اختياري)

لتحميل الفيديوهات بجودة 1080p و4K واستخراج الصوت بصيغة MP3، تحتاج إلى تثبيت FFmpeg.

**Windows — افتح PowerShell ونفّذ:**

```powershell
winget install Gyan.FFmpeg
```

**macOS — افتح Terminal ونفّذ:**

```bash
brew install ffmpeg
```

بعد التثبيت أعد تشغيل MyIDM.

### 3. الربط مع المتصفح (Chrome / Edge)

يمكنك ربط MyIDM بالمتصفح على Windows وmacOS.

1. افتح MyIDM.
2. انتقل إلى **Settings → Browser Integration**.
3. اضغط **Copy path** بجانب **Extension folder**.
4. افتح المتصفح:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
5. فعّل **Developer mode (وضع المطور)**.
6. اضغط **Load unpacked (تحميل غير محزوم)**.
7. الصق مسار مجلد الإضافة واختر المجلد.
8. ارجع إلى MyIDM واضغط **Test connection (اختبار الاتصال)**.
9. تأكد من ظهور الحالة **✓ Connected**.

**الوصول إلى مجلد الإضافة يدويًا على macOS**

إذا كنت تريد الوصول إلى مجلد الإضافة باستخدام Finder:

1. افتح Finder.
2. اضغط على الاختصار **Command (⌘) + Shift (⇧) + G**.
3. الصق المسار التالي:

```text
~/Library/Application Support/MyIDM/extension
```

4. اضغط Enter.

**ملاحظة:** مجلد `Library` مخفي افتراضيًا داخل مجلد المستخدم في macOS. يمكنك الوصول إليه مباشرة باستخدام الاختصار السابق دون الحاجة إلى إظهار الملفات المخفية.

بعد الربط ستنتقل تنزيلات المتصفح إلى MyIDM، كما يمكنك الضغط بزر الفأرة الأيمن على أي رابط واختيار **Download with MyIDM**.

يجب ترك MyIDM يعمل في الخلفية. عند إغلاق البرنامج، سيعود المتصفح إلى إدارة التنزيلات بشكل طبيعي.

### 4. طريقة الاستخدام

1. اضغط على **New Download (تنزيل جديد)**.
2. الصق رابط التنزيل.
3. اختر جودة الفيديو إذا كان الرابط لفيديو.
4. ابدأ التنزيل.

### حل المشاكل

| المشكلة | الحل |
|---|---|
| الإضافة غير متصلة | تأكد من تشغيل MyIDM، ثم اضغط Reload على الإضافة من صفحة إضافات المتصفح. |
| لا أستطيع العثور على مجلد الإضافة في macOS | افتح Finder واضغط Command + Shift + G والصق مسار الإضافة. |
| لا تظهر جودة 1080p أو 4K أو MP3 | ثبّت FFmpeg وأعد تشغيل MyIDM. |
| YouTube يطلب تسجيل الدخول | افتح Settings → Media → Use browser cookies، واختر متصفحك ثم أغلق المتصفح قبل التنزيل. |
| macOS يمنع تشغيل البرنامج | راجع System Settings → Privacy & Security وتأكد من تحميل الإصدار الرسمي. |

</div>

---

<a id="english"></a>

## English

MyIDM is a free download manager available for **Windows and macOS**, designed to make downloading files, videos and playlists simple and fast.

### Features

- Fast downloads with several connections per file.
- Pause and resume downloads, even after restarting your computer.
- Download videos and playlists from YouTube, Facebook, Instagram, TikTok, X and more.
- Download audio only (MP3).
- Browser integration with Chrome and Edge.
- English and Arabic interface.
- No ads and no account required.

### 1. Download and install

Download the latest version from the [MyIDM Releases page](https://github.com/mohamedmzd0/MDownload-Manager/releases/latest).

**Windows**

Requirements: Windows 10 or 11 (64-bit).

1. Download `MyIDM-Setup-1.0.0.exe`.
2. Open the installer.
3. If Windows displays "Windows protected your PC", click **More info → Run anyway**. This warning appears because the application is not code-signed.
4. Click **Install** and launch MyIDM from the Desktop.

**macOS**

1. Download the latest macOS installer from the [Releases page](https://github.com/mohamedmzd0/MDownload-Manager/releases/latest).
2. Open the downloaded installer or application package.
3. Follow the installation instructions.
4. Launch MyIDM from Applications.

If macOS prevents the application from opening because it is not notarized, check the security warning in **System Settings → Privacy & Security** and only allow the application if you trust the downloaded release.

### 2. Install FFmpeg (optional)

For higher-quality video downloads (1080p/4K) and MP3 audio extraction, FFmpeg is required.

**Windows — PowerShell:**

```powershell
winget install Gyan.FFmpeg
```

**macOS — Terminal:**

```bash
brew install ffmpeg
```

Restart MyIDM after installation.

### 3. Connect your browser (Chrome / Edge)

MyIDM supports browser integration on Windows and macOS.

1. Open MyIDM.
2. Navigate to **Settings → Browser Integration**.
3. Click **Copy path** next to **Extension folder**.
4. Open your browser:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
5. Enable **Developer mode**.
6. Click **Load unpacked**.
7. Paste the copied extension folder path and select the folder.
8. Return to MyIDM and click **Test connection**.
9. Confirm that the status displays **✓ Connected**.

**Finding the extension folder manually on macOS**

If you need to locate the extension folder using Finder:

1. Open Finder.
2. Press **Command (⌘) + Shift (⇧) + G**.
3. Paste the following path:

```text
~/Library/Application Support/MyIDM/extension
```

4. Press Enter.

**Note:** The `Library` folder is hidden by default inside your macOS user folder. The `Command + Shift + G` shortcut opens the Go to Folder dialog, allowing you to access it directly.

Browser downloads will now be handled by MyIDM. You can also right-click a link and select **Download with MyIDM**.

Keep MyIDM running in the background. When it is closed, your browser will handle downloads normally.

### 4. How to use

1. Click **New Download**.
2. Paste the download link.
3. Select the desired video quality if applicable.
4. Start downloading.

### Troubleshooting

| Problem | Solution |
|---|---|
| Extension is not connected | Make sure MyIDM is running, then click Reload on the browser extension. |
| Extension folder not found on macOS | Use Finder → Command + Shift + G and paste the extension path. |
| No 1080p, 4K or MP3 options | Install FFmpeg and restart MyIDM. |
| YouTube asks you to sign in | Open Settings → Media → Use browser cookies, select your browser, then close the browser before downloading. |
| macOS blocks the application | Check System Settings → Privacy & Security and verify that you downloaded the official release. |

---

Created by [Mohamed Abdelaziz](https://mohamed-eldeeb.web.app) · [Developer guide](docs/DEVELOPMENT.md)
