document.addEventListener("DOMContentLoaded", async () => {
  // التحقق مما إذا كانت الصفحة الحالية هي صفحة chrome://
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (tab.url && tab.url.startsWith('chrome://')) {
    // عرض رسالة تأكيد للمستخدم
    const confirmed = await customConfirm(
      "لا يمكن الوصول إلى الصور في صفحات chrome://. هذه الصفحات لها قيود أمنية في متصفح Chrome.<br><br>هل تريد الانتقال إلى صفحة أخرى؟",
      true
    );
    
    if (confirmed) {
      // فتح صفحة جديدة للمستخدم
      chrome.tabs.create({ url: 'https://www.google.com' });
    }
    
    // إظهار رسالة عدم القدرة على الوصول
    container.innerHTML = `
      <div class="error-message" style="
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 20px;
        text-align: center;
        color: #e74c3c;
        background-color: #f8f9fa;
        border-radius: 8px;
        margin: 20px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      ">
        <svg width="64" height="64" viewBox="0 0 24 24" style="margin-bottom: 15px;">
          <path fill="#e74c3c" d="M12,2C17.53,2 22,6.47 22,12C22,17.53 17.53,22 12,22C6.47,22 2,17.53 2,12C2,6.47 6.47,2 12,2M15.59,7L12,10.59L8.41,7L7,8.41L10.59,12L7,15.59L8.41,17L12,13.41L15.59,17L17,15.59L13.41,12L17,8.41L15.59,7Z" />
        </svg>
        <h3 style="margin-bottom: 10px;">لا يمكن الوصول إلى هذه الصفحة</h3>
        <p>صفحات chrome:// لها قيود أمنية تمنع الإضافات من الوصول إلى محتواها.</p>
        <p style="margin-top: 10px;">يرجى الانتقال إلى صفحة ويب عادية لاستخدام هذه الإضافة.</p>
        <button id="go-to-web" class="Wave-cloud" style="margin-top: 15px;">الانتقال إلى صفحة ويب</button>
      </div>
    `;
    
    // إضافة مستمع حدث للزر
    document.getElementById('go-to-web').addEventListener('click', () => {
      chrome.tabs.create({ url: 'https://www.google.com' });
    });
    
    // تعطيل جميع الأزرار والوظائف الأخرى
    document.getElementById('download-btn').disabled = true;
    document.getElementById('download-pdf-btn').disabled = true;
    document.getElementById('select-all').disabled = true;
    document.getElementById('deselect-all').disabled = true;
    document.getElementById('clear-cache-btn').disabled = true;
    
    // إيقاف الملاحظة
    return;
  }
  
  // الحصول على عناصر التحكم في الميزات الجديدة
  const compressImagesCheckbox = document.getElementById("compress-images");
  const organizeFoldersCheckbox = document.getElementById("organize-folders");
  const renameImagesCheckbox = document.getElementById("rename-images");
  const convertToPngCheckbox = document.getElementById("convert-to-png");
  const showBadgesCheckbox = document.getElementById("show-badges");

  // بقية المتغيرات الموجودة مسبقًا
  const container = document.getElementById("images-container");
  const downloadBtn = document.getElementById("download-btn");
  const searchInput = document.getElementById("searchInput");
  const selectAllBtn = document.getElementById("select-all");
  const deselectAllBtn = document.getElementById("deselect-all");
  const includeTxtCheckbox = document.getElementById("include-links-txt");
  const filterDuplicatesCheckbox = document.getElementById("filter-duplicates");
  const clearCacheBtn = document.getElementById("clear-cache-btn");
  const saveOnReloadCheckbox = document.getElementById("save-on-reload");

  let imageLoadPromises = []; // لتتبع اكتمال تحميل الصور
  let allImages = [];
  let pendingImages = [];
  const imageHashes = new Map();
  const processedImageSrcs = new Set(); // لتتبع مصادر الصور التي تمت معالجتها
  
  // متغيرات جديدة للتحكم في الإيقاف/الاستئناف
  let isDownloadPaused = false;
  let downloadPausedIndex = 0;
  let downloadProcessType = null; // 'zip' أو 'pdf'
  
  // متغيرات جديدة للتحكم في عرض الصور
  let isLoadingImages = false;
  let loadedImagesCount = 0;
  let totalImagesCount = 0;
  let loadingMessage = null;
  let firstImageDragged = false;

  // تحميل الإعدادات المحفوظة لخيارات التحكم
  compressImagesCheckbox.checked = localStorage.getItem("compressImagesEnabled") === "true";
  organizeFoldersCheckbox.checked = localStorage.getItem("organizeFoldersEnabled") !== "false"; // محدد افتراضيًا
  renameImagesCheckbox.checked = localStorage.getItem("renameImagesEnabled") === "true";
  convertToPngCheckbox.checked = localStorage.getItem("convertToPngEnabled") !== "false"; // محدد افتراضيًا
  filterDuplicatesCheckbox.checked = false;
  saveOnReloadCheckbox.checked = false; // تعديل: جعل الخيار غير مفعل في البداية
  showBadgesCheckbox.checked = localStorage.getItem("showBadgesEnabled") === "true"; // غير محدد افتراضيًا

  // حفظ حالة الخيارات عند التغيير
  compressImagesCheckbox.addEventListener("change", () => {
    localStorage.setItem("compressImagesEnabled", compressImagesCheckbox.checked);
  });

  organizeFoldersCheckbox.addEventListener("change", () => {
    localStorage.setItem("organizeFoldersEnabled", organizeFoldersCheckbox.checked);
  });

  renameImagesCheckbox.addEventListener("change", () => {
    localStorage.setItem("renameImagesEnabled", renameImagesCheckbox.checked);
  });

  convertToPngCheckbox.addEventListener("change", () => {
    localStorage.setItem("convertToPngEnabled", convertToPngCheckbox.checked);
  });

  showBadgesCheckbox.addEventListener("change", async () => {
    localStorage.setItem("showBadgesEnabled", showBadgesCheckbox.checked);
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (showBadges) => {
        if (showBadges && window.addNetNetBadgeToImages) {
          window.addNetNetBadgeToImages();
        } else if (!showBadges && window.removeNetNetBadges) {
          window.removeNetNetBadges();
        }
      },
      args: [showBadgesCheckbox.checked],
    });
  });

  // تحميل مكتبة jsPDF بشكل غير متزامن عند الحاجة فقط
  const loadJSPDF = async () => {
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = chrome.runtime.getURL("jspdf.umd.min.js");
      script.onload = () => resolve(window.jspdf);
      document.head.appendChild(script);
    });
  };

  // تحميل مكتبة JSZip بشكل غير متزامن عند الحاجة فقط
  const loadJSZip = async () => {
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = chrome.runtime.getURL("jszip.min.js");
      script.onload = () => resolve(window.JSZip);
      document.head.appendChild(script);
    });
  };

  // Custom Confirm Dialog Function
  async function customConfirm(message, showCancel = true) {
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.className = "confirm-overlay";

      const dialog = document.createElement("div");
      dialog.className = "confirm-dialog";

      dialog.innerHTML = `
        <div class="dder3">
          <div class="x"><a>SnapScraper</a><icon>refresh2</icon></div>
          <vo>Esc</vo>
        </div>
        <div class="confirm-message">${message}</div>
        <div class="confirm-buttons">
          <button id="confirmOk" class="Wave-cloud">موافق</button>
          ${showCancel ? '<button id="confirmCancel" class="Wave-cloud">إلغاء</button>' : ''}
        </div>
      `;

      overlay.appendChild(dialog);
      document.body.appendChild(overlay);

      setTimeout(() => {
        overlay.style.opacity = "1";
        dialog.style.transform = "translateY(0)";
      }, 10);

      let isDialogOpen = true;

      const closeDialog = (result) => {
        if (!isDialogOpen) return;
        isDialogOpen = false;

        overlay.style.opacity = "0";
        dialog.style.transform = "translateY(-20px)";

        setTimeout(() => {
          overlay.remove();
          resolve(result);
        }, 300);
      };

      document.getElementById("confirmOk").addEventListener("click", () => {
        closeDialog(true);
      });

      if (showCancel) {
        document.getElementById("confirmCancel").addEventListener("click", () => {
          closeDialog(false);
        });
      }

      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) {
          closeDialog(false);
        }
      });

      const handleKeyDown = (e) => {
        if (e.key === "Escape") {
          closeDialog(false);
        }
      };

      document.addEventListener("keydown", handleKeyDown);

      const cleanup = () => {
        document.removeEventListener("keydown", handleKeyDown);
      };

      overlay.addEventListener(
        "transitionend",
        () => {
          if (!isDialogOpen) {
            cleanup();
          }
        },
        { once: true }
      );
    });
  }

  // Progress Bar Functions
  function createProgressBar() {
    const progressBar = document.createElement("div");
    progressBar.id = "netnet-progress-bar";
    progressBar.style = ``;

    progressBar.innerHTML = `
      <div class="netent-nm" style="display: flex; justify-content: space-between; margin-bottom: 10px;">
        <span id="netnet-progress-status">جاري التحضير...</span>
        <span id="netnet-progress-percent">0%</span>
      </div>
      <div style="height: 6px; background: #e0e0e09c; border-radius: 5px; overflow: hidden;">
        <div id="netnet-progress-bar-inner" class="ss" style="height: 100%; width: 0%; background: #338cffff; transition: width 0.3s;"></div>
      </div>
      <div class="flex xoooe">
        <button id="netnet-cancel-download" class="Wave-cloud" style="margin-top: 10px;">Cancel</button>
        <button id="netnet-pause-resume-download" class="Wave-center kko stopV stop" style="margin-top: 10px;"><icon>stop</icon></button>
      </div>
    `;

    document.body.appendChild(progressBar);
    
    // إضافة مستمع الحدث لزر الإيقاف/الاستئناف
    const pauseResumeBtn = document.getElementById("netnet-pause-resume-download");
    pauseResumeBtn.addEventListener("click", togglePauseResumeDownload);
    
    return progressBar;
  }

  // دالة لتبديل حالة الإيقاف/الاستئناف
  function togglePauseResumeDownload() {
    const pauseResumeBtn = document.getElementById("netnet-pause-resume-download");
    isDownloadPaused = !isDownloadPaused;
    
    if (isDownloadPaused) {
      pauseResumeBtn.innerHTML = "<icon>open</icon>";
      pauseResumeBtn.classList.remove("stop");
      pauseResumeBtn.classList.add("resume");
    } else {
      pauseResumeBtn.innerHTML = "<icon>stop</icon>";
      pauseResumeBtn.classList.remove("resume");
      pauseResumeBtn.classList.add("stop");
    }
  }

  function updateProgressBar(progress, current, total, message = "") {
    const progressBar = document.getElementById("netnet-progress-bar");
    const innerBar = document.getElementById("netnet-progress-bar-inner");
    const status = document.getElementById("netnet-progress-status");
    const percent = document.getElementById("netnet-progress-percent");

    if (progressBar && innerBar && status && percent) {
      const percentage = Math.round(progress * 100);
      innerBar.style.width = `${percentage}%`;
      percent.textContent = `${percentage}%`;
      status.textContent = message || `جاري تنزيل ${current} من ${total}`;
    }
  }

  function showProgressBar() {
    const progressBar =
      document.getElementById("netnet-progress-bar") || createProgressBar();
    progressBar.style.display = "block";
    
    // إعادة تعيين حالة زر الإيقاف/الاستئناف عند ظهور شريط التقدم
    const pauseResumeBtn = document.getElementById("netnet-pause-resume-download");
    pauseResumeBtn.innerHTML = "<icon>stop</icon>";
    pauseResumeBtn.classList.remove("resume");
    pauseResumeBtn.classList.add("stop");
    isDownloadPaused = false;
    downloadPausedIndex = 0;
    
    return progressBar;
  }

  function hideProgressBar() {
    const progressBar = document.getElementById("netnet-progress-bar");
    if (progressBar) {
      progressBar.style.display = "none";
    }
  }

  // Image Processing Functions
  function toGrayscale(pixels) {
    const grayscale = new Uint8Array(pixels.length / 4);
    for (let i = 0; i < pixels.length; i += 4) {
      grayscale[i / 4] =
        0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    }
    return grayscale;
  }

  function applyDCT(data, width, height) {
    const result = new Float64Array(width * height);
    const cosTable = new Float64Array(width * height);
    for (let u = 0; u < width; u++) {
      for (let v = 0; v < height; v++) {
        cosTable[u * height + v] = Math.cos(
          ((2 * u + 1) * v * Math.PI) / (2 * height)
        );
      }
    }

    for (let u = 0; u < width; u++) {
      for (let v = 0; v < height; v++) {
        let sum = 0;
        for (let x = 0; x < width; x++) {
          for (let y = 0; y < height; y++) {
            sum +=
              data[x * height + y] *
              cosTable[x * height + v] *
              cosTable[y * width + u];
          }
        }
        const cu = u === 0 ? 1 / Math.sqrt(2) : 1;
        const cv = v === 0 ? 1 / Math.sqrt(2) : 1;
        result[u * height + v] = (sum * cu * cv) / 4;
      }
    }
    return result;
  }

  function hammingDistance(hash1, hash2) {
    if (hash1.length !== hash2.length) return Infinity;
    let distance = 0;
    for (let i = 0; i < hash1.length; i++) {
      if (hash1[i] !== hash2[i]) distance++;
    }
    return distance;
  }

  function isSimilarImage(hash1, hash2, threshold = 5) {
    return hammingDistance(hash1, hash2) <= threshold;
  }

  function getPerceptualHash(imgElement) {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(imgElement, 0, 0, 32, 32);

    const imageData = ctx.getImageData(0, 0, 32, 32).data;
    const grayscale = toGrayscale(imageData);

    const dct = applyDCT(grayscale, 32, 32);

    const dctSize = 8;
    let sum = 0;
    const dctBlock = new Float64Array(dctSize * dctSize);
    for (let u = 0; u < dctSize; u++) {
      for (let v = 0; v < dctSize; v++) {
        dctBlock[u * dctSize + v] = dct[u * 32 + v];
        sum += dctBlock[u * dctSize + v];
      }
    }

    const mean = sum / (dctSize * dctSize);

    let hash = "";
    for (let i = 0; i < dctBlock.length; i++) {
      hash += dctBlock[i] > mean ? "1" : "0";
    }

    return hash;
  }

  async function getActualImageType(blob) {
    try {
      const buffer = await blob.slice(0, 8).arrayBuffer();
      const view = new DataView(buffer);

      if (view.getUint32(0) === 0x89504e47) return "png";
      if (view.getUint16(0) === 0xffd8) return "jpg";
      if (view.getUint32(0) === 0x47494638) return "gif";
      if (view.getUint32(0) === 0x52494646 && view.getUint32(4) === 0x57454250)
        return "webp";
      if (view.getUint16(0) === 0x424d) return "bmp";
      if (view.getUint32(0) === 0x49492a00) return "tiff";
      if (view.getUint32(0) === 0x4d4d002a) return "tiff";

      const text = await blob.slice(0, 100).text();
      if (text.trim().startsWith("<svg") || text.includes("<svg")) return "svg";
      if (view.getUint16(0) === 0x0000 && view.getUint16(2) === 0x0001)
        return "ico";
    } catch (error) {
      console.error("Error detecting image type:", error);
    }
    return null;
  }

  function getOriginalExtension(url) {
    const validExts = [
      "jpg",
      "jpeg",
      "png",
      "gif",
      "webp",
      "bmp",
      "svg",
      "ico",
      "tiff",
    ];
    const urlWithoutParams = url.split("?")[0].split("#")[0];
    const matches = urlWithoutParams.match(/\.([a-z0-9]+)$/i);

    if (matches && matches[1]) {
      const ext = matches[1].toLowerCase();
      if (validExts.includes(ext)) return ext;
      return ext;
    }
    return null;
  }

  // تعديل دالة downloadImage لدعم الميزات الجديدة (معدلة)
  async function downloadImage(imgElement, retryCount = 0) {
    const maxRetries = 2;
    const src = imgElement.src;

    // إذا كانت الصورة SVG وكانت ميزة التحويل إلى PNG غير مفعلة
    if ((src.toLowerCase().endsWith('.svg') || src.includes('data:image/svg+xml')) && !convertToPngCheckbox.checked) {
      try {
        const response = await fetch(src);
        const svgText = await response.text();
        return {
          blob: new Blob([svgText], { type: 'image/svg+xml' }),
          type: 'fetch',
          src,
        };
      } catch (error) {
        console.error('SVG download error:', error);
        if (retryCount < maxRetries) {
          console.log(`Retrying SVG download (${retryCount + 1}/${maxRetries})...`);
          return downloadImage(imgElement, retryCount + 1);
        }
        throw error;
      }
    }

    try {
      if (imgElement.complete && imgElement.naturalWidth > 0) {
        const canvas = document.createElement('canvas');
        canvas.width = imgElement.naturalWidth;
        canvas.height = imgElement.naturalHeight;
        const ctx = canvas.getContext('2d');

        try {
          // إذا كانت ميزة التحويل إلى PNG مفعلة
          if (convertToPngCheckbox.checked) {
            ctx.drawImage(imgElement, 0, 0);
            return await new Promise((resolve) => {
              canvas.toBlob((blob) => {
                if (blob && blob.size > 0) {
                  resolve({ blob, type: 'canvas', src });
                } else {
                  throw new Error('Failed to convert image to PNG blob');
                }
              }, 'image/png');
            });
          } else {
            // إذا كانت ميزة الضغط مفعلة
            if (compressImagesCheckbox.checked) {
              ctx.drawImage(imgElement, 0, 0);
              return await new Promise((resolve) => {
                canvas.toBlob((blob) => {
                  if (blob && blob.size > 0) {
                    resolve({ blob, type: 'canvas', src });
                  } else {
                    throw new Error('Failed to convert image to compressed blob');
                  }
                }, 'image/jpeg', 0.8); // جودة 80% للضغط
              });
            } else {
              // بدون ضغط
              ctx.drawImage(imgElement, 0, 0);
              return await new Promise((resolve) => {
                canvas.toBlob((blob) => {
                  if (blob && blob.size > 0) {
                    resolve({ blob, type: 'canvas', src });
                  } else {
                    throw new Error('Failed to convert image to blob');
                  }
                });
              });
            }
          }
        } catch (canvasError) {
          console.log('Canvas method failed, trying FETCH:', canvasError);
        }
      }

      try {
        const response = await fetch(src, {
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        });

        if (!response.ok)
          throw new Error(`HTTP error! status: ${response.status}`);

        let blob = await response.blob();
        
        // التحقق من حجم البلوب
        if (!blob || blob.size === 0) {
          throw new Error('Received empty blob');
        }
        
        // إذا كانت ميزة التحويل إلى PNG مفعلة
        if (convertToPngCheckbox.checked) {
          try {
            return await convertBlobToPng(blob, src);
          } catch (conversionError) {
            console.error('PNG conversion failed:', conversionError);
            // في حالة فشل التحويل، نرجع البلوب الأصلي
            return { blob, type: 'fetch', src };
          }
        }
        
        return { blob, type: 'fetch', src };
      } catch (fetchError) {
        console.log('FETCH with CORS failed:', fetchError);

        if (retryCount < maxRetries) {
          console.log(`Retrying (${retryCount + 1}/${maxRetries})...`);
          return downloadImage(imgElement, retryCount + 1);
        } else {
          throw new Error('Failed to download image after multiple attempts');
        }
      }
    } catch (error) {
      console.error('Image download error:', error);
      throw error;
    }
  }

  // دالة مساعدة لتحويل Blob إلى PNG (معدلة)
  async function convertBlobToPng(blob, src) {
    return new Promise((resolve, reject) => {
      // التحقق مما إذا كانت الصورة PNG بالفعل
      if (blob.type.includes('png')) {
        resolve({ blob, type: 'fetch', src });
        return;
      }
      
      const img = new Image();
      img.crossOrigin = "anonymous"; // إضافة هذا السطر للتعامل مع مشاكل CORS
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          
          // التأكد من أن الصورة يتم رسمها بشكل صحيح
          ctx.drawImage(img, 0, 0);
          
          canvas.toBlob((pngBlob) => {
            if (pngBlob && pngBlob.size > 0) {
              resolve({ blob: pngBlob, type: 'canvas', src });
            } else {
              reject(new Error('Failed to convert image to PNG: Empty blob'));
            }
          }, 'image/png');
        } catch (error) {
          reject(new Error(`Canvas error during PNG conversion: ${error.message}`));
        }
      };
      
      img.onerror = () => {
        reject(new Error('Failed to load image for PNG conversion'));
      };
      
      // استخدام URL.createObjectURL لضمان تحميل الصورة بشكل صحيح
      img.src = URL.createObjectURL(blob);
    });
  }

  // تعديل دالة getSafeFileName لدعم الميزات الجديدة
  function getSafeFileName(src, blobType, title = "") {
    try {
      const urlObj = new URL(src);
      const pathParts = urlObj.pathname.split("/");
      let fileName = pathParts.pop() || "image";

      // إذا كانت ميزة إعادة التسمية مفعلة وكان هناك عنوان
      if (renameImagesCheckbox.checked && title) {
        const cleanTitle = title.replace(/[^a-z0-9\-_]/gi, "_").toLowerCase();
        if (cleanTitle.length > 0) {
          fileName = cleanTitle;
        }
      }

      if (src.toLowerCase().endsWith(".svg") && !convertToPngCheckbox.checked) {
        if (!fileName.toLowerCase().endsWith(".svg")) {
          fileName = fileName.split(".")[0] + ".svg";
        }
        return fileName.replace(/[^a-z0-9\-_.]/gi, "_").toLowerCase();
      }

      // إذا كانت ميزة التحويل إلى PNG مفعلة
      if (convertToPngCheckbox.checked) {
        const baseName = fileName.split(".")[0];
        return `${baseName}.png`;
      }

      const originalExt = src.split(".").pop().toLowerCase().split(/[?#]/)[0];
      const validExts = ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg"];

      if (validExts.includes(originalExt)) {
        if (!fileName.includes(".")) {
          fileName += `.${originalExt}`;
        } else {
          const parts = fileName.split(".");
          const ext = parts.pop();
          fileName = parts.join(".").replace(/[^a-z0-9\-_]/gi, "_") + "." + ext;
        }
      } else {
        const blobExt = blobType.split("/")[1] || "png";
        fileName = fileName.replace(/[^a-z0-9\-_]/gi, "_") + "." + blobExt;
      }

      return fileName.toLowerCase();
    } catch (e) {
      return `image_${Date.now()}.png`;
    }
  }

  function showNotification(type, title, message, details) {
    const notification = document.createElement("div");
    notification.className = `custom-notification ${type}`;
    notification.style = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      border-left: 4px solid ${type === "success" ? "#2ecc71" : "#e74c3c"};
      box-shadow: 0 3px 10px rgba(0,0,0,0.1);
      border-radius: 4px;
      padding: 15px;
      max-width: 300px;
      z-index: 10000;
      transform: translateX(100%);
      transition: transform 0.3s ease;
    `;

    notification.innerHTML = `
      <div style="display: flex; align-items: flex-start; gap: 10px;">
        <svg width="24" height="24" viewBox="0 0 24 24" style="flex-shrink: 0;">
          <path fill="${type === "success" ? "#2ecc71" : "#e74c3c"}" 
                d="${
                  type === "success"
                    ? "M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z"
                    : "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"
                }"/>
        </svg>
        <div>
          <div style="font-weight: bold; margin-bottom: 5px; color: ${
            type === "success" ? "#2ecc71" : "#e74c3c"
          }">
            ${title}
          </div>
          <div style="margin-bottom: 3px; font-size: 14px;">${message}</div>
          <div style="font-size: 12px; color: #7f8c8d;">${details}</div>
        </div>
      </div>
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.transform = "translateX(0)";
    }, 10);

    setTimeout(() => {
      notification.style.transform = "translateX(100%)";
      setTimeout(() => {
        notification.remove();
      }, 300);
    }, 4000);
  }

  function openImagePreview(imageUrl) {
    const overlay = document.createElement("div");
    overlay.style = `
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0, 0, 0, 0);
      display: flex;
      justify-content: center;
      align-items: center;
      z-index: 9999;
      opacity: 0;
      transition: background 0.3s ease, opacity 0.3s ease;
      overflow: auto;
    `;

    const innerDiv = document.createElement("div");
    innerDiv.style = `
      background: transparent;
      padding: 10px;
      border-radius: 8px;
      max-width: 90%;
      max-height: 90%;
      display: flex;
      flex-direction: column;
      align-items: center;
      opacity: 0;
      transition: opacity 0.3s ease;
    `;

    const img = document.createElement("img");
    img.className = 'color-image';
    img.src = imageUrl;
    img.style = `
      filter: drop-shadow(#00000052 0px 5px 10px);
      max-width: 100%;
      max-height: 80vh;
      transition: transform 0.2s ease;
      user-select: none;
      cursor: grab;
      transform: scale(1);
      min-height: 50px;
    `;

    let scale = 1;
    img.addEventListener("wheel", (e) => {
      e.preventDefault();
      const delta = e.deltaY || e.wheelDelta;
      scale += delta > 0 ? -0.2 : 0.2;
      scale = Math.min(Math.max(scale, 0.2), 2.5);
      img.style.transform = `scale(${scale})`;
    });

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) {
        overlay.style.opacity = "0";
        overlay.style.background = "rgba(0,0,0,0)";
        innerDiv.style.opacity = "0";
        setTimeout(() => {
          if (overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
          }
        }, 300);
      }
    });

    innerDiv.appendChild(img);
    overlay.appendChild(innerDiv);
    document.body.appendChild(overlay);

    requestAnimationFrame(() => {
      overlay.style.background = "rgba(0, 0, 0, 0.58)";
      overlay.style.opacity = "1";
      innerDiv.style.opacity = "1";
    });
  }

  function updateImageCount() {
    const allCheckboxes = document.querySelectorAll(
      ".image-item input[type=checkbox]"
    );
    let totalImages = 0;
    let selectedImages = 0;

    const uniqueHashes = new Set();

    allCheckboxes.forEach((checkbox) => {
      const imageItem = checkbox.closest(".image-item");
      const hash = checkbox.dataset.hash;
      const isVisible = imageItem.style.display !== "none";

      // احتساب الصورة كجزء من الإجمالي فقط إذا كانت ظاهرة ولها هاش صالح
      if (isVisible && hash) {
        totalImages++;
        if (checkbox.checked) {
          if (filterDuplicatesCheckbox.checked) {
            let isUnique = true;
            for (let existingHash of uniqueHashes) {
              if (isSimilarImage(hash, existingHash)) {
                isUnique = false;
                break;
              }
            }
            if (isUnique) {
              uniqueHashes.add(hash);
              selectedImages++;
            }
          } else {
            selectedImages++;
          }
        }
      }
    });

    document.getElementById(
      "image-count"
    ).textContent = `${selectedImages} صورة محددة من ${totalImages} صورة`;
  }

  async function fetchImagesFromPage() {
    if (!saveOnReloadCheckbox.checked) {
      localStorage.removeItem("downloadedImages");
    }

    return chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (showBadges) => {
        // Define addNetNetBadgeToImages in the global scope
        window.addNetNetBadgeToImages = function () {
          window.removeNetNetBadges && window.removeNetNetBadges();

          const styleId = "netnet-badge-style";
          if (!document.getElementById(styleId)) {
            const style = document.createElement("style");
            style.id = styleId;
            style.textContent = `
              .netnet-badge {
                position: absolute;
                top: 4px;
                right: 4px;
                height: 24px;
                width: 24px;
                font-size: 24px;
                background: #ffffffff;
                fill: #3895ffff;
                color: #3895ffff;
                box-shadow: 0 0 0 3px #0000 inset;
                border-radius: 30px;
                user-select: none;
                z-index: 2147483647;
                filter: drop-shadow(rgba(0, 0, 0, 0.3) 0px 1px 3px);
                pointer-events: none;
              }
              .netnet-image-wrapper {
                position: relative;
                display: inline-block;
                line-height: 0;
                vertical-align: middle;
              }
              .netnet-image-wrapper img {
                display: block;
                max-width: 100%;
                height: auto;
              }
              [data-netnet-wrapper="true"] {
                contain: layout;
              }
            `;
            document.head.appendChild(style);
          }

          const processedImages = new Set();
          document
            .querySelectorAll("img:not([data-ignore-netnet])")
            .forEach((img) => {
              const src = img.currentSrc || img.src || "";
              if (processedImages.has(src)) return;

              const isFavicon =
                (img.width <= 16 && img.height <= 16) ||
                src.includes("favicon.ico") ||
                src.toLowerCase().includes("favicon") ||
                (img.parentNode &&
                  img.parentNode.tagName === "LINK" &&
                  img.parentNode.getAttribute("rel") &&
                  img.parentNode.getAttribute("rel").includes("icon"));

              if (
                !isFavicon &&
                !img.closest(".netnet-image-wrapper") &&
                img.offsetWidth > 0 &&
                img.offsetHeight > 0 // لا يتم استبعاد الصور بناءً على display: none
              ) {
                try {
                  const wrapper = document.createElement("div");
                  wrapper.className = "netnet-image-wrapper";
                  wrapper.dataset.netnetWrapper = "true";
                  wrapper.style.display = "inline-block";

                  const imgStyles = window.getComputedStyle(img);
                  ["margin", "padding", "border", "float"].forEach((prop) => {
                    wrapper.style[prop] = imgStyles[prop];
                  });

                  const badge = document.createElement("div");
                  badge.className = "netnet-badge";
                  badge.innerHTML =
                    '<svg xmlns="http://www.w3.org/2000/svg" class="ionicon" viewBox="0 0 512 512"><path d="M256 48C141.31 48 48 141.31 48 256s93.31 208 208 208 208-93.31 208-208S370.69 48 256 48zm108.25 138.29l-134.4 160a16 16 0 01-12 5.71h-.27a16 16 0 01-11.89-5.3l-57.6-64a16 16 0 1123.78-21.4l45.29 50.32 122.59-145.91a16 16 0 0124.5 20.58z"/></svg>';

                  img.style.margin = "0";
                  img.style.padding = "0";
                  img.style.border = "none";
                  img.style.float = "none";

                  const parent = img.parentNode;
                  if (parent) {
                    parent.insertBefore(wrapper, img);
                    wrapper.appendChild(img);
                    wrapper.appendChild(badge);

                    wrapper.className += " " + img.className;
                    wrapper.id = img.id + "-netnet-wrapper";
                    processedImages.add(src);
                  }
                } catch (e) {
                  console.error("Error adding badge to image:", e);
                }
              }
            });

          document.querySelectorAll("*").forEach((el) => {
            if (el.closest(".netnet-image-wrapper")) return;

            const bgImage = window.getComputedStyle(el).backgroundImage;
            if (bgImage && bgImage !== "none") {
              const urlMatch = bgImage.match(/url\(["']?(.*?)["']?\)/);
              if (urlMatch && urlMatch[1]) {
                let src = urlMatch[1].replace(/^["']|["']$/g, "");
                if (processedImages.has(src)) return;

                const isFavicon =
                  src.includes("favicon.ico") ||
                  src.toLowerCase().includes("favicon");

                if (
                  (src.startsWith("http") || src.startsWith("data:image")) &&
                  !isFavicon
                ) {
                  try {
                    const wrapper = document.createElement("div");
                    wrapper.className = "netnet-image-wrapper";
                    wrapper.dataset.netnetWrapper = "true";
                    wrapper.style.display = "inline-block";
                    wrapper.style.position = "relative";

                    const badge = document.createElement("div");
                    badge.className = "netnet-badge";
                    badge.textContent = "BG";

                    const fakeImg = document.createElement("img");
                    fakeImg.src = src;
                    fakeImg.style.display = "none";
                    fakeImg.setAttribute("data-ignore-netnet", "true");

                    document.body.appendChild(wrapper);
                    wrapper.appendChild(fakeImg);
                    wrapper.appendChild(badge);

                    el.parentNode.insertBefore(wrapper, el.nextSibling);
                    processedImages.add(src);
                  } catch (e) {
                    console.error("Error adding badge to background image:", e);
                  }
                }
              }
            }
          });
        };

        // Define removeNetNetBadges in the global scope
        window.removeNetNetBadges = function () {
          document
            .querySelectorAll('[data-netnet-wrapper="true"]')
            .forEach((wrapper) => {
              const img = wrapper.querySelector(
                'img:not([style*="display: none"])'
              );
              if (img && wrapper.parentNode) {
                wrapper.parentNode.insertBefore(img, wrapper);
              }
              if (wrapper.parentNode) {
                wrapper.parentNode.removeChild(wrapper);
              }
            });

          const style = document.getElementById("netnet-badge-style");
          if (style && style.parentNode) {
            style.parentNode.removeChild(style);
          }
        };

        // استدعاء إضافة العلامات بناءً على حالة showBadges
        if (showBadges) {
          window.addNetNetBadgeToImages();
        } else {
          window.removeNetNetBadges();
        }

        const results = [];
        const processedSrcs = new Set(); // لتتبع المصادر داخل الصفحة
        const imgs = Array.from(document.images);
        imgs.forEach((img) => {
          let src = img.currentSrc || img.src || "";

          if ((!src || src.trim() === "") && img.hasAttribute("data-src")) {
            src = img.getAttribute("data-src");
          }
          if (
            (!src || src.trim() === "") &&
            img.hasAttribute("data-lazy-src")
          ) {
            src = img.getAttribute("data-lazy-src");
          }
          if (
            (!src || src.trim() === "") &&
            img.hasAttribute("data-original")
          ) {
            src = img.getAttribute("data-original");
          }

          const isFavicon =
            (img.width <= 16 && img.height <= 16) ||
            src.includes("favicon.ico") ||
            src.toLowerCase().includes("favicon") ||
            (img.parentNode &&
              img.parentNode.tagName === "LINK" &&
              img.parentNode.getAttribute("rel") &&
              img.parentNode.getAttribute("rel").includes("icon"));

          if (
            src &&
            (src.startsWith("http") || src.startsWith("data:image")) &&
            !isFavicon &&
            !processedSrcs.has(src)
          ) {
            const title = (img.title || img.alt || "").trim();
            const fallbackName = src.startsWith("data:image")
              ? `image_${Date.now()}`
              : src.split("/").pop().split("?")[0];
            results.push({ src, title: title || fallbackName });
            processedSrcs.add(src); // إضافة المصدر إلى القائمة
          }
        });

        const elements = Array.from(document.querySelectorAll("*"));
        elements.forEach((el) => {
          const style = window.getComputedStyle(el);
          const bgImage = style.backgroundImage;

          if (bgImage && bgImage !== "none") {
            const urlMatch = bgImage.match(/url\(["']?(.*?)["']?\)/);
            if (urlMatch && urlMatch[1]) {
              let src = urlMatch[1].replace(/^["']|["']$/g, "");

              const isFavicon =
                src.includes("favicon.ico") ||
                src.toLowerCase().includes("favicon");

              if (
                (src.startsWith("http") || src.startsWith("data:image")) &&
                !isFavicon &&
                !processedSrcs.has(src)
              ) {
                const title = (
                  el.title ||
                  el.getAttribute("aria-label") ||
                  ""
                ).trim();
                const fallbackName = src.startsWith("data:image")
                  ? `background_image_${Date.now()}`
                  : src.split("/").pop().split("?")[0];
                results.push({
                  src,
                  title: title || fallbackName,
                  isBackground: true,
                });
                processedSrcs.add(src); // إضافة المصدر إلى القائمة
              }
            }
          }
        });

        return results;
      },
      args: [showBadgesCheckbox.checked],
    });
  }

  async function removeBadgesFromPage() {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          if (window.removeNetNetBadges) {
            window.removeNetNetBadges();
          }
        },
      });
    } catch (error) {
      console.error("Error removing badges:", error);
    }
  }

  window.addEventListener("beforeunload", () => {
    removeBadgesFromPage().catch(console.error);
  });

  function createImageItem({ src, title, isBackground }, globalIndex) {
    const div = document.createElement("div");
    div.className = "image-item";
    div.style.display = "none"; // إخفاء الصورة افتراضيًا

    if (isBackground) {
      div.classList.add("background-image");
    }

    div.innerHTML = `
      <div id="zood" class="Wave-cloud"></div>
        <input type="checkbox" checked title="تحديد الصورة"
          data-url="${src}"
          data-title="${title}"
          data-hash="" />
        <div class="image-controls">
          <button class="download-single-btn" title="تنزيل الصورة">
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path fill="currentColor" d="M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z" />
            </svg>
          </button>
          <button class="preview-btn" title="عرض الصورة">
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path fill="currentColor" d="M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z" />
            </svg>
          </button>
        </div>
        <div id="saaas23">
          <img src="${src}" title="${title}" />
          <div id="saaas" data-src="${src}">
            <a target="_blank" style="text-decoration: none; word-break: break-all;">
              ${src}
            </a>
            ${isBackground ? "(خلفية)" : ""}
          </div>
        </div>
    `;

    const img = div.querySelector("img");
    img.crossOrigin = "anonymous";

    const downloadBtn = div.querySelector(".download-single-btn");
    downloadBtn.addEventListener("click", async (e) => {
      e.stopPropagation();

      const originalBtnHTML = downloadBtn.innerHTML;
      downloadBtn.innerHTML = `
        <svg viewBox="0 0 24 24" width="16" height="16" class="spinner">
          <path fill="currentColor" d="M12,4V2A10,10 0 0,0 2,12H4A8,8 0 0,1 12,4Z" />
        </svg>
      `;
      downloadBtn.style.pointerEvents = "none";

      try {
        const confirmed = await customConfirm("هل تريد تنزيل هذه الصورة؟");
        if (!confirmed) {
          showNotification(
            "info",
            "تم الإلغاء",
            "لم يتم تنزيل الصورة",
            "تم إلغاء عملية التنزيل بواسطة المستخدم"
          );
          return;
        }

        let { blob, type } = await downloadImage(img);
        const fileSize = (blob.size / 1024).toFixed(2);
        const fileName = getSafeFileName(src, blob.type, title);

        if (fileName.toLowerCase().endsWith(".svg") && !convertToPngCheckbox.checked) {
          const svgConfirmed = await customConfirm(
            "هذه صورة SVG. هل تريد تنزيلها كملف SVG؟"
          );
          if (!svgConfirmed) {
            showNotification(
              "info",
              "تم الإلغاء",
              "لم يتم تنزيل ملف SVG",
              "تم إلغاء عملية التنزيل بواسطة المستخدم"
            );
            return;
          }
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();

        setTimeout(() => {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 100);

        showNotification(
          "success",
          "تم التنزيل بنجاح",
          `${fileName} (${fileSize} KB)`,
          `تم التنزيل باستخدام: ${
            type === "canvas" ? "عنصر الصورة مباشرة" : "رابط الصورة"
          }`
        );
      } catch (error) {
        showNotification(
          "error",
          "فشل في التنزيل",
          error.message,
          "الرجاء المحاولة مرة أخرى"
        );
      } finally {
        downloadBtn.innerHTML = originalBtnHTML;
        downloadBtn.style.pointerEvents = "";
      }
    });

    function toggleZoom(checkbox) {
      const div = checkbox.closest(".image-item");
      if (checkbox.checked) {
        div.classList.add("zoom1");
      } else {
        div.classList.remove("zoom1");
      }
    }

    div.addEventListener("click", (e) => {
      if (e.target.tagName === "INPUT" || e.target.closest(".image-controls")) {
        return;
      }

      const checkbox = div.querySelector("input[type=checkbox]");
      checkbox.checked = !checkbox.checked;
      toggleZoom(checkbox);
      updateImageCount();
    });

    const checkbox = div.querySelector("input[type=checkbox]");
    checkbox.addEventListener("change", function () {
      toggleZoom(this);
      updateImageCount();
    });

    if (checkbox.checked) {
      div.classList.add("zoom1");
    }

    const previewBtn = div.querySelector(".preview-btn");
    previewBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openImagePreview(src);
    });

    // إرجاع وعد لحساب الهاش واكتمال تحميل الصورة
    const loadPromise = new Promise((resolve, reject) => {
      img.onload = () => {
        try {
          const hash = getPerceptualHash(img);
          const filterEnabled = filterDuplicatesCheckbox?.checked ?? false;

          let isDuplicate = false;
          if (filterEnabled) {
            for (let [existingHash, images] of imageHashes) {
              if (isSimilarImage(hash, existingHash)) {
                isDuplicate = true;
                images.push({
                  id: `img-${globalIndex}`,
                  src,
                  title,
                  element: div,
                });
                imageHashes.set(existingHash, images);
                break;
              }
            }
          }

          if (!isDuplicate) {
            imageHashes.set(hash, [
              { id: `img-${globalIndex}`, src, title, element: div },
            ]);
          }

          div.querySelector("input[type=checkbox]").dataset.hash = hash;

          if (filterEnabled && isDuplicate) {
            div.style.display = "none";
            div.querySelector("input[type=checkbox]").checked = false;
            div.classList.remove("zoom1");
          }

          // تحديث عداد الصور المحملة
          loadedImagesCount++;
          if (loadingMessage) {
            const loadedCountElement = document.getElementById("loaded-count");
            if (loadedCountElement) {
              loadedCountElement.textContent = loadedImagesCount;
            }
          }

          resolve();
        } catch (error) {
          console.error("Error computing hash for image:", src, error);
          reject(error);
        }
      };

      img.onerror = () => {
        console.warn("Failed to load image:", src);
        div.style.display = "none"; // إخفاء الصورة التي فشل تحميلها
        
        // تحديث عداد الصور المحملة حتى في حالة الفشل
        loadedImagesCount++;
        if (loadingMessage) {
          const loadedCountElement = document.getElementById("loaded-count");
          if (loadedCountElement) {
            loadedCountElement.textContent = loadedImagesCount;
          }
        }
        
        reject(new Error(`Failed to load image: ${src}`));
      };
    });

    imageLoadPromises.push(loadPromise);
    return div;
  }

  async function showImages(images) {
    imageLoadPromises = []; // إعادة تعيين الوعود
    loadedImagesCount = 0; // إعادة تعيين عداد الصور المحملة
    totalImagesCount = images.length; // تعيين العدد الإجمالي للصور
    
    // إظهار رسالة التحميل إذا لم تكن موجودة بالفعل
    if (!loadingMessage) {
      loadingMessage = document.createElement("div");
      loadingMessage.className = "loading-message";
      loadingMessage.innerHTML = `<p>جاري تحميل الصور... <span id="loaded-count">0</span> من ${totalImagesCount}</p>`;
      container.appendChild(loadingMessage);
    }
    
    // إنشاء عناصر الصور ولكن لا تعرضها بعد
    const imageElements = [];
    for (let i = 0; i < images.length; i++) {
      const div = createImageItem(images[i], allImages.length + i);
      container.appendChild(div);
      imageElements.push(div);
    }

    // انتظار اكتمال تحميل جميع الصور
    await Promise.allSettled(imageLoadPromises);
    
    // إزالة رسالة التحميل
    if (loadingMessage) {
      loadingMessage.remove();
      loadingMessage = null;
    }
    
    // عرض جميع الصور دفعة واحدة
    imageElements.forEach(div => {
      if (div.style.display === "none") {
        div.style.display = "";
      }
    });
    
    // تحديث عدد الصور بعد اكتمال تحميلها جميعًا
    updateImageCount();
    
    // التمرير إلى الأسفل بعد عرض جميع الصور
    container.scrollTop = container.scrollHeight;
  }

  async function observeNewImages() {
    setInterval(async () => {
      const injectionRes = await fetchImagesFromPage();
      const newImgs = injectionRes[0].result || [];

      // تصفية الصور الجديدة بناءً على المصادر التي تمت معالجتها مسبقًا
      const existingSrcs = new Set(
        allImages.map((i) => i.src).concat(pendingImages.map((i) => i.src))
      );
      const uniqueNew = newImgs.filter(
        (img) => !existingSrcs.has(img.src) && !processedImageSrcs.has(img.src)
      );

      if (uniqueNew.length > 0) {
        // إضافة المصادر الجديدة إلى processedImageSrcs
        uniqueNew.forEach((img) => processedImageSrcs.add(img.src));
        pendingImages = pendingImages.concat(uniqueNew);
        allImages = allImages.concat(pendingImages);

        // عرض الصور الجديدة مباشرة
        await showImages(pendingImages);
        pendingImages = [];

        // Call the globally defined addNetNetBadgeToImages
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: (showBadges) => {
            if (showBadges && window.addNetNetBadgeToImages) {
              window.addNetNetBadgeToImages();
            } else if (!showBadges && window.removeNetNetBadges) {
              window.removeNetNetBadges();
            }
          },
          args: [showBadgesCheckbox.checked],
        });

        if (saveOnReloadCheckbox.checked) {
          localStorage.setItem("downloadedImages", JSON.stringify(allImages));
        }
      }
    }, 1500);
  }

  const savedImages = saveOnReloadCheckbox.checked
    ? localStorage.getItem("downloadedImages")
    : null;
  if (savedImages) {
    allImages = JSON.parse(savedImages);
    // إضافة مصادر الصور المحفوظة إلى processedImageSrcs
    allImages.forEach((img) => processedImageSrcs.add(img.src));
    await showImages(allImages);
  }

  const injectionResults = await fetchImagesFromPage();
  if (!injectionResults || injectionResults.length === 0) {
    if (allImages.length === 0) {
      container.innerHTML =
        '<p class="xxshadow">لا توجد صور أو فشل تحميل الصور.</p>';
      document.getElementById("image-count").textContent =
        "0 صورة محددة من 0 صورة";
      setTimeout(() => {
        const xxshadowElement = document.querySelector(".xxshadow");
        if (xxshadowElement) {
          xxshadowElement.style.display = "none";
        }
      }, 500);
    }
    return;
  }

  const newImages = injectionResults[0].result || [];
  // تصفية الصور الجديدة بناءً على processedImageSrcs
  const uniqueNew = newImages.filter((img) => !processedImageSrcs.has(img.src));

  if (uniqueNew.length > 0) {
    uniqueNew.forEach((img) => processedImageSrcs.add(img.src));
    allImages = allImages.concat(uniqueNew);
    await showImages(uniqueNew);
    if (saveOnReloadCheckbox.checked) {
      localStorage.setItem("downloadedImages", JSON.stringify(allImages));
    }
  }

  observeNewImages();

  clearCacheBtn.addEventListener("click", async () => {
    const confirmed = await customConfirm(
      "هل أنت متأكد أنك تريد حذف جميع الصور المحفوظة؟ سيتم جلبها من جديد عند الحاجة"
    );

    if (confirmed) {
      localStorage.removeItem("downloadedImages");

      container.innerHTML = '<p class="xxshadow">Retrieving images...</p>';
      setTimeout(() => {
        const xxshadowElement = document.querySelector(".xxshadow");
        if (xxshadowElement) {
          xxshadowElement.style.display = "none";
        }
      }, 500);
      allImages = [];
      pendingImages = [];
      imageHashes.clear();
      processedImageSrcs.clear(); // إعادة تعيين مصادر الصور

      try {
        const injectionResults = await fetchImagesFromPage();
        allImages = injectionResults[0].result || [];

        if (allImages.length === 0) {
          container.innerHTML = '<p class="xxshadow">لا توجد صور!</p>';
        } else {
          // إضافة المصادر الجديدة إلى processedImageSrcs
          allImages.forEach((img) => processedImageSrcs.add(img.src));
          await showImages(allImages);
          if (saveOnReloadCheckbox.checked) {
            localStorage.setItem("downloadedImages", JSON.stringify(allImages));
          }
        }
      } catch (error) {
        console.error("Error fetching images:", error);
        container.innerHTML = '<p class="xxshadow" style="display: none;">حدث خطأ أثناء جلب الصور</p>';
      }

      showNotification(
        "success",
        "تم التحديث",
        "تمت إزالة الصور المحفوظة",
        "تم جلب الصور الجديدة بنجاح"
      );
    }
  });

  saveOnReloadCheckbox.addEventListener("change", async function () {
    const confirmed = await customConfirm(
      this.checked
        ? "هل تريد تفعيل حفظ الصور عند إعادة التحميل؟ سيتم حفظ الصور في التخزين المحلي."
        : "هل تريد إلغاء تفعيل حفظ الصور عند إعادة التحميل؟ سيتم حذف الصور المحفوظة من التخزين المحلي."
    );

    if (!confirmed) {
      // إعادة التحقق إلى الحالة السابقة إذا تم الإلغاء
      this.checked = !this.checked;
      return;
    }

    localStorage.setItem("saveImagesEnabled", this.checked);
    if (!this.checked) {
      localStorage.removeItem("downloadedImages");
      showNotification(
        "success",
        "تم التحديث",
        "تم إلغاء تفعيل حفظ الصور",
        "تم حذف الصور المحفوظة من التخزين المحلي"
      );
    } else if (allImages.length > 0) {
      localStorage.setItem("downloadedImages", JSON.stringify(allImages));
      showNotification(
        "success",
        "تم التحديث",
        "تم تفعيل حفظ الصور",
        "سيتم حفظ الصور في التخزين المحلي عند إعادة التحميل"
      );
    }
  });

  filterDuplicatesCheckbox.addEventListener("change", function () {
    const filterEnabled = this.checked;

    const allCheckboxes = document.querySelectorAll(
      ".image-item input[type=checkbox]"
    );

    if (filterEnabled) {
      const uniqueHashes = new Set();

      allCheckboxes.forEach((checkbox) => {
        const hash = checkbox.dataset.hash;
        const imageItem = checkbox.closest(".image-item");

        if (!hash) {
          imageItem.style.display = "";
          checkbox.checked = true;
          imageItem.classList.add("zoom1");
          return;
        }

        let isUnique = true;
        for (let existingHash of uniqueHashes) {
          if (isSimilarImage(hash, existingHash)) {
            isUnique = false;
            break;
          }
        }

        if (isUnique) {
          uniqueHashes.add(hash);
          imageItem.style.display = "";
          checkbox.checked = true;
          imageItem.classList.add("zoom1");
        } else {
          imageItem.style.display = "none";
          checkbox.checked = false;
          imageItem.classList.remove("zoom1");
        }
      });
    } else {
      allCheckboxes.forEach((checkbox) => {
        const imageItem = checkbox.closest(".image-item");
        imageItem.style.display = "";
        checkbox.checked = true;
        imageItem.classList.add("zoom1");
      });
    }

    updateImageCount();
  });

  document
    .getElementById("download-pdf-btn")
    .addEventListener("click", async function () {
      const checkboxes = document.querySelectorAll(
        ".image-item input[type=checkbox]:checked"
      );

      if (checkboxes.length === 0) {
        await customConfirm("الرجاء تحديد الصور أولاً", false);
        return;
      }

      // التحقق من وجود صورة واحدة فقط
      if (checkboxes.length === 1) {
        await customConfirm("يرجى تنزيل الصورة عبر زر التنزيل الخاص بها لإن العدد أقل من المسموح به.", false);
        return;
      }

      // الانتظار حتى اكتمال تحميل جميع الصور
      await Promise.all(imageLoadPromises);

      let totalImages = 0;
      const uniqueHashes = new Set();
      const imagesToProcess = Array.from(checkboxes).filter((cb) => {
        const imageItem = cb.closest(".image-item");
        const hash = cb.dataset.hash;
        const isVisible = imageItem.style.display !== "none";

        if (!isVisible || !hash) return false;

        if (filterDuplicatesCheckbox.checked) {
          let isUnique = true;
          for (let existingHash of uniqueHashes) {
            if (isSimilarImage(hash, existingHash)) {
              isUnique = false;
              break;
            }
          }
          if (isUnique) {
            uniqueHashes.add(hash);
            totalImages++;
            return true;
          }
          return false;
        } else {
          totalImages++;
          return true;
        }
      });

      const confirmed = await customConfirm(
        `هل تريد تنزيل ${totalImages} صورة في ملف PDF؟`
      );

      if (!confirmed) return;

      const progressBar = showProgressBar();
      const cancelBtn = document.getElementById("netnet-cancel-download");
      let cancelled = false;

      cancelBtn.onclick = () => {
        cancelled = true;
        hideProgressBar();
        showNotification(
          "error",
          "تم الإلغاء",
          "تم إلغاء عملية إنشاء PDF",
          `تم معالجة ${processedCount} من ${totalImages} صور`
        );
      };

      const { jsPDF } = await loadJSPDF();
      const doc = new jsPDF();
      let processedCount = 0;
      const failedDownloads = [];

      // تعيين نوع العملية الحالية
      downloadProcessType = "pdf";
      
      // إذا كان هناك عملية سابقة متوقفة، استئناف من النقطة التي توقفت عندها
      const startIndex = downloadPausedIndex;
      downloadPausedIndex = 0; // إعادة تعيين للمستقبل

      const processImage = async (checkbox, index) => {
        if (cancelled) return;
        
        // التحقق من حالة الإيقاف/الاستئناف
        while (isDownloadPaused && !cancelled) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        
        if (cancelled) return;

        const imageItem = checkbox.closest(".image-item");
        const imgElement = imageItem.querySelector("img");
        const src = imgElement.src;
        const title = (checkbox.dataset.title || "").trim();

        try {
          updateProgressBar(
            ((startIndex + index) / totalImages) * 0.9,
            startIndex + index + 1,
            totalImages,
            `جاري معالجة الصورة ${startIndex + index + 1} من ${totalImages}`
          );

          let { blob } = await downloadImage(imgElement);
          
          // إذا كانت ميزة التحويل إلى PNG مفعلة ولم تكن الصورة PNG بالفعل
          if (convertToPngCheckbox.checked && !blob.type.includes("png")) {
            const pngResult = await convertBlobToPng(blob, src);
            blob = pngResult.blob;
          }

          const imgUrl = URL.createObjectURL(blob);

          await new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
              const pageWidth = doc.internal.pageSize.getWidth();
              const pageHeight = doc.internal.pageSize.getHeight();
              const ratio =
                Math.min(pageWidth / img.width, pageHeight / img.height) * 0.9;
              const width = img.width * ratio;
              const height = img.height * ratio;

              if (startIndex + index > 0) doc.addPage();
              
              // إذا كانت ميزة إعادة التسمية مفعلة وكان هناك عنوان
              if (renameImagesCheckbox.checked && title) {
                doc.text(title, 10, 10);
              }
              
              doc.addImage(
                imgUrl,
                convertToPngCheckbox.checked ? "PNG" : "JPEG",
                (pageWidth - width) / 2,
                (pageHeight - height) / 2 + (title ? 15 : 0),
                width,
                height
              );
              URL.revokeObjectURL(imgUrl);
              processedCount++;
              resolve();
            };
            img.onerror = () => {
              failedDownloads.push(src);
              resolve();
            };
            img.src = imgUrl;
          });
        } catch (err) {
          failedDownloads.push(src);
        }
      };

      for (let i = startIndex; i < imagesToProcess.length; i++) {
        if (cancelled) {
          // حفظ الفهرس الحالي للاستئناف لاحقًا
          downloadPausedIndex = i;
          break;
        }
        await processImage(imagesToProcess[i], i - startIndex);
      }

      if (cancelled) return;

      updateProgressBar(
        0.95,
        totalImages,
        totalImages,
        "جاري إنشاء ملف PDF..."
      );

      doc.save(`images_${new Date().getTime()}.pdf`);
      hideProgressBar();

      showNotification(
        "success",
        "تم الإنشاء بنجاح",
        `تم إنشاء ملف PDF يحتوي على ${processedCount} صورة`,
        failedDownloads.length > 0
          ? `${failedDownloads.length} صور فشل تضمينها`
          : "تم تضمين جميع الصور بنجاح"
      );
    });

  downloadBtn.addEventListener("click", async () => {
    const checkboxes = document.querySelectorAll(
      ".image-item input[type=checkbox]:checked"
    );
    if (checkboxes.length === 0) {
      await customConfirm("الرجاء تحديد الصور أولاً", false);
      return;
    }

    // التحقق من وجود صورة واحدة فقط
    if (checkboxes.length === 1) {
      await customConfirm("يرجى تنزيل الصورة عبر زر التنزيل الخاص بها لإن العدد أقل من المسموح به", false);
      return;
    }

    // الانتظار حتى اكتمال تحميل جميع الصور
    await Promise.all(imageLoadPromises);

    let totalImages = 0;
    const uniqueHashes = new Set();
    const imagesToProcess = Array.from(checkboxes).filter((cb) => {
      const imageItem = cb.closest(".image-item");
      const hash = cb.dataset.hash;
      const isVisible = imageItem.style.display !== "none";

      if (!isVisible || !hash) return false;

      if (filterDuplicatesCheckbox.checked) {
        let isUnique = true;
        for (let existingHash of uniqueHashes) {
          if (isSimilarImage(hash, existingHash)) {
            isUnique = false;
            break;
          }
        }
        if (isUnique) {
          uniqueHashes.add(hash);
          totalImages++;
          return true;
        }
        return false;
      } else {
        totalImages++;
        return true;
      }
    });

    const confirmed = await customConfirm(
      `هل تريد تنزيل ${totalImages} صورة؟\n` +
        `قد يستغرق هذا بعض الوقت حسب عدد الصور`
    );

    if (!confirmed) return;

    const progressBar = showProgressBar();
    const cancelBtn = document.getElementById("netnet-cancel-download");
    let cancelled = false;

    cancelBtn.onclick = () => {
      cancelled = true;
      hideProgressBar();
      showNotification(
        "error",
        "تم الإلغاء",
        "تم إلغاء عملية التنزيل",
        `تم تنزيل ${downloadedCount} من ${totalImages} صور`
      );
    };

    const JSZip = await loadJSZip();
    const zip = new JSZip();
    let downloadedCount = 0;
    const txtLines = [];
    const failedDownloads = [];
    const addedFiles = new Set();
    const usedFilenames = new Set();

    // تعيين نوع العملية الحالية
    downloadProcessType = "zip";
    
    // إذا كان هناك عملية سابقة متوقفة، استئناف من النقطة التي توقفت عندها
    const startIndex = downloadPausedIndex;
    downloadPausedIndex = 0; // إعادة تعيين للمستقبل

    if (includeTxtCheckbox.checked) {
      txtLines.push("=== روابط الصور التي تم تنزيلها ===");
      txtLines.push(`تم تنزيل ${totalImages} صور من ${window.location.href}`);
      txtLines.push("===========================");
      txtLines.push("");
    }

    const processImage = async (checkbox, index) => {
      if (cancelled) return;
      
      // التحقق من حالة الإيقاف/الاستئناف
      while (isDownloadPaused && !cancelled) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      if (cancelled) return;

      const imageItem = checkbox.closest(".image-item");
      const imgElement = imageItem.querySelector("img");
      const src = imgElement.src;
      const title = (checkbox.dataset.title || "").trim();

      try {
        updateProgressBar(
          ((startIndex + index) / totalImages) * 0.9,
          startIndex + index + 1,
          totalImages,
          `جاري تنزيل الصورة ${startIndex + index + 1} من ${totalImages}`
        );

        const { blob, type } = await downloadImage(imgElement);
        const actualType = (await getActualImageType(blob)) || "png";
        const ext = actualType === "jpg" ? "jpeg" : actualType;
        let fileName = getSafeFileName(src, blob.type, title);

        // إذا كانت ميزة تنظيم المجلدات مفعلة
        if (organizeFoldersCheckbox.checked) {
          const folderName = convertToPngCheckbox.checked ? "png" : ext;
          fileName = `${folderName}/${fileName}`;
        }

        let baseName = fileName.split("/").pop().split(".").slice(0, -1).join(".");
        let counter = 1;
        while (usedFilenames.has(fileName)) {
          const folderPart = fileName.includes("/") ? fileName.split("/")[0] + "/" : "";
          const extPart = fileName.split(".").pop();
          fileName = `${folderPart}${baseName}_${counter}.${extPart}`;
          counter++;
        }
        usedFilenames.add(fileName);

        if (!addedFiles.has(fileName)) {
          // إذا كانت ميزة تنظيم المجلدات مفعلة
          if (organizeFoldersCheckbox.checked) {
            const folderName = fileName.split("/")[0];
            if (!zip.folder(folderName)) {
              zip.folder(folderName);
            }
            zip.file(fileName, blob);
          } else {
            zip.file(fileName, blob);
          }
          
          addedFiles.add(fileName);
          if (includeTxtCheckbox.checked) {
            txtLines.push(`${fileName}: ${src}`);
          }
          downloadedCount++;
        }

        updateProgressBar(
          ((startIndex + index + 1) / totalImages) * 0.9,
          startIndex + index + 1,
          totalImages
        );
      } catch (err) {
        console.error("Error downloading image:", src, err);
        failedDownloads.push(src);
        if (includeTxtCheckbox.checked) {
          txtLines.push(`[FAILED]: ${src}`);
        }
      }
    };

    const batchSize = 30;
    for (let i = startIndex; i < imagesToProcess.length; i += batchSize) {
      if (cancelled) {
        // حفظ الفهرس الحالي للاستئناف لاحقًا
        downloadPausedIndex = i;
        break;
      }

      const batch = imagesToProcess.slice(i, i + batchSize);
      await Promise.all(batch.map((cb, idx) => processImage(cb, i - startIndex + idx)));

      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (cancelled) return;

    if (includeTxtCheckbox.checked) {
      if (failedDownloads.length > 0) {
        txtLines.push("\n=== الصور التي فشل تنزيلها ===");
        txtLines.push(...failedDownloads);
      }
      zip.file("image_links.txt", txtLines.join("\n"));
    }

    if (downloadedCount !== totalImages) {
      hideProgressBar();
      showNotification(
        "error",
        "خطأ في التنزيل",
        `تم تنزيل ${downloadedCount} صورة فقط من ${totalImages} صورة محددة`,
        `فشل تنزيل ${
          totalImages - downloadedCount
        } صورة. الرجاء المحاولة مرة أخرى.`
      );
      return;
    }

    updateProgressBar(0.95, totalImages, totalImages, "جاري إنشاء ملف ZIP...");
    const content = await zip.generateAsync({ type: "blob" }, (metadata) => {
      updateProgressBar(
        0.95 + (metadata.percent / 100) * 0.05,
        totalImages,
        totalImages
      );
    });

    updateProgressBar(1, totalImages, totalImages, "جاري التنزيل...");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(content);
    a.download = `downloaded_images_${new Date().getTime()}.zip`;
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
      hideProgressBar();

      showNotification(
        "success",
        "تم التنزيل بنجاح",
        `تم تنزيل ${downloadedCount} من ${totalImages} صور`,
        failedDownloads.length > 0
          ? `${failedDownloads.length} صور فشل تنزيلها`
          : "تم تنزيل جميع الصور بنجاح"
      );
    }, 100);
  });

  selectAllBtn.addEventListener("click", () => {
    document
      .querySelectorAll(".image-item input[type=checkbox]")
      .forEach((cb) => {
        if (
          !filterDuplicatesCheckbox.checked ||
          cb.closest(".image-item").style.display !== "none"
        ) {
          cb.checked = true;
          cb.closest(".image-item").classList.add("zoom1");
        }
      });
    updateImageCount();
  });

  deselectAllBtn.addEventListener("click", () => {
    document
      .querySelectorAll(".image-item input[type=checkbox]")
      .forEach((cb) => {
        cb.checked = false;
        cb.closest(".image-item").classList.remove("zoom1");
      });
    updateImageCount();
  });

  searchInput.addEventListener("input", () => {
    const term = searchInput.value.toLowerCase();
    document.querySelectorAll(".image-item").forEach((item) => {
        const title = (item.querySelector("input[type=checkbox]").dataset.title || "").toLowerCase();
        const src = (item.querySelector("input[type=checkbox]").dataset.url || "").toLowerCase();
        const linkElement = item.querySelector("#saaas23 a");
        
        // استعادة الرابط إلى حالته الأصلية إذا كان هناك تمييز سابق
        if (linkElement && linkElement.dataset.originalHref) {
            linkElement.innerHTML = linkElement.dataset.originalHref;
        }
        
        // البحث في كل من العنوان ورابط الصورة
        const matches = title.includes(term) || src.includes(term);
        item.style.display = matches ? "" : "none";
        
        // إذا كان هناك تطابق، قم بتمييز النص المطابق في رابط الصورة
        if (matches && term) {
            if (linkElement) {
                // حفظ الرابط الأصلي إذا لم يكن محفوظًا من قبل
                if (!linkElement.dataset.originalHref) {
                    linkElement.dataset.originalHref = linkElement.textContent;
                }
                
                const fullUrl = linkElement.dataset.originalHref;
                const highlightedUrl = fullUrl.replace(
                  new RegExp(term, "gi"),
                  (match) => `<span class="xxcd">${match}</span>`
                );
                linkElement.innerHTML = highlightedUrl;
            }
        }
    });
    updateImageCount();
});

  let scrollInterval = null;
  let scrollSpeed = 100;

  const scrollUpBtn = document.getElementById("scroll-up");
  const scrollDownBtn = document.getElementById("scroll-down");
  const scrollSpeedSelect = document.getElementById("scroll-speed");

  const savedScrollSpeed = localStorage.getItem("scrollSpeed");
  if (savedScrollSpeed) {
    scrollSpeedSelect.value = savedScrollSpeed;
    scrollSpeed = parseInt(savedScrollSpeed);
  }

  scrollSpeedSelect.addEventListener("change", function () {
    scrollSpeed = parseInt(this.value);
    localStorage.setItem("scrollSpeed", this.value);
  });

  function startScroll(direction) {
    stopScroll();

    const activeBtn = direction === "up" ? scrollUpBtn : scrollDownBtn;
    const otherBtn = direction === "up" ? scrollDownBtn : scrollUpBtn;

    if (activeBtn.classList.contains("zoom")) {
      activeBtn.classList.remove("zoom");
      stopScroll();
      return;
    } else {
      activeBtn.classList.add("zoom");
      otherBtn.classList.remove("zoom");
    }

    scrollInterval = setInterval(() => {
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (dir, speed) => {
          window.scrollBy(0, dir === "up" ? -speed : speed);
        },
        args: [direction, scrollSpeed],
      });
    }, 100);
  }

  function stopScroll() {
    clearInterval(scrollInterval);
    scrollInterval = null;
  }

  scrollUpBtn.addEventListener("click", () => startScroll("up"));
  scrollDownBtn.addEventListener("click", () => startScroll("down"));

  document.addEventListener("click", (e) => {
    if (!scrollUpBtn.contains(e.target) && !scrollDownBtn.contains(e.target)) {
      stopScroll();
      scrollUpBtn.classList.remove("zoom");
      scrollDownBtn.classList.remove("zoom");
    }
  });
  
  // تعديل وظيفة السحب التلقائي لتناسب الأسلوب الجديد
  document.addEventListener('dragover', (e) => {
    e.preventDefault();
    
    // التحقق من أن المستخدم يسحب ملفات
    if (e.dataTransfer.types.includes('Files')) {
      // عرض رسالة التحميل فقط عند سحب أول صورة
      if (!firstImageDragged && !loadingMessage) {
        firstImageDragged = true;
        loadingMessage = document.createElement("div");
        loadingMessage.className = "loading-message";
        loadingMessage.innerHTML = `<p>جاري تحميل الصور... <span id="loaded-count">0</span> من 0</p>`;
        container.appendChild(loadingMessage);
      }
    }
  });
  
  document.addEventListener('drop', async (e) => {
    e.preventDefault();
    
    // التحقق من أن المستخدم يسقط ملفات
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files);
      const imageFiles = files.filter(file => file.type.startsWith('image/'));
      
      if (imageFiles.length > 0) {
        isLoadingImages = true;
        loadedImagesCount = 0;
        totalImagesCount = imageFiles.length;
        
        // تحديث رسالة التحميل
        if (loadingMessage) {
          loadingMessage.innerHTML = `<p>جاري تحميل الصور... <span id="loaded-count">0</span> من ${totalImagesCount}</p>`;
        }
        
        // معالجة الصور المسحوبة
        const imagePromises = imageFiles.map((file, index) => {
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => {
              const img = new Image();
              img.onload = () => {
                // إنشاء عنصر صورة جديد
                const imageItem = {
                  src: event.target.result,
                  title: file.name,
                  isBackground: false
                };
                
                // إضافة الصورة إلى القائمة
                allImages.push(imageItem);
                
                // تحديث العداد
                loadedImagesCount++;
                if (loadingMessage) {
                  const loadedCountElement = document.getElementById("loaded-count");
                  if (loadedCountElement) {
                    loadedCountElement.textContent = loadedImagesCount;
                  }
                }
                
                resolve();
              };
              img.src = event.target.result;
            };
            reader.readAsDataURL(file);
          });
        });
        
        // انتظار تحميل جميع الصور
        await Promise.all(imagePromises);
        
        // إزالة رسالة التحميل
        if (loadingMessage) {
          loadingMessage.remove();
          loadingMessage = null;
        }
        
        // عرض الصور
        await showImages(allImages);
        
        // تحديث عدد الصور
        updateImageCount();
        
        // حفظ الصور إذا كان الخيار مفعلاً
        if (saveOnReloadCheckbox.checked) {
          localStorage.setItem("downloadedImages", JSON.stringify(allImages));
        }
        
        isLoadingImages = false;
      }
    }
  });
});