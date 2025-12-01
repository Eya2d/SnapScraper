chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "getImages") {
    const images = Array.from(document.images)
      .map((img) => {
        let src = img.currentSrc || img.src || "";
        if (!src && img.hasAttribute("data-src")) {
          src = img.getAttribute("data-src");
        }
        if (!src && img.hasAttribute("data-lazy-src")) {
          src = img.getAttribute("data-lazy-src");
        }
        if (!src && img.hasAttribute("data-original")) {
          src = img.getAttribute("data-original");
        }
        return {
          src,
          title: (
            img.title ||
            img.alt ||
            src.split("/").pop().split("?")[0]
          ).trim(),
        };
      })
      .filter(
        (img) =>
          img.src.startsWith("http") &&
          !img.src.includes("favicon.ico") &&
          !img.src.toLowerCase().includes("favicon")
      );

    sendResponse(images);
  } else if (request.action === "toggleBadges") {
    if (request.showBadges) {
      addNetNetBadgeToImages();
    } else {
      removeNetNetBadges();
    }
    sendResponse({ success: true });
  }
  return true; // لضمان التعامل مع الاستجابة غير المتزامنة
});

function addNetNetBadgeToImages() {
  removeNetNetBadges(); // إزالة أي علامات موجودة مسبقًا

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
  document.querySelectorAll("img:not([data-ignore-netnet])").forEach((img) => {
    const src = img.currentSrc || img.src || "";
    if (processedImages.has(src)) return;

    const isFavicon =
      (img.width <= 16 && img.height <= 16) ||
      src.includes("favicon.ico") ||
      (img.parentNode &&
        img.parentNode.tagName === "LINK" &&
        img.parentNode.getAttribute("rel") &&
        img.parentNode.getAttribute("rel").includes("icon"));

    if (
      !isFavicon &&
      !img.closest(".netnet-image-wrapper") &&
      img.offsetWidth > 0 &&
      img.offsetHeight > 0 &&
      window.getComputedStyle(img).display !== "none"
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
          src.includes("favicon.ico") || src.toLowerCase().includes("favicon");

        if (src.startsWith("http") && !isFavicon) {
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
}

function removeNetNetBadges() {
  document
    .querySelectorAll('[data-netnet-wrapper="true"]')
    .forEach((wrapper) => {
      const img = wrapper.querySelector('img:not([style*="display: none"])');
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
}
