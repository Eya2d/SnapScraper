const textareas = document.querySelectorAll(".auto-expand");

function adjustHeight(textarea) {
  // احصل على maxHeight من متغير CSS
  const maxHeight =
    parseInt(getComputedStyle(textarea).getPropertyValue("max-height")) || 300;

  textarea.style.height = "auto";
  const scrollHeight = textarea.scrollHeight;
  const newHeight = Math.min(scrollHeight, maxHeight);
  textarea.style.height = newHeight + "px";
  textarea.style.overflowY = scrollHeight > maxHeight ? "auto" : "hidden";
}

textareas.forEach((textarea) => {
  textarea.addEventListener("input", () => adjustHeight(textarea));
  window.addEventListener("load", () => adjustHeight(textarea));
});
