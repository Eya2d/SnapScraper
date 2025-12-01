document.querySelectorAll(".show-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const id = btn.getAttribute("data-id");
    const div = document.getElementById("div-" + id);

    // إخفاء جميع الديفات الأخرى
    document.querySelectorAll("[id^='div-']").forEach((otherDiv) => {
      if (otherDiv !== div) {
        otherDiv.style.display = "none";
      }
    });

    // إزالة كلاس xoox من جميع الأزرار الأخرى
    document.querySelectorAll(".show-btn").forEach((otherBtn) => {
      if (otherBtn !== btn) {
        otherBtn.classList.remove("xoox");
      }
    });

    if (div.style.display === "block") {
      // إذا كان ظاهرًا، نخفيه ونعيد opacity لعناصر zoone
      div.style.display = "none";
      btn.classList.remove("xoox");
      document.querySelectorAll(".zoone").forEach((zooneDiv) => {
        zooneDiv.style.opacity = "1";
      });
    } else {
      // إذا كان مخفيًا، نظهره ونخفي عناصر zoone باستخدام opacity
      div.style.display = "block";
      btn.classList.add("xoox");
      document.querySelectorAll(".zoone").forEach((zooneDiv) => {
        zooneDiv.style.opacity = "0";
      });
    }
  });
});

// عند النقر على أي زر close-btn
document.querySelectorAll(".close-btn").forEach((closeBtn) => {
  closeBtn.addEventListener("click", () => {
    const div = closeBtn.parentElement;
    div.style.display = "none";

    // إزالة الكلاس xoox من الزر المرتبط بنفس الـ div
    const divId = div.id.split("-")[1];
    const relatedBtn = document.querySelector(`.show-btn[data-id="${divId}"]`);
    if (relatedBtn) {
      relatedBtn.classList.remove("xoox");
    }

    // إعادة opacity لعناصر zoone عند إغلاق الديف
    document.querySelectorAll(".zoone").forEach((zooneDiv) => {
      zooneDiv.style.opacity = "1";
    });
  });
});

// document.addEventListener("DOMContentLoaded", async () => {
//   const checkbox = document.getElementById("toggleVex");

//   // عند تحميل الصفحة: تحقق من القيمة المخزنة في localStorage
//   window.addEventListener("DOMContentLoaded", () => {
//     const isVexEnabled = localStorage.getItem("vexEnabled") === "true";
//     checkbox.checked = isVexEnabled;
//     document.body.id = isVexEnabled ? "vex" : "";
//   });

//   // عند النقر على الـ checkbox: أضف أو أزل id وحدث localStorage
//   checkbox.addEventListener("change", () => {
//     if (checkbox.checked) {
//       document.body.id = "vex";
//       localStorage.setItem("vexEnabled", "true");
//     } else {
//       document.body.removeAttribute("id");
//       localStorage.setItem("vexEnabled", "false");
//     }
//   });
// });

