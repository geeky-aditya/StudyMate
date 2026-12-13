import React from 'react';

interface MarkdownContentProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={keyIdx++} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={keyIdx++}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-800"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let orderedItems: string[] = [];
  let key = 0;

  const flushLists = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${key++}`} className="my-2.5 space-y-1.5 pl-5 list-disc text-slate-700">
          {listItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
      listItems = [];
    }
    if (orderedItems.length > 0) {
      blocks.push(
        <ol key={`ol-${key++}`} className="my-2.5 space-y-1.5 pl-5 list-decimal text-slate-700">
          {orderedItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
      orderedItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushLists();
      continue;
    }

    if (line.startsWith('### ')) {
      flushLists();
      blocks.push(
        <h4 key={`h4-${key++}`} className="mt-4 mb-1.5 text-base font-semibold text-slate-900">
          {renderInline(line.slice(4))}
        </h4>,
      );
      continue;
    }

    if (line.startsWith('## ')) {
      flushLists();
      blocks.push(
        <h3 key={`h3-${key++}`} className="mt-4 mb-2 text-lg font-semibold text-slate-900">
          {renderInline(line.slice(3))}
        </h3>,
      );
      continue;
    }

    if (line.startsWith('# ')) {
      flushLists();
      blocks.push(
        <h2 key={`h2-${key++}`} className="mt-4 mb-2 text-xl font-bold text-slate-900">
          {renderInline(line.slice(2))}
        </h2>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      if (orderedItems.length > 0) flushLists();
      listItems.push(line.replace(/^[-*]\s+/, ''));
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      if (listItems.length > 0) flushLists();
      orderedItems.push(line.replace(/^\d+\.\s+/, ''));
      continue;
    }

    flushLists();
    blocks.push(
      <p key={`p-${key++}`} className="my-2 leading-relaxed text-slate-700">
        {renderInline(line)}
      </p>,
    );
  }

  flushLists();

  return <div className="text-[15px]">{blocks}</div>;
}
