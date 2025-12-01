document.addEventListener("DOMContentLoaded", function () {
  // جلب manifest للإضافة
  const manifest = chrome.runtime.getManifest();

  // عرض رقم الإصدار داخل الديف
  document.getElementById("version-div").textContent =
    "" + manifest.version;
});