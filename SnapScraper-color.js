document.addEventListener("DOMContentLoaded", () => {
    const observer = new MutationObserver((mutations, obs) => {
        const container = document.getElementById("container");
        if (container) {
            const script = document.createElement("script");
            script.src = "color-thief.umd.js";
            script.onload = () => {
                initializeColorPicker();
            };
            document.head.appendChild(script);
            obs.disconnect();
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    function initializeColorPicker() {
        const container = document.getElementById("container");
        const img = document.getElementById("sourceImage");
        const colorCodesDiv = document.getElementById("colorCodes");
        const enableRightClickCheckbox = document.getElementById("enableRightClick");
        const colorPicker = document.getElementById("colorPicker");
        const colorThief = new ColorThief();
        // --- بداية كود السحب والإفلات ---
        let isDragging = false;
        let dragOffsetX = 0;
        let dragOffsetY = 0;
        // دالة لمعالجة عملية السحب
        function handleDrag(e) {
            if (!isDragging) return;
            const containerWidth = container.offsetWidth;
            const containerHeight = container.offsetHeight;
            let newLeft = e.clientX - dragOffsetX;
            let newTop = e.clientY - dragOffsetY;
            // التحقق من الحدود لمنع الخروج من الشاشة
            if (newLeft < 0) newLeft = 0;
            if (newTop < 0) newTop = 0;
            if (newLeft + containerWidth > window.innerWidth) {
                newLeft = window.innerWidth - containerWidth;
            }
            if (newTop + containerHeight > window.innerHeight) {
                newTop = window.innerHeight - containerHeight;
            }
            container.style.left = `${newLeft}px`;
            container.style.top = `${newTop}px`;
        }
        // دالة لإيقاف السحب
        function stopDrag() {
            isDragging = false;
            document.removeEventListener('mousemove', handleDrag);
            document.removeEventListener('mouseup', stopDrag);
        }
        // إضافة مستمع حدث الضغط على زر الماوس للقائمة
        container.addEventListener('mousedown', (e) => {
            const rect = container.getBoundingClientRect();
            const mouseYWithinElement = e.clientY - rect.top;
            // التحقق مما إذا كان النقر في أعلى37 بكسل
            if (mouseYWithinElement < 37) {
                isDragging = true;
                dragOffsetX = e.clientX - rect.left;
                dragOffsetY = e.clientY - rect.top;
                document.addEventListener('mousemove', handleDrag);
                document.addEventListener('mouseup', stopDrag);
                // منع السلوك الافتراضي (مثل تحديد النص)
                e.preventDefault();
            }
        });
        // --- نهاية كود السحب والإفلات ---
        let eyeDropper = null;
        if ('EyeDropper' in window) {
            eyeDropper = new EyeDropper();
        }
        const savedState = localStorage.getItem('enableRightClick');
        if (savedState !== null) {
            enableRightClickCheckbox.checked = savedState === 'true';
        }
        function rgbToHex(r, g, b) {
            return "#" + [r, g, b].map(x => {
                const hex = x.toString(16);
                return hex.length === 1 ? "0" + hex : hex;
            }).join("");
        }
        function getTextColor(bgHex) {
            const r = parseInt(bgHex.substr(1, 2), 16);
            const g = parseInt(bgHex.substr(3, 2), 16);
            const b = parseInt(bgHex.substr(5, 2), 16);
            const brightness = (r * 299 + g * 587 + b * 114) / 1000;
            return brightness > 128 ? "#000" : "#fff";
        }
        function fallbackCopyTextToClipboard(text) {
            const textArea = document.createElement("textarea");
            textArea.value = text;
            textArea.style.position = "fixed";
            textArea.style.left = "-9999px";
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            try {
                document.execCommand("copy");
                console.log("تم النسخ: " + text);
            } catch (err) {
                console.error("فشل النسخ", err);
            }
            document.body.removeChild(textArea);
        }
        function copyToClipboard(text) {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text)
                    .catch(() => fallbackCopyTextToClipboard(text));
            } else {
                fallbackCopyTextToClipboard(text);
            }
        }
        // دالة للتحقق من عدد الألوان المحددة من قبل المستخدم
        function getUserSelectedColorsCount() {
            return Array.from(colorCodesDiv.children).filter(box =>
                box.dataset.userSelected === "true"
            ).length;
        }
        // دالة لتحديث حالة زر اختيار اللون
        function updateColorPickerState() {
            const userSelectedCount = getUserSelectedColorsCount();
            if (userSelectedCount >= 12) {
                colorPicker.disabled = true;
                colorPicker.style.cursor = "not-allowed";
                colorPicker.title = "+12";
            } else {
                colorPicker.disabled = false;
                colorPicker.title = "Another color";
                colorPicker.style.cursor = "pointer";
            }
        }
        function addColorToDiv(hex, isUserSelected = false) {
            const existingBox = Array.from(colorCodesDiv.children).find(box =>
                box.textContent.includes(hex)
            );
            if (existingBox) {
                existingBox.classList.add('color-duplicate-flash');
                setTimeout(() => {
                    existingBox.classList.remove('color-duplicate-flash');
                }, 300);
                return;
            }
            if (isUserSelected && getUserSelectedColorsCount() >= 12) {
                return;
            }
            const hasExistingColors = colorCodesDiv.children.length > 0;
            const hasUserColors = getUserSelectedColorsCount() > 0;
            if (isUserSelected && hasExistingColors && !hasUserColors) {
                const hr = document.createElement("hr");
                hr.className = "color-separator";
                colorCodesDiv.appendChild(hr);
            }
            const box = document.createElement("span");
            box.className = "color-box";
            box.textContent = hex;
            box.style.backgroundColor = hex;
            box.style.color = getTextColor(hex);
            if (isUserSelected) {
                box.dataset.userSelected = "true";
                const removeBtn = document.createElement("button");
                removeBtn.classList.add("remove-btn", "Wave-cloud");
                removeBtn.textContent = "×";
                removeBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    box.remove();
                    updateSeparator();
                    updateColorPickerState();
                });
                box.appendChild(removeBtn);
            }
            const tooltip = document.createElement("span");
            tooltip.className = "tooltip";
            tooltip.textContent = "تم النسخ";
            box.appendChild(tooltip);
            box.addEventListener("click", (e) => {
                if (e.target.classList.contains("remove-btn")) return;
                copyToClipboard(hex);
                box.classList.add("show-tooltip");
                setTimeout(() => {
                    box.classList.remove("show-tooltip");
                }, 1000);
            });
            colorCodesDiv.appendChild(box);
            if (isUserSelected) {
                updateColorPickerState();
            }
        }
        function updateSeparator() {
            const separator = colorCodesDiv.querySelector(".color-separator");
            const hasUserColors = getUserSelectedColorsCount() > 0;
            if (separator && !hasUserColors) {
                separator.remove();
            } else if (!separator && hasUserColors && colorCodesDiv.children.length > getUserSelectedColorsCount()) {
                const hr = document.createElement("hr");
                hr.className = "color-separator";
                let insertPosition = 0;
                for (let i = colorCodesDiv.children.length - 1; i >= 0; i--) {
                    if (!colorCodesDiv.children[i].dataset.userSelected) {
                        insertPosition = i + 1;
                        break;
                    }
                }
                if (insertPosition < colorCodesDiv.children.length) {
                    colorCodesDiv.insertBefore(hr, colorCodesDiv.children[insertPosition]);
                } else {
                    colorCodesDiv.appendChild(hr);
                }
            }
        }
        colorPicker.addEventListener("click", async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (getUserSelectedColorsCount() >= 12) {
                return;
            }
            if (!eyeDropper) {
                alert("متصفحك لا يدعم ميزة قطارة الألوان (EyeDropper API)");
                return;
            }
            try {
                document.body.style.cursor = "crosshair";
                colorPicker.classList.add("eye-dropper-active");
                const result = await eyeDropper.open();
                const selectedColor = result.sRGBHex;
                addColorToDiv(selectedColor, true);
                colorPicker.value = selectedColor;
            } catch (err) {
                console.log("تم إلغاء اختيار اللون أو حدث خطأ");
            } finally {
                document.body.style.cursor = "";
                colorPicker.classList.remove("eye-dropper-active");
            }
        });
        function handleContextMenu(e) {
            if (!enableRightClickCheckbox.checked) return;
            const target = e.target;
            if (target.tagName.toLowerCase() === 'img' && target.classList.contains("color-image")) {
                e.preventDefault();
                container.style.display = "flex";
                container.style.visibility = "hidden";
                const containerRect = container.getBoundingClientRect();
                const containerWidth = containerRect.width;
                const containerHeight = containerRect.height;
                let x = e.clientX;
                let y = e.clientY;
                let borderRadius = "5px 16px 16px 16px"; // Default: top-left sharp, others rounded
                // Check space availability in all directions
                const spaceRight = window.innerWidth - e.clientX;
                const spaceLeft = e.clientX;
                const spaceBottom = window.innerHeight - e.clientY;
                const spaceTop = e.clientY;
                // Right and bottom (default)
                if (spaceRight >= containerWidth && spaceBottom >= containerHeight) {
                    x = e.clientX + 10;
                    y = e.clientY + 10;
                    borderRadius = "5px 16px 16px 16px"; // Sharp top-left
                    container.style.transformOrigin = "top left";
                }
                // Right and top
                else if (spaceRight >= containerWidth && spaceTop >= containerHeight) {
                    x = e.clientX + 10;
                    y = e.clientY - containerHeight - 10;
                    borderRadius = "16px 16px 5px 16px"; // Sharp bottom-left
                    container.style.transformOrigin = "bottom left";
                }
                // Left and bottom
                else if (spaceLeft >= containerWidth && spaceBottom >= containerHeight) {
                    x = e.clientX - containerWidth - 10;
                    y = e.clientY + 10;
                    borderRadius = "16px 5px 16px 16px"; // Sharp top-right
                    container.style.transformOrigin = "top right";
                }
                // Left and top
                else if (spaceLeft >= containerWidth && spaceTop >= containerHeight) {
                    x = e.clientX - containerWidth - 10;
                    y = e.clientY - containerHeight - 10;
                    borderRadius = "16px 16px 16px 5px"; // Sharp bottom-right
                    container.style.transformOrigin = "bottom right";
                }
                // Ensure container stays within viewport
                x = Math.max(10, Math.min(x, window.innerWidth - containerWidth - 10));
                y = Math.max(10, Math.min(y, window.innerHeight - containerHeight - 10));
                container.style.top = `${y}px`;
                container.style.left = `${x}px`;
                container.style.borderRadius = borderRadius;
                container.style.visibility = "visible";
                img.src = target.src;
                img.onload = () => {
                    setTimeout(() => {
                        let palette = [];
                        try {
                            palette = colorThief.getPalette(img, 4);
                        } catch (error) {
                            console.error("خطأ في تحليل الصورة:", error);
                            palette = [];
                        }
                        colorCodesDiv.innerHTML = "";
                        palette.forEach(([r, g, b]) => {
                            const hex = rgbToHex(r, g, b);
                            addColorToDiv(hex, false);
                        });
                        updateColorPickerState();
                    }, 100);
                };
            } else {
                closeContainer();
            }
        }
        function closeContainer() {
            container.style.display = "none";
            colorCodesDiv.innerHTML = "";
        }
        function updateEventListeners() {
            if (enableRightClickCheckbox.checked) {
                document.addEventListener("contextmenu", handleContextMenu);
            } else {
                document.removeEventListener("contextmenu", handleContextMenu);
                closeContainer();
            }
        }
        updateEventListeners();
        enableRightClickCheckbox.addEventListener("change", () => {
            localStorage.setItem('enableRightClick', enableRightClickCheckbox.checked);
            updateEventListeners();
        });
        document.addEventListener("mousedown", (e) => {
            if (!container.contains(e.target) && e.target !== enableRightClickCheckbox && e.target !== colorPicker && !isDragging) {
                closeContainer();
            }
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && container.style.display === "flex") {
                closeContainer();
            }
        });
    }
});