'use strict';

/* MyIDM renderer translations: English (default) and Arabic (RTL). */
(function () {
  const DICTS = {
    en: {
      'brand.sub': 'Internet Download Manager',
      'titlebar.speed.title': 'Total download speed',

      'nav.new': 'New Download',
      'nav.all': 'All Downloads',
      'nav.downloading': 'Downloading',
      'nav.queued': 'Queued & Paused',
      'nav.completed': 'Completed',
      'nav.failed': 'Failed',
      'nav.media': 'Media',
      'nav.settings': 'Settings',

      'sidebar.totalSpeed': 'Total speed',
      'sidebar.noActive': 'No active downloads',
      'sidebar.apiStarting': 'Browser API: starting…',
      'sidebar.credit': 'Created by <a class="credit-link" href="https://mohamed-eldeeb.web.app" target="_blank" rel="noopener noreferrer">Mohamed Abdelaziz</a>',

      'search.placeholder': 'Search downloads…',
      'topbar.resumeAll': 'Resume all',
      'topbar.resumeAll.title': 'Resume all paused downloads',
      'topbar.pauseAll': 'Pause all',
      'topbar.pauseAll.title': 'Pause all active downloads',
      'topbar.clear': 'Clear completed',
      'topbar.clear.title': 'Remove finished downloads from the list (files are kept)',

      'columns.file': 'File',
      'columns.size': 'Size',
      'columns.progress': 'Progress',
      'columns.speed': 'Speed',
      'columns.eta': 'ETA',

      'view.all': 'All Downloads',
      'view.downloading': 'Downloading',
      'view.queued': 'Queued & Paused',
      'view.completed': 'Completed',
      'view.failed': 'Failed Downloads',
      'view.media': 'Media Downloads',
      'view.settings': 'Settings',
      'view.fallback': 'Downloads',

      'empty.all.title': 'No downloads yet',
      'empty.all.text': 'Click New Download and paste a link — or just copy a link and MyIDM will offer to download it.',
      'empty.all.credit': 'Created by <a class="credit-link" href="https://mohamed-eldeeb.web.app" target="_blank" rel="noopener noreferrer">Mohamed Abdelaziz</a>',
      'empty.downloading.title': 'Nothing downloading',
      'empty.downloading.text': 'Start a new download and it will appear here with live speed and progress.',
      'empty.queued.title': 'Nothing queued or paused',
      'empty.queued.text': 'Downloads waiting for a free slot, or paused by you, will appear here.',
      'empty.completed.title': 'No completed downloads yet',
      'empty.completed.text': 'Finished downloads are kept here until you clear them.',
      'empty.failed.title': 'No failed downloads',
      'empty.failed.text': 'Downloads that fail (network errors, 404, …) show up here so you can retry them.',
      'empty.media.title': 'No media downloads yet',
      'empty.media.text': 'Paste a YouTube, Facebook, Instagram, TikTok, X or Vimeo link in New Download to pick a quality and download it.',
      'empty.searching.title': 'No matches',
      'empty.searching.text': 'No downloads match your search.',

      'header.active': '{n} active',
      'header.queued': '{n} queued',
      'header.noActive': 'No active downloads',
      'header.api': 'Browser API: 127.0.0.1:{port}',
      'header.apiOffline': 'Browser API: offline',

      'settings.downloads': 'Downloads',
      'settings.downloadFolder': 'Download folder',
      'settings.maxConcurrent': 'Simultaneous downloads',
      'settings.maxConcurrent.hint': 'How many files download at the same time (1–10). Others wait in the queue.',
      'settings.connections': 'Connections per download',
      'settings.connections.hint': 'Parallel segments per file (1–16). Used for new downloads.',
      'settings.speedLimit': 'Speed limit (KB/s)',
      'settings.speedLimit.hint': '0 = unlimited. Applies to the total of all downloads.',
      'settings.port': 'Browser API port',
      'settings.port.hint': 'Local API for the browser extension. Restart MyIDM after changing.',
      'settings.toggle.autoStart': 'Start downloads automatically',
      'settings.toggle.autoStart.hint': 'When off, new downloads are added as paused.',
      'settings.toggle.clipboard': 'Monitor clipboard for links',
      'settings.toggle.clipboard.hint': 'Copy a link and MyIDM offers to download it.',
      'settings.toggle.notifyStart': 'Notify me when a download starts',
      'settings.toggle.notifyStart.hint': 'Shows a Windows notification when a download begins.',
      'settings.toggle.notifyComplete': 'Notify me when a download completes',
      'settings.toggle.notifyComplete.hint': 'Shows a Windows notification.',
      'settings.toggle.tray': 'Minimize to system tray on close',
      'settings.toggle.tray.hint': 'Closing the window keeps downloads running in the tray. Quit from the tray icon to stop MyIDM completely.',
      'settings.toggle.launch': 'Start MyIDM with Windows',
      'settings.toggle.launch.hint': 'Starts quietly in the system tray when you sign in.',
      'settings.integration': 'Browser Integration',
      'settings.api.checking': 'Local API: checking…',
      'settings.extensionFolder': 'Extension folder',
      'settings.openFolder': 'Open folder',
      'settings.copyPath': 'Copy path',
      'settings.steps.html':
        '<li>Open <code>chrome://extensions</code> in Chrome (or <code>edge://extensions</code> in Edge).</li>' +
        '<li>Turn on <b>Developer mode</b> (top-right).</li>' +
        '<li>Click <b>Load unpacked</b> and select the extension folder shown above.</li>' +
        '<li>Pin <b>MyIDM Integration</b> to the toolbar. Keep MyIDM running in the background.</li>',
      'settings.integration.muted':
        'The extension takes over browser downloads, adds “Download with MyIDM” to the right-click menu, and detects videos on pages (YouTube, Facebook, Instagram, TikTok, X, Vimeo and more).',
      'settings.testConnection': 'Test the connection',
      'settings.testConnection.btn': 'Test connection',
      'settings.media': 'Media (YouTube, Facebook & more)',
      'settings.cookies': 'Use browser cookies for YouTube / Facebook',
      'settings.cookies.off': 'Off (public videos only)',
      'settings.cookies.hint':
        'Needed for private / age-restricted / “sign in to confirm you’re not a bot” videos. Close the selected browser completely if cookie reading fails.',
      'settings.ffmpeg': 'FFmpeg (for merging video + audio and MP3)',
      'settings.ffmpeg.placeholder': 'Auto-detected from PATH',
      'settings.ffmpeg.hint':
        'Leave empty to auto-detect. Without FFmpeg, downloads use single-file formats and audio-only keeps the original format.',
      'settings.tool.runtime': 'JS runtime (YouTube)',
      'settings.media.tip':
        'Tip: YouTube videos often expose a “Sign in to confirm you’re not a bot” check. Enabling browser cookies for the browser where you are signed in to YouTube resolves it.',
      'settings.about': 'About MyIDM',
      'settings.about.desc':
        'A fast, modern download manager: multi-connection downloads, pause & resume, queueing, speed limit, browser integration and media downloads via yt-dlp.',
      'settings.language': 'Language',
      'settings.language.hint': 'Changes the app language immediately. Arabic uses a right-to-left layout.',
      'settings.about.version': 'Version',
      'settings.about.creator': 'Created by',
      'settings.about.dataFolder': 'Data folder',
      'settings.about.downloader': 'Built-in downloader',
      'settings.about.downloader.value': 'HTTP/HTTPS with Range requests',

      'add.title': 'New Download',
      'add.link': 'Link',
      'add.link.placeholder': 'https://example.com/file.zip  or  https://www.youtube.com/watch?v=…',
      'add.link.hint':
        'Direct file links download with multiple connections. YouTube, Facebook, Instagram, TikTok, X and similar pages open a quality picker.',
      'add.saveTo': 'Save to',
      'add.advanced': 'Advanced options',
      'add.saveAs': 'Save as (optional)',
      'add.saveAs.placeholder': 'file name',
      'add.connections': 'Connections',
      'add.referer': 'Referer (optional)',
      'add.cookie': 'Cookie header (optional)',
      'add.cookie.placeholder': 'name=value; other=value',

      'media.title': 'Download Media',
      'media.loading.title': 'Fetching media information…',
      'media.loading.sub': 'Asking yt-dlp for the available qualities. This can take a few seconds.',
      'media.quality': 'Quality',
      'media.note': 'Video and audio are merged automatically with FFmpeg when available.',
      'media.note.ffmpeg':
        'FFmpeg was not found on this PC, so video + audio cannot be merged; downloads will use single-file formats. You can set the FFmpeg path in Settings.',
      'media.note.ready':
        'Video and audio are merged automatically into MP4 with FFmpeg. Pause / resume works for media downloads too.',
      'media.playlist.note':
        'All videos are queued with the quality you pick and saved in a “{title}” folder inside “Save to”. Each video is a separate download, so you can pause, resume or remove it individually.',

      'confirm.removeTitle': 'Remove download?',

      'common.browse': 'Browse…',
      'common.open': 'Open',
      'common.close': 'Close',
      'common.cancel': 'Cancel',
      'common.download': 'Download',
      'common.dismiss': 'Dismiss',
      'common.areYouSure': 'Are you sure?',
      'common.analyzing': 'Analyzing…',
      'common.done': 'Done',
      'common.unknownSize': 'unknown size',

      'row.fetchingInfo': 'fetching media info…',
      'row.analyzingLink': 'analyzing link…',
      'row.connections': '{a}/{b} connections',
      'row.singleStream': 'single stream',
      'row.queuePos': 'queue #{n}',
      'row.resumable': 'resumable',
      'row.restartOnResume': 'will restart on resume',
      'row.doneSize': '{size} done',
      'row.downloading': 'Downloading',
      'row.fetchingInfoTitle': 'Fetching media info…',
      'row.analyzingLinkTitle': 'Analyzing link…',
      'row.queuedN': 'Queued #{n}',
      'row.queued': 'Queued',
      'row.paused': 'Paused',
      'row.completed': 'Completed',
      'row.failed': 'Failed',
      'row.phase.starting': 'Starting download…',
      'row.phase.downloading': 'Downloading…',
      'row.phase.merging': 'Merging video and audio…',
      'row.phase.converting': 'Converting audio to MP3…',
      'row.phase.processing': 'Processing…',

      'act.pause': 'Pause',
      'act.remove': 'Remove',
      'act.resume': 'Resume',
      'act.retry': 'Retry',
      'act.open': 'Open file',
      'act.folder': 'Show in folder',

      'toast.fileMissing': 'The file or folder no longer exists.',
      'confirm.removeCompletedTitle': 'Remove completed download?',
      'confirm.removeCompletedMessage':
        '“{name}” is saved at:\n{path}\n\nYou can remove it from the list only, or also delete the file from disk.',
      'confirm.removeItemTitle': 'Remove download?',
      'confirm.removeItemMessage': 'Stop and remove “{name}”? Any partially downloaded data will be deleted.',
      'btn.removeFromList': 'Remove from list',
      'btn.deleteFile': 'Delete file',
      'btn.remove': 'Remove',
      'toast.deleted': 'Deleted “{name}”',
      'toast.downloadRemoved': 'Download removed',

      'add.err.empty': 'Please paste a link to download.',
      'add.err.invalid': 'That does not look like a valid link. It must start with http:// or https://',
      'add.err.protocol': 'Only http:// and https:// links are supported.',
      'toast.linkExists': 'That link is already in your download list.',
      'toast.linkAdded': 'Added “{name}” to downloads',
      'toast.couldNotAdd': 'Could not add link: {msg}',

      'media.untitled': 'Untitled media',
      'media.playlist': 'Playlist',
      'media.videoCountOne': '1 video',
      'media.videoCountMany': '{n} videos',
      'media.total': '{n} total',
      'media.totalDuration': '{dur} total',
      'media.live': 'LIVE',
      'media.videoN': 'Video {n}',
      'media.moreOne': '… and 1 more video',
      'media.moreMany': '… and {n} more videos',
      'media.downloadAll': 'Download all ({n})',
      'media.playlistExists': 'That playlist is already in your download list.',
      'media.playlistQueued': 'Queued {which} from “{title}” — {label}',
      'media.countVideos': '{n} videos',
      'media.countOfVideos': '{a} of {b} videos',
      'media.mediaExists': 'That media is already in your download list.',
      'media.downloadingToast': 'Downloading “{title}” — {label}',

      'api.running': 'Local API running on http://127.0.0.1:{port}',
      'api.notRunning': 'Local API is not running — browser integration is unavailable.',
      'api.test.testing': 'Testing…',
      'api.test.ok': '✓ Connected — MyIDM API v{version} responded on port {port}',
      'api.test.unexpected': 'Unexpected response from the API',
      'api.test.fail': '✗ No response. Is MyIDM running? Try restarting it.',

      'tool.bundled': 'Bundled',
      'tool.system': 'System',
      'tool.ready': 'ready',
      'tool.ytdlpMissing': 'yt-dlp not found',
      'tool.ffmpegFound': 'Found • {path}',
      'tool.ffmpegMissing': 'Not found — merging & MP3 disabled',
      'tool.deno': 'Deno (bundled)',
      'tool.node': 'Node.js (system)',
      'tool.runtimeMissing': 'None — some YouTube formats may be limited',
      'tool.executable': 'Executable',

      'toast.settingsSaved': 'Settings saved',
      'toast.settingFailed': 'Could not save setting: {msg}',
      'toast.folderUpdated': 'Download folder updated',
      'toast.ffmpegUpdated': 'FFmpeg path updated',
      'toast.extCopied': 'Extension folder path copied',

      'clear.none': 'There are no completed downloads to clear.',
      'clear.title': 'Clear completed downloads?',
      'clear.messageOne':
        'Remove 1 completed download from the list?\n\n“Clear list” keeps the downloaded files on your computer. “Clear list + delete files” also deletes them from disk.',
      'clear.messageMany':
        'Remove {n} completed downloads from the list?\n\n“Clear list” keeps the downloaded files on your computer. “Clear list + delete files” also deletes them from disk.',
      'clear.list': 'Clear list',
      'clear.listAndFiles': 'Clear list + delete files',
      'clear.doneFiles': 'Completed downloads and their files were deleted.',
      'clear.doneList': 'Completed downloads were cleared from the list.',

      'clipboard.copied': 'Link copied: {short}',

      'unit.perSecond': '/s',
      'eta.seconds': '{n}s',
      'eta.minutes': '{m}m {s}s',
      'eta.hours': '{h}h {m}m',
    },

    ar: {
      'brand.sub': 'مدير التنزيلات',
      'titlebar.speed.title': 'إجمالي سرعة التنزيل',

      'nav.new': 'تنزيل جديد',
      'nav.all': 'كل التنزيلات',
      'nav.downloading': 'قيد التنزيل',
      'nav.queued': 'في الانتظار ومتوقف',
      'nav.completed': 'مكتملة',
      'nav.failed': 'فاشلة',
      'nav.media': 'وسائط',
      'nav.settings': 'الإعدادات',

      'sidebar.totalSpeed': 'إجمالي السرعة',
      'sidebar.noActive': 'لا توجد تنزيلات نشطة',
      'sidebar.apiStarting': 'واجهة المتصفح: جارٍ التشغيل…',
      'sidebar.credit': 'صنعه <a class="credit-link" href="https://mohamed-eldeeb.web.app" target="_blank" rel="noopener noreferrer">Mohamed Abdelaziz</a>',

      'search.placeholder': 'ابحث في التنزيلات…',
      'topbar.resumeAll': 'استئناف الكل',
      'topbar.resumeAll.title': 'استئناف كل التنزيلات المتوقفة',
      'topbar.pauseAll': 'إيقاف الكل مؤقتًا',
      'topbar.pauseAll.title': 'إيقاف كل التنزيلات النشطة مؤقتًا',
      'topbar.clear': 'مسح المكتملة',
      'topbar.clear.title': 'إزالة التنزيلات المنتهية من القائمة (تبقى الملفات)',

      'columns.file': 'الملف',
      'columns.size': 'الحجم',
      'columns.progress': 'التقدم',
      'columns.speed': 'السرعة',
      'columns.eta': 'الوقت المتبقي',

      'view.all': 'كل التنزيلات',
      'view.downloading': 'قيد التنزيل',
      'view.queued': 'في الانتظار ومتوقف',
      'view.completed': 'مكتملة',
      'view.failed': 'التنزيلات الفاشلة',
      'view.media': 'تنزيلات الوسائط',
      'view.settings': 'الإعدادات',
      'view.fallback': 'التنزيلات',

      'empty.all.title': 'لا توجد تنزيلات بعد',
      'empty.all.text': 'انقر على «تنزيل جديد» والصق رابطًا — أو انسخ رابطًا فقط وسيعرض MyIDM تنزيله.',
      'empty.all.credit': 'صنعه <a class="credit-link" href="https://mohamed-eldeeb.web.app" target="_blank" rel="noopener noreferrer">Mohamed Abdelaziz</a>',
      'empty.downloading.title': 'لا شيء قيد التنزيل',
      'empty.downloading.text': 'ابدأ تنزيلًا جديدًا وسيظهر هنا مع السرعة والتقدم المباشرين.',
      'empty.queued.title': 'لا شيء في الانتظار أو متوقف',
      'empty.queued.text': 'ستظهر هنا التنزيلات التي تنتظر دورًا أو التي أوقفتها.',
      'empty.completed.title': 'لا توجد تنزيلات مكتملة بعد',
      'empty.completed.text': 'تُحفظ التنزيلات المنتهية هنا حتى تمسحها.',
      'empty.failed.title': 'لا توجد تنزيلات فاشلة',
      'empty.failed.text': 'تظهر هنا التنزيلات التي فشلت (أخطاء الشبكة، 404، …) لتتمكن من إعادة المحاولة.',
      'empty.media.title': 'لا توجد تنزيلات وسائط بعد',
      'empty.media.text':
        'الصق رابط YouTube أو Facebook أو Instagram أو TikTok أو X أو Vimeo في «تنزيل جديد» لاختيار الجودة وتنزيله.',
      'empty.searching.title': 'لا توجد نتائج',
      'empty.searching.text': 'لا توجد تنزيلات تطابق بحثك.',

      'header.active': '{n} نشط',
      'header.queued': '{n} في الانتظار',
      'header.noActive': 'لا توجد تنزيلات نشطة',
      'header.api': 'واجهة المتصفح: 127.0.0.1:{port}',
      'header.apiOffline': 'واجهة المتصفح: غير متصلة',

      'settings.downloads': 'التنزيلات',
      'settings.downloadFolder': 'مجلد التنزيل',
      'settings.maxConcurrent': 'التنزيلات المتزامنة',
      'settings.maxConcurrent.hint': 'عدد الملفات التي تُنزَّل في الوقت نفسه (1–10). ينتظر الباقي في قائمة الانتظار.',
      'settings.connections': 'الاتصالات لكل تنزيل',
      'settings.connections.hint': 'أجزاء متوازية لكل ملف (1–16). تُستخدم للتنزيلات الجديدة.',
      'settings.speedLimit': 'حد السرعة (كيلوبايت/ث)',
      'settings.speedLimit.hint': '0 = بلا حد. يُطبق على مجموع كل التنزيلات.',
      'settings.port': 'منفذ واجهة المتصفح',
      'settings.port.hint': 'واجهة محلية لإضافة المتصفح. أعد تشغيل MyIDM بعد التغيير.',
      'settings.toggle.autoStart': 'بدء التنزيلات تلقائيًا',
      'settings.toggle.autoStart.hint': 'عند الإيقاف، تُضاف التنزيلات الجديدة متوقفة.',
      'settings.toggle.clipboard': 'مراقبة الحافظة للروابط',
      'settings.toggle.clipboard.hint': 'انسخ رابطًا وسيعرض MyIDM تنزيله.',
      'settings.toggle.notifyStart': 'أعلمني عند بدء التنزيل',
      'settings.toggle.notifyStart.hint': 'يعرض إشعار Windows عند بدء التنزيل.',
      'settings.toggle.notifyComplete': 'أعلمني عند اكتمال التنزيل',
      'settings.toggle.notifyComplete.hint': 'يعرض إشعار Windows.',
      'settings.toggle.tray': 'التصغير إلى شريط النظام عند الإغلاق',
      'settings.toggle.tray.hint':
        'إغلاق النافذة يُبقي التنزيلات تعمل في شريط النظام. اختر إنهاء من أيقونة الشريط لإيقاف MyIDM تمامًا.',
      'settings.toggle.launch': 'تشغيل MyIDM مع Windows',
      'settings.toggle.launch.hint': 'يبدأ بهدوء في شريط النظام عند تسجيل الدخول.',
      'settings.integration': 'التكامل مع المتصفح',
      'settings.api.checking': 'الواجهة المحلية: جارٍ التحقق…',
      'settings.extensionFolder': 'مجلد الإضافة',
      'settings.openFolder': 'فتح المجلد',
      'settings.copyPath': 'نسخ المسار',
      'settings.steps.html':
        '<li>افتح <code>chrome://extensions</code> في Chrome (أو <code>edge://extensions</code> في Edge).</li>' +
        '<li>فعّل <b>وضع المطور</b> (أعلى اليمين).</li>' +
        '<li>انقر على <b>تحميل غير محزوم</b> واختر مجلد الإضافة الموضح أعلاه.</li>' +
        '<li>ثبّت <b>MyIDM Integration</b> على شريط الأدوات. أبقِ MyIDM يعمل في الخلفية.</li>',
      'settings.integration.muted':
        'تتولى الإضافة تنزيلات المتصفح، وتضيف «تنزيل باستخدام MyIDM» إلى قائمة النقر بزر الفأرة الأيمن، وتكتشف مقاطع الفيديو في الصفحات (YouTube وFacebook وInstagram وTikTok وX وVimeo وغيرها).',
      'settings.testConnection': 'اختبار الاتصال',
      'settings.testConnection.btn': 'اختبار الاتصال',
      'settings.media': 'الوسائط (YouTube وFacebook وغيرها)',
      'settings.cookies': 'استخدام ملفات تعريف المتصفح لـ YouTube / Facebook',
      'settings.cookies.off': 'إيقاف (الفيديوهات العامة فقط)',
      'settings.cookies.hint':
        'مطلوبة للفيديوهات الخاصة أو المقيدة بالعمر أو التي تطلب «تسجيل الدخول للتأكد من أنك لست روبوتًا». أغلق المتصفح المحدد تمامًا إذا فشلت قراءة ملفات تعريف الارتباط.',
      'settings.ffmpeg': 'FFmpeg (لدمج الفيديو والصوت وMP3)',
      'settings.ffmpeg.placeholder': 'يُكتشف تلقائيًا من PATH',
      'settings.ffmpeg.hint':
        'اتركه فارغًا للاكتشاف التلقائي. بدون FFmpeg تُستخدم صيغ أحادية الملف، ويحتفظ الصوت فقط بالصيغة الأصلية.',
      'settings.tool.runtime': 'بيئة تشغيل JS (YouTube)',
      'settings.media.tip':
        'نصيحة: غالبًا ما تطلب فيديوهات YouTube التحقق «سجّل الدخول للتأكد من أنك لست روبوتًا». تفعيل ملفات تعريف المتصفح الذي سجلت الدخول منه إلى YouTube يحل المشكلة.',
      'settings.about': 'حول MyIDM',
      'settings.about.desc':
        'مدير تنزيلات سريع وحديث: تنزيلات متعددة الاتصالات، إيقاف مؤقت واستئناف، قائمة انتظار، حد للسرعة، تكامل مع المتصفح وتنزيل الوسائط عبر yt-dlp.',
      'settings.language': 'اللغة',
      'settings.language.hint': 'يغيّر لغة التطبيق فورًا. العربية تستخدم تخطيطًا من اليمين إلى اليسار.',
      'settings.about.version': 'الإصدار',
      'settings.about.creator': 'صنعه',
      'settings.about.dataFolder': 'مجلد البيانات',
      'settings.about.downloader': 'محرك التنزيل المدمج',
      'settings.about.downloader.value': 'HTTP/HTTPS مع طلبات النطاق',

      'add.title': 'تنزيل جديد',
      'add.link': 'الرابط',
      'add.link.placeholder': 'https://example.com/file.zip  أو  https://www.youtube.com/watch?v=…',
      'add.link.hint':
        'تُنزَّل روابط الملفات المباشرة بعدة اتصالات. صفحات YouTube وFacebook وInstagram وTikTok وX وما شابهها تفتح نافذة اختيار الجودة.',
      'add.saveTo': 'الحفظ في',
      'add.advanced': 'خيارات متقدمة',
      'add.saveAs': 'الحفظ باسم (اختياري)',
      'add.saveAs.placeholder': 'اسم الملف',
      'add.connections': 'الاتصالات',
      'add.referer': 'المرجع (اختياري)',
      'add.cookie': 'ترويسة الكوكيز (اختياري)',
      'add.cookie.placeholder': 'name=value; other=value',

      'media.title': 'تنزيل الوسائط',
      'media.loading.title': 'جارٍ جلب معلومات الوسائط…',
      'media.loading.sub': 'يُطلب من yt-dlp الجودات المتاحة. قد يستغرق ذلك بضع ثوانٍ.',
      'media.quality': 'الجودة',
      'media.note': 'يُدمج الفيديو والصوت تلقائيًا بواسطة FFmpeg عند توفره.',
      'media.note.ffmpeg':
        'لم يتم العثور على FFmpeg على هذا الكمبيوتر، لذا لا يمكن دمج الفيديو والصوت؛ ستستخدم التنزيلات صيغًا أحادية الملف. يمكنك تعيين مسار FFmpeg في الإعدادات.',
      'media.note.ready':
        'يُدمج الفيديو والصوت تلقائيًا في ملف MP4 بواسطة FFmpeg. الإيقاف المؤقت والاستئناف يعملان مع تنزيلات الوسائط أيضًا.',
      'media.playlist.note':
        'تُضاف كل الفيديوهات بالجودة التي تختارها وتُحفظ في مجلد «{title}» داخل «الحفظ في». كل فيديو تنزيل منفصل، لذا يمكنك إيقافه أو استئنافه أو إزالته بمفرده.',

      'confirm.removeTitle': 'إزالة التنزيل؟',

      'common.browse': 'استعراض…',
      'common.open': 'فتح',
      'common.close': 'إغلاق',
      'common.cancel': 'إلغاء',
      'common.download': 'تنزيل',
      'common.dismiss': 'إغلاق',
      'common.areYouSure': 'هل أنت متأكد؟',
      'common.analyzing': 'جارٍ التحليل…',
      'common.done': 'تم',
      'common.unknownSize': 'حجم غير معروف',

      'row.fetchingInfo': 'جارٍ جلب معلومات الوسائط…',
      'row.analyzingLink': 'جارٍ تحليل الرابط…',
      'row.connections': '{a}/{b} اتصالات',
      'row.singleStream': 'اتصال واحد',
      'row.queuePos': 'الانتظار #{n}',
      'row.resumable': 'قابل للاستئناف',
      'row.restartOnResume': 'سيبدأ من جديد عند الاستئناف',
      'row.doneSize': 'تم {size}',
      'row.downloading': 'جارٍ التنزيل',
      'row.fetchingInfoTitle': 'جارٍ جلب معلومات الوسائط…',
      'row.analyzingLinkTitle': 'جارٍ تحليل الرابط…',
      'row.queuedN': 'في الانتظار #{n}',
      'row.queued': 'في الانتظار',
      'row.paused': 'متوقف',
      'row.completed': 'مكتمل',
      'row.failed': 'فشل',
      'row.phase.starting': 'بدء التنزيل…',
      'row.phase.downloading': 'جارٍ التنزيل…',
      'row.phase.merging': 'دمج الفيديو والصوت…',
      'row.phase.converting': 'تحويل الصوت إلى MP3…',
      'row.phase.processing': 'جارٍ المعالجة…',

      'act.pause': 'إيقاف مؤقت',
      'act.remove': 'إزالة',
      'act.resume': 'استئناف',
      'act.retry': 'إعادة المحاولة',
      'act.open': 'فتح الملف',
      'act.folder': 'إظهار في المجلد',

      'toast.fileMissing': 'الملف أو المجلد لم يعد موجودًا.',
      'confirm.removeCompletedTitle': 'إزالة التنزيل المكتمل؟',
      'confirm.removeCompletedMessage':
        'تم حفظ «{name}» في:\n{path}\n\nيمكنك إزالته من القائمة فقط، أو حذف الملف من القرص أيضًا.',
      'confirm.removeItemTitle': 'إزالة التنزيل؟',
      'confirm.removeItemMessage': 'هل تريد إيقاف وإزالة «{name}»؟ سيتم حذف أي بيانات نُزِّلت جزئيًا.',
      'btn.removeFromList': 'إزالة من القائمة',
      'btn.deleteFile': 'حذف الملف',
      'btn.remove': 'إزالة',
      'toast.deleted': 'تم حذف «{name}»',
      'toast.downloadRemoved': 'تمت إزالة التنزيل',

      'add.err.empty': 'يرجى لصق رابط للتنزيل.',
      'add.err.invalid': 'لا يبدو هذا رابطًا صالحًا. يجب أن يبدأ بـ http:// أو https://',
      'add.err.protocol': 'الروابط المدعومة هي http:// وhttps:// فقط.',
      'toast.linkExists': 'هذا الرابط موجود بالفعل في قائمة التنزيلات.',
      'toast.linkAdded': 'تمت إضافة «{name}» إلى التنزيلات',
      'toast.couldNotAdd': 'تعذرت إضافة الرابط: {msg}',

      'media.untitled': 'وسائط بلا عنوان',
      'media.playlist': 'قائمة تشغيل',
      'media.videoCountOne': 'فيديو واحد',
      'media.videoCountMany': '{n} فيديو',
      'media.total': 'الإجمالي {n}',
      'media.totalDuration': 'الإجمالي {dur}',
      'media.live': 'مباشر',
      'media.videoN': 'فيديو {n}',
      'media.moreOne': '… وفيديو آخر',
      'media.moreMany': '… و{n} فيديو آخر',
      'media.downloadAll': 'تنزيل الكل ({n})',
      'media.playlistExists': 'قائمة التشغيل موجودة بالفعل في قائمة التنزيلات.',
      'media.playlistQueued': 'تمت إضافة {which} من «{title}» — {label}',
      'media.countVideos': '{n} فيديو',
      'media.countOfVideos': '{a} من {b} فيديو',
      'media.mediaExists': 'هذه الوسائط موجودة بالفعل في قائمة التنزيلات.',
      'media.downloadingToast': 'جارٍ تنزيل «{title}» — {label}',

      'api.running': 'الواجهة المحلية تعمل على http://127.0.0.1:{port}',
      'api.notRunning': 'الواجهة المحلية لا تعمل — التكامل مع المتصفح غير متاح.',
      'api.test.testing': 'جارٍ الاختبار…',
      'api.test.ok': '✓ متصل — استجابت واجهة MyIDM v{version} على المنفذ {port}',
      'api.test.unexpected': 'استجابة غير متوقعة من الواجهة',
      'api.test.fail': '✗ لا توجد استجابة. هل MyIDM يعمل؟ جرّب إعادة تشغيله.',

      'tool.bundled': 'مضمّن',
      'tool.system': 'النظام',
      'tool.ready': 'جاهز',
      'tool.ytdlpMissing': 'لم يتم العثور على yt-dlp',
      'tool.ffmpegFound': 'موجود • {path}',
      'tool.ffmpegMissing': 'غير موجود — الدمج وMP3 معطّلان',
      'tool.deno': 'Deno (مضمّن)',
      'tool.node': 'Node.js (النظام)',
      'tool.runtimeMissing': 'لا يوجد — قد تكون بعض صيغ YouTube محدودة',
      'tool.executable': 'ملف تنفيذي',

      'toast.settingsSaved': 'تم حفظ الإعدادات',
      'toast.settingFailed': 'تعذر حفظ الإعداد: {msg}',
      'toast.folderUpdated': 'تم تحديث مجلد التنزيل',
      'toast.ffmpegUpdated': 'تم تحديث مسار FFmpeg',
      'toast.extCopied': 'تم نسخ مسار مجلد الإضافة',

      'clear.none': 'لا توجد تنزيلات مكتملة لمسحها.',
      'clear.title': 'مسح التنزيلات المكتملة؟',
      'clear.messageOne':
        'إزالة تنزيل مكتمل واحد من القائمة؟\n\n«مسح القائمة» يُبقي الملفات المنزَّلة على الكمبيوتر. «مسح القائمة + حذف الملفات» يحذفها من القرص أيضًا.',
      'clear.messageMany':
        'إزالة {n} من التنزيلات المكتملة من القائمة؟\n\n«مسح القائمة» يُبقي الملفات المنزَّلة على الكمبيوتر. «مسح القائمة + حذف الملفات» يحذفها من القرص أيضًا.',
      'clear.list': 'مسح القائمة',
      'clear.listAndFiles': 'مسح القائمة + حذف الملفات',
      'clear.doneFiles': 'تم مسح التنزيلات المكتملة وحذف ملفاتها.',
      'clear.doneList': 'تم مسح التنزيلات المكتملة من القائمة.',

      'clipboard.copied': 'تم نسخ الرابط: {short}',

      'unit.perSecond': '/ث',
      'eta.seconds': '{n} ث',
      'eta.minutes': '{m} د {s} ث',
      'eta.hours': '{h} س {m} د',
    },
  };

  let current = 'en';

  function normalize(lang) {
    return String(lang || '').toLowerCase().startsWith('ar') ? 'ar' : 'en';
  }

  function t(key, vars) {
    const dict = DICTS[current] || DICTS.en;
    let text = dict[key];
    if (text === undefined) text = DICTS.en[key];
    if (text === undefined) return key;
    if (vars) {
      text = text.replace(/\{(\w+)\}/g, (match, name) =>
        vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match
      );
    }
    return text;
  }

  function setLang(lang) {
    current = normalize(lang);
    return current;
  }

  function getLang() {
    return current;
  }

  function applyStatic(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-html]').forEach((el) => {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
    });
    document.documentElement.lang = current;
    document.documentElement.dir = current === 'ar' ? 'rtl' : 'ltr';
  }

  window.MyIDMI18n = {
    t,
    setLang,
    getLang,
    applyStatic,
    normalize,
    languages: ['en', 'ar'],
  };
})();
