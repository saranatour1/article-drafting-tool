import type { Editor } from "@tiptap/core";
import { CodeBlock } from "@tiptap/extension-code-block";
import type { NodeType } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { codeFence } from "@/lib/text";

/** Enter after a ``` typed on the block's last line closes the block, as in Markdown, instead of keeping the backticks as code. */
function closeOnFence(editor: Editor, type: NodeType) {
  const { $from, empty } = editor.state.selection;
  if (!empty || $from.parent.type !== type || $from.parentOffset !== $from.parent.content.size) return false;
  const text = $from.parent.textContent;
  const line = text.slice(text.lastIndexOf("\n") + 1);
  if (!/^\s*(`{3,}|~{3,})\s*$/.test(line)) return false;
  const from = $from.pos - line.length - (line.length < text.length ? 1 : 0); // and the line break before it
  return editor
    .chain()
    .command(({ tr }) => {
      tr.delete(from, $from.pos);
      return true;
    })
    .exitCode()
    .run();
}

/**
 * StarterKit's code block, made safe for Markdown: its fence always outlasts
 * the backticks inside it, a typed closing ``` ends the block, and pasted
 * Markdown with a fenced block arrives as a code block instead of backticks.
 */
export const MarkdownCodeBlock = CodeBlock.extend({
  renderMarkdown: (node, h) => {
    const code = node.content ? h.renderChildren(node.content) : "";
    const fence = codeFence(code);
    return `${fence}${node.attrs?.language ?? ""}\n${code}\n${fence}`;
  },

  addKeyboardShortcuts() {
    const parent = this.parent?.() ?? {};
    return {
      ...parent,
      Enter: (props) => closeOnFence(props.editor, this.type) || (parent.Enter?.(props) ?? false),
    };
  },

  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        key: new PluginKey("markdownCodePaste"),
        props: {
          // Plain text only: copies from web pages and docs carry HTML, which already pastes as rich text.
          handlePaste: (_view, event) => {
            const data = event.clipboardData;
            const text = data?.getData("text/plain") ?? "";
            if (!data || data.getData("text/html") || this.editor.isActive(this.name)) return false;
            if (!/^ {0,3}(`{3,}|~{3,})/m.test(text)) return false;
            return this.editor.commands.insertContent(text.replace(/\r\n?/g, "\n"), { contentType: "markdown" });
          },
        },
      }),
    ];
  },
});