document.addEventListener("DOMContentLoaded", () => {
  const checkbox = document.getElementById("zoom-toggle");

  const applyZoom = (enabled) => {
    const imageItems = document.querySelectorAll(".images-container");
    imageItems.forEach((item) => {
      item.classList.toggle("zoom-x", enabled);
    });
  };

  const isChecked = localStorage.getItem("zoomEnabled") === "true";
  checkbox.checked = isChecked;
  applyZoom(isChecked);

  checkbox.addEventListener("change", function () {
    const confirmMessage = this.checked
      ? "هل تريد تفعيل خاصية التكبير؟"
      : "هل تريد إلغاء تفعيل خاصية التكبير؟";
    if (window.confirm(confirmMessage)) {
      localStorage.setItem("zoomEnabled", this.checked);
      applyZoom(this.checked);
    } else {
      this.checked = !this.checked; // التراجع عن التغيير إذا تم الرفض
    }
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const checkbox = document.getElementById("theme-toggle");
  const body = document.body;

  // التحقق من إعدادات المتصفح للوضع المظلم
  const prefersDarkMode =
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;

  // استرجاع الوضع من localStorage أو استخدام إعدادات المتصفح
  const savedTheme = localStorage.getItem("theme");
  const initialTheme = savedTheme
    ? savedTheme
    : prefersDarkMode
    ? "dark"
    : "light";

  if (initialTheme === "dark") {
    body.classList.add("dark-mode");
    checkbox.checked = true;
  }

  // الاستماع لتغير إعدادات النظام
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", (e) => {
      const newColorScheme = e.matches ? "dark" : "light";
      if (!savedTheme) {
        // فقط إذا لم يتم اختيار وضع يدوي
        body.classList.toggle("dark-mode", e.matches);
        checkbox.checked = e.matches;
      }
    });

  checkbox.addEventListener("change", () => {
    if (checkbox.checked) {
      body.classList.add("dark-mode");
      localStorage.setItem("theme", "dark");
    } else {
      body.classList.remove("dark-mode");
      localStorage.setItem("theme", "light");
    }
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const buttons = document.querySelectorAll(".toggleBtn");

  let activeMenu = null;
  let pressTimer, pressedBtn, pressedMenu;
  let isLongPress = false;

  buttons.forEach((btn) => {
    // دعم النقر العادي
    btn.addEventListener("click", (e) => {
      if (isLongPress) return; // تجاهل إذا كان ضغط مستمر
      e.stopPropagation();
      toggleMenu(btn);
    });

    // دعم الضغط المستمر
    btn.addEventListener("mousedown", (e) => handlePressStart(e, btn));
    btn.addEventListener("touchstart", (e) => handlePressStart(e, btn));

    btn.addEventListener("mouseup", handlePressEnd);
    btn.addEventListener("mouseleave", handlePressEnd);
    btn.addEventListener("touchend", handlePressEnd);
    btn.addEventListener("touchcancel", handlePressEnd);
  });

  function handlePressStart(e, btn) {
    clearTimeout(pressTimer);
    pressedBtn = btn;
    isLongPress = false;
    pressTimer = setTimeout(() => {
      isLongPress = true;
      toggleMenu(btn, true); // فتح القائمة بالضغط الطويل
      pressedMenu = document.getElementById(btn.getAttribute("data-menu"));
      // إضافة مستمعات للإفلات داخل القائمة
      if (pressedMenu) {
        pressedMenu.addEventListener("mouseup", menuPressRelease);
        pressedMenu.addEventListener("touchend", menuPressRelease);
      }
    }, 400); // 1 ثانية
  }

  function handlePressEnd() {
    clearTimeout(pressTimer);
    pressedBtn = null;
  }

  function toggleMenu(btn, longPress = false) {
    const menuId = btn.getAttribute("data-menu");
    const menu = document.getElementById(menuId);

    if (activeMenu && activeMenu !== menu) {
      hideMenu(activeMenu);
    }

    if (menu.classList.contains("show")) {
      hideMenu(menu);
      activeMenu = null;
    } else {
      showMenu(menu);
      activeMenu = menu;
    }
  }

  function showMenu(menu) {
    menu.classList.add("show");
    menu.addEventListener("click", handleMenuClick);
  }

  function hideMenu(menu) {
    menu.classList.remove("show");
    menu.removeEventListener("click", handleMenuClick);
    menu.removeEventListener("mouseup", menuPressRelease);
    menu.removeEventListener("touchend", menuPressRelease);
  }

  function handleMenuClick(e) {
    const isBtnOrLink = e.target.closest("button, a");
    if (isBtnOrLink && activeMenu) {
      hideMenu(activeMenu);
      activeMenu = null;
    }
  }

  // عند الإفلات داخل القائمة بعد ضغط مستمر:
  function menuPressRelease(e) {
    if (!isLongPress) return;
    const x = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
    const y = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;
    const el = document.elementFromPoint(x, y);
    const targetBtn = el.closest("button, a");
    if (targetBtn) {
      targetBtn.click(); // تنفيذ النقر تلقائياً
    }
    if (activeMenu) {
      hideMenu(activeMenu);
      activeMenu = null;
    }
    isLongPress = false;
  }

  function hideActiveMenuOnClickOutside(event) {
    if (activeMenu) {
      let clickedOnButton = false;
      buttons.forEach((btn) => {
        if (btn.contains(event.target)) clickedOnButton = true;
      });

      if (!activeMenu.contains(event.target) && !clickedOnButton) {
        hideMenu(activeMenu);
        activeMenu = null;
      }
    }
  }

  document.addEventListener("mousedown", hideActiveMenuOnClickOutside);
  document.addEventListener("touchstart", hideActiveMenuOnClickOutside);
});

document.addEventListener("DOMContentLoaded", () => {
  const div = document.getElementById("myDiv12");
  const closeBtn = document.getElementById("closeBtn12");

  // تحقق إذا كان الديف مغلق مسبقًا
  if (localStorage.getItem("divClosed") === "true") {
    div.style.display = "none";
  }

  // عند النقر على زر الإغلاق
  closeBtn.addEventListener("click", () => {
    div.style.display = "none";
    localStorage.setItem("divClosed", "true"); // خزّن أنه تم إغلاقه
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const items = document.querySelectorAll(".image-item");
  items.forEach((item, index) => {
    item.style.animationDelay = `${index * 0.25}s`;
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const loader = document.getElementById("loader");
  const positions = [
    [0, 50],
    [14, 85],
    [50, 100],
    [85, 85],
    [100, 50],
    [85, 14],
    [50, 0],
    [14, 14],
  ];

  positions.forEach((pos, i) => {
    const dot = document.createElement("span");
    dot.style.top = pos[0] + "%";
    dot.style.left = pos[1] + "%";
    dot.style.transform = "translate(-50%, -50%)";
    dot.style.animationDelay = i * 0.1 + "s";
    loader.appendChild(dot);
  });

  // إخفاء ديف التحميل بعد انتهاء التحميل (أو بعد مدة)
  window.addEventListener("load", () => {
    setTimeout(() => {
      document.getElementById("loader-wrapper").style.display = "none";
    }, 500); // ⏱️ يمكنك تغيير المدة إن شئت
  });
});

document.addEventListener("contextmenu", function (e) {
  if (e.target.tagName === "IMG") {
    e.preventDefault(); // منع القائمة
  }
});

document.addEventListener("DOMContentLoaded", () => {
  // الكلاسات التي تريد منع كليك يمين لها
  const blockedClasses = ["confirm-overlay", "loader-wrapper"];

  // الاستماع لحدث الكليك يمين على مستوى الوثيقة
  document.addEventListener("contextmenu", function (e) {
    // التحقق إن كان العنصر أو أحد أسلافه يحتوي على أحد الكلاسات المحظورة
    if (blockedClasses.some((className) => e.target.closest(`.${className}`))) {
      e.preventDefault(); // منع القائمة
    }
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const elements = document.querySelectorAll("ss");

  const texts = [
    "بدأ التحضير...",
    "جاري التحميل...",
    "لحظات تبقى...",
    "10...",
    "9...",
    "8...",
    "7...",
    "6...",
    "5...",
    "4...",
    "3...",
    "2...",
    "1..",
  ];

  let index = 0;

  setInterval(() => {
    index = (index + 1) % texts.length;
    elements.forEach((el) => {
      el.textContent = texts[index];
    });
  }, 4000);
});


document.addEventListener("DOMContentLoaded", () => {
  const checkbox = document.getElementById("toggleBackground");
  const backgroundDiv = document.getElementById("animatedBackground");

  // تحميل الحالة المحفوظة عند تحميل الصفحة
  const isChecked = localStorage.getItem("backgroundToggle") === "true";
  if (isChecked) {
    checkbox.checked = true;
    backgroundDiv.style.display = "block";
    document.body.classList.add("bak-body");
  } else {
    checkbox.checked = false;
    backgroundDiv.style.display = "none";
    document.body.classList.remove("bak-body");
  }

  checkbox.addEventListener("change", () => {
    if (checkbox.checked) {
      backgroundDiv.style.display = "block";
      document.body.classList.add("bak-body");
      localStorage.setItem("backgroundToggle", "true");
    } else {
      backgroundDiv.style.display = "none";
      document.body.classList.remove("bak-body");
      localStorage.setItem("backgroundToggle", "false");
    }
  });
});

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("shareButton").addEventListener("click", function () {
    alert("شكراً أخي/أختي، مشاركتك تعني لي الكثير!");
    if (navigator.share) {
      navigator
        .share({
          title: "مشاركة كلمة SnapScraper",
          text: "SnapScraper",
        })
        .catch((error) => console.error("خطأ في المشاركة:", error));
    } else {
      console.log("واجهة المشاركة غير مدعومة في هذا المتصفح");
    }
  });
});







document.addEventListener("DOMContentLoaded", () => {
const imagesControl = document.getElementById("images-container");
    const scrollDownBtn = document.getElementById('scrollDownBtn');

    let hideTimeout; // مؤقت لتأخير الإخفاء

    imagesControl.addEventListener('scroll', () => {
      const scrollTop = imagesControl.scrollTop;
      const maxScroll = imagesControl.scrollHeight - imagesControl.clientHeight;

      // إذا لم نصل للأسفل تمامًا → أظهر الزر
      if (scrollTop < maxScroll - 100) {
        clearTimeout(hideTimeout);
        if (!scrollDownBtn.classList.contains('show')) {
          scrollDownBtn.classList.add('show');
          scrollDownBtn.classList.remove('hide');
        }
      } else {
        // لا نخفي الزر فورًا، بل ننتظر قليلًا بعد توقف التمرير
        clearTimeout(hideTimeout);
        hideTimeout = setTimeout(() => {
          if (scrollDownBtn.classList.contains('show')) {
            scrollDownBtn.classList.add('hide');
            setTimeout(() => {
              scrollDownBtn.classList.remove('show');
            }, 500);
          }
        }, 100); // تأخير الإخفاء حتى لا يتأثر بسرعة التمرير
      }
    });

    // عند النقر على الزر
    scrollDownBtn.addEventListener('click', () => {
      smoothScrollDown(imagesControl, imagesControl.scrollHeight, 800);
    });

    // دالة النزول السلس
    function smoothScrollDown(element, target, duration) {
      const start = element.scrollTop;
      const distance = target - start;
      let startTime = null;

      function animation(currentTime) {
        if (!startTime) startTime = currentTime;
        const timeElapsed = currentTime - startTime;
        const progress = Math.min(timeElapsed / duration, 1);
        element.scrollTop = start + distance * progress;
        if (timeElapsed < duration) requestAnimationFrame(animation);
      }

      requestAnimationFrame(animation);
    }
});