/** Строка, в которой меняющиеся цифры плавно прокручиваются, как на механическом счётчике. */
export class Roller {
  constructor(element, direction) {
    this.element = element;
    this.cells = []; // справа налево: разряды сохраняют место, когда число становится короче
    this.text = "";
    element.classList.add("roller", direction);
  }

  set(text) {
    if (text === this.text) return;
    this.text = text;
    this.element.setAttribute("aria-label", text);
    const chars = [...text].reverse();
    while (this.cells.length > chars.length) this.cells.pop().remove();
    chars.forEach((char, i) => {
      let cell = this.cells[i];
      if (!cell) {
        cell = document.createElement("span");
        cell.setAttribute("aria-hidden", "true");
        this.element.prepend(cell);
        this.cells.push(cell);
      }
      if (cell.dataset.char === char) return;
      const rolls = /\d/.test(char) && /\d/.test(cell.dataset.char ?? "");
      cell.dataset.char = char;
      const old = cell.lastElementChild, glyph = document.createElement("span");
      glyph.textContent = char;
      if (rolls) {
        old.className = "out";
        glyph.className = "in";
        cell.replaceChildren(old, glyph);
        old.addEventListener("animationend", () => old.remove());
      } else cell.replaceChildren(glyph);
    });
  }
}
