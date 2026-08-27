/*
 * Every user-visible string in the app. Keys are grouped by where they appear.
 * Values may contain {placeholders}, filled by t(key, vars) in useI18n.
 */

export const LANGUAGES = {
  en: { label: "English", native: "English", dir: "ltr" },
  ar: { label: "Arabic", native: "العربية", dir: "rtl" },
};

export const DEFAULT_LANGUAGE = "en";

export const translations = {
  en: {
    "app.name": "Chat Bot Assistant",

    "sidebar.newChat": "New chat",
    "sidebar.documents": "Documents",
    "sidebar.indexed": "Added",
    "sidebar.empty": "No documents yet.",
    "sidebar.includeDoc": "Search in {name}",
    "sidebar.scopeAll": "Asking across all documents",
    "sidebar.scopeSome": "Asking {count} of {total} documents",
    "sidebar.clearAll": "Clear All",
    "sidebar.expand": "Expand sidebar",
    "sidebar.collapse": "Collapse sidebar",
    "sidebar.clearAllTitle": "Remove all documents",
    "sidebar.uploadTitle": "Add a document",

    "dropzone.idle": "Drop a file or click to browse",
    "dropzone.busy": "Adding your document…",
    "dropzone.aria": "Drag and drop a document, or click to browse",
    "dropzone.reset": "Replace existing documents",

    "status.ready": "Ready",
    "status.none": "No documents",
    "status.offline": "Disconnected",
    "status.readyTitle": "Ready to answer from your documents",
    "status.noneTitle": "No documents added yet",
    "status.offlineTitle": "Can't reach the server",
    "status.probing": "Connecting…",

    "theme.toLight": "Light mode",
    "theme.toDark": "Dark mode",
    "theme.switch": "Switch to {mode} mode",

    "menu.open": "Settings",
    "menu.language": "Language",

    "chat.emptyTitle": "Upload a document and ask anything",
    "chat.placeholder": "Ask anything about your documents…",
    "chat.placeholderNoDocs": "Upload a document to get started…",
    "chat.placeholderOffline": "Reconnecting…",
    "chat.hint": "Enter to send · Shift + Enter for a new line",
    "chat.uploadFirst": "Upload a document first",
    "chat.interrupted": "[Response interrupted]",
    "chat.inputAria": "Message the assistant",

    "composer.attach": "Attach a document",
    "composer.send": "Send message",
    "composer.stop": "Stop generating",
    "composer.drop": "Drop to attach",
    "composer.remove": "Remove {name}",
    "composer.copyCode": "Copy code",

    "toast.ready": "{name} is ready",
    "toast.dismiss": "Dismiss",
    "toast.region": "Notifications",

    "error.generic": "Something went wrong. Please try again.",
    "error.addFile": "Couldn't add that file.",
    "error.removeDocs": "Couldn't remove the documents.",
    "error.unsupported": "That file type isn't supported.",
    "error.unreachable": "Can't reach the server right now.",
    "error.needDocument": "Add a document first.",
    "error.noAnswer": "No answer came back. Try asking again.",
    "error.answerFailed": "The assistant couldn't answer that.",
    "error.rateLimit": "The AI provider is rate-limited right now. Wait a moment and try again.",
    "error.tooLarge": "{name} is larger than {size} MB",
    "error.banner": "Can't reach the server — reconnecting…",
  },

  ar: {
    "app.name": "المساعد الذكي",

    "sidebar.newChat": "محادثة جديدة",
    "sidebar.documents": "المستندات",
    "sidebar.indexed": "المضاف",
    "sidebar.empty": "لا توجد مستندات بعد.",
    "sidebar.includeDoc": "البحث في {name}",
    "sidebar.scopeAll": "السؤال من كل المستندات",
    "sidebar.scopeSome": "السؤال من {count} من {total} مستندات",
    "sidebar.clearAll": "حذف الكل",
    "sidebar.expand": "توسيع الشريط الجانبي",
    "sidebar.collapse": "طي الشريط الجانبي",
    "sidebar.clearAllTitle": "حذف كل المستندات",
    "sidebar.uploadTitle": "إضافة مستند",

    "dropzone.idle": "أفلت ملفاً أو اضغط للاختيار",
    "dropzone.busy": "جارٍ إضافة مستندك…",
    "dropzone.aria": "اسحب وأفلت مستنداً، أو اضغط للاختيار",
    "dropzone.reset": "استبدال المستندات الحالية",

    "status.ready": "جاهز",
    "status.none": "لا توجد مستندات",
    "status.offline": "غير متصل",
    "status.readyTitle": "جاهز للإجابة من مستنداتك",
    "status.noneTitle": "لم تُضف أي مستندات بعد",
    "status.offlineTitle": "تعذّر الوصول إلى الخادم",
    "status.probing": "جارٍ الاتصال…",

    "theme.toLight": "الوضع الفاتح",
    "theme.toDark": "الوضع الداكن",
    "theme.switch": "التبديل إلى {mode}",

    "menu.open": "الإعدادات",
    "menu.language": "اللغة",

    "chat.emptyTitle": "ارفع مستنداً واسأل عن أي شيء",
    "chat.placeholder": "اسأل عن أي شيء في مستنداتك…",
    "chat.placeholderNoDocs": "ارفع مستنداً للبدء…",
    "chat.placeholderOffline": "جارٍ إعادة الاتصال…",
    "chat.hint": "Enter للإرسال · Shift + Enter لسطر جديد",
    "chat.uploadFirst": "ارفع مستنداً أولاً",
    "chat.interrupted": "[توقفت الإجابة]",
    "chat.inputAria": "راسل المساعد",

    "composer.attach": "إرفاق مستند",
    "composer.send": "إرسال",
    "composer.stop": "إيقاف التوليد",
    "composer.drop": "أفلت للإرفاق",
    "composer.remove": "إزالة {name}",
    "composer.copyCode": "نسخ الكود",

    "toast.ready": "{name} جاهز",
    "toast.dismiss": "إغلاق",
    "toast.region": "الإشعارات",

    "error.generic": "حدث خطأ ما. حاول مرة أخرى.",
    "error.addFile": "تعذّرت إضافة هذا الملف.",
    "error.removeDocs": "تعذّر حذف المستندات.",
    "error.unsupported": "نوع الملف غير مدعوم.",
    "error.unreachable": "تعذّر الوصول إلى الخادم حالياً.",
    "error.needDocument": "أضف مستنداً أولاً.",
    "error.noAnswer": "لم تصل أي إجابة. حاول السؤال مرة أخرى.",
    "error.answerFailed": "تعذّر على المساعد الإجابة على ذلك.",
    "error.rateLimit": "مزوّد الذكاء الاصطناعي تجاوز حدّ الاستهلاك حالياً. انتظر قليلاً وحاول مجدداً.",
    "error.tooLarge": "حجم {name} أكبر من {size} ميغابايت",
    "error.banner": "تعذّر الوصول إلى الخادم — جارٍ إعادة الاتصال…",
  },
};
