/** biome-ignore-all lint/a11y/noStaticElementInteractions: <fuck off> */
import { useRef } from "react";

const inlineMarkdown = ["***", "**", "*", "`"];
const pattern = new RegExp(
  inlineMarkdown.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
  "g",
);

function App() {
  const editorRef = useRef<HTMLDivElement>(null);

  const isHiddenSyntaxText = (node: Node) => {
    if (node.nodeType !== Node.TEXT_NODE) return false;
    return !!node.parentElement?.closest("[data-md-syntax='true']");
  };

  const countVisibleText = (root: Node) => {
    let len = 0;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null = walk.nextNode();
    while (node) {
      if (!isHiddenSyntaxText(node)) {
        len += node.textContent?.length || 0;
      }
      node = walk.nextNode();
    }
    return len;
  };

  // helpers for caret offset calculation/restoration
  const getCaretOffset = (el: HTMLElement): number => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return 0;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.startContainer)) return 0;
    const pre = range.cloneRange();
    pre.selectNodeContents(el);
    pre.setEnd(range.startContainer, range.startOffset);
    const fragment = pre.cloneContents();
    return countVisibleText(fragment);
  };

  // helper for storing caret offsett
  const setCaretOffset = (el: HTMLElement, offset: number) => {
    const range = document.createRange();
    let cur = 0;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n: Node | null = walk.nextNode();
    let lastVisible: Node | null = null;

    while (n) {
      if (!isHiddenSyntaxText(n)) {
        lastVisible = n;
        const l = n.textContent?.length || 0;
        if (cur + l >= offset) {
          range.setStart(n, offset - cur);
          range.collapse(true);
          break;
        }
        cur += l;
      }
      n = walk.nextNode();
    }

    if (!n) {
      if (lastVisible) {
        range.setStart(lastVisible, lastVisible.textContent?.length || 0);
      } else {
        range.setStart(el, el.childNodes.length);
      }
      range.collapse(true);
    }

    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  };

  // helper to create a range from character offsets
  const setSelectionRange = (el: HTMLElement, start: number, end: number) => {
    const range = document.createRange();
    let cur = 0;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n: Node | null = walk.nextNode();
    let startSet = false;
    let endSet = false;

    while (n) {
      const l = n.textContent?.length || 0;
      if (!startSet && cur + l >= start) {
        range.setStart(n, start - cur);
        startSet = true;
      }
      if (!endSet && cur + l >= end) {
        range.setEnd(n, end - cur);
        endSet = true;
        break;
      }
      cur += l;
      n = walk.nextNode();
    }

    return range;
  };

  // reset formatting by replacing all children with a single text node
  const removeFormatting = () => {
    const el = editorRef.current;
    if (!el) return;
    const text = el.textContent || "";
    el.replaceChildren(document.createTextNode(text));
  };

  const hideSyntax = (parent: HTMLElement, token: string) => {
    const wrap = (node: Node, start: number, end: number) => {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      const span = document.createElement("span");
      span.dataset.mdSyntax = "true";
      span.style.display = "none";
      range.surroundContents(span);
    };

    const textNode = parent.firstChild!;
    // wrap closing first so we don't invalidate the opening offset
    wrap(
      textNode,
      textNode.textContent!.length - token.length,
      textNode.textContent!.length,
    );
    // wrap opening
    wrap(textNode, 0, token.length);
  };

  const checkInline = () => {
    const el = editorRef.current;
    if (!el) return;
    const caret = getCaretOffset(el);
    removeFormatting();

    const text = el.textContent || "";
    const matches = [...text.matchAll(pattern)].map((m) => ({
      token: m[0],
      index: m.index || 0,
    }));

    let openToken = "";
    let openIndex = 0;

    for (const { token, index } of matches) {
      if (!openToken) {
        openToken = token;
        openIndex = index;
        continue;
      }

      if (token === openToken) {
        const range = setSelectionRange(el, openIndex, index + token.length);
        const tag = token.startsWith("***")
          ? "strong"
          : token.startsWith("**")
            ? "strong"
            : token.startsWith("*")
              ? "em"
              : "code";

        const wrapper = document.createElement(tag);
        range.surroundContents(wrapper);
        hideSyntax(wrapper, token);

        openToken = ""; // reset pair
      }
    }

    setCaretOffset(el, caret);
  };

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-start bg-background p-12 text-foreground">
      <div
        className="relative min-h-56 w-full max-w-xl cursor-text whitespace-pre-wrap break-all rounded-md border p-2 font-mono shadow-xl"
        contentEditable
        ref={editorRef}
        onInput={() => {
          checkInline();
        }}
      />
    </div>
  );
}

export default App;
