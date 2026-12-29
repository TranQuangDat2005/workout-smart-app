import Markdown from 'markdown-to-jsx';
import { memo, type ReactNode } from 'react';

const options = {
  forceBlock: true,
  disableParsingRawHTML: true,
  disableAutoLink: true,
  overrides: {
    img: ({ alt }: { alt?: string }) => <span>{alt}</span>,
    a: ({ children }: { children: ReactNode }) => <span>{children}</span>,
    input: () => null,
    table: ({ children }: { children: ReactNode }) => (
      <div className="chat-table">
        <table>{children}</table>
      </div>
    ),
  },
};

// Some providers escape Markdown punctuation twice. Leave literal code intact.
function normalizeMarkdown(text: string) {
  let fence = '';
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
      if (marker) {
        if (!fence) fence = marker;
        else if (marker.startsWith(fence)) fence = '';
        return line;
      }
      if (fence) return line;
      return line
        .split(/(`+[^`]*`+)/)
        .map((part, i) => {
          if (i % 2) return part;
          return part
            .replace(/^([ \t]*\d+)\\\.(?=\s)/, '$1.')
            .replace(/^([ \t]*)\\([*+-])(?=\s)/, '$1$2')
            .replace(/\\\*\\\*([^\n]+?)\\\*\\\*/g, '**$1**');
        })
        .join('');
    })
    .join('\n');
}

export default memo(function AssistantMarkdown({ text }: { text: string }) {
  return (
    <div className="chat-markdown">
      <Markdown options={options}>{normalizeMarkdown(text)}</Markdown>
    </div>
  );
});
