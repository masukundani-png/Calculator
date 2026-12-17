import React from 'react';
import { MathTex } from './MathTex.tsx';

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches $$...$$, $...$, `code`, **bold**, *italic*
  const pattern = /(\$\$[^$]+\$\$|\$[^$\n]+\$|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith('$$') && token.endsWith('$$')) {
      nodes.push(
        <span key={key} className="block my-2 overflow-x-auto">
          <MathTex latex={token.slice(2, -2).trim()} displayMode />
        </span>,
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(<MathTex key={key} latex={token.slice(1, -1).trim()} className="mx-0.5" />);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="font-mono text-[0.88em] px-1.5 py-0.5 rounded bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

export function SafeMarkdown({ content }: { content: string }) {
  const blocks = content.replace(/\r\n/g, '\n').split(/\n{2,}/);

  return (
    <div className="space-y-2.5 text-[13.5px] leading-relaxed text-[#1D1D1F] dark:text-[#E5E5EA]">
      {blocks.map((block, bIdx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
          return (
            <div key={bIdx} className="py-1 overflow-x-auto">
              <MathTex latex={trimmed.slice(2, -2).trim()} displayMode />
            </div>
          );
        }

        if (trimmed.startsWith('```') && trimmed.endsWith('```')) {
          const inner = trimmed.replace(/^```[a-zA-Z]*\n?/, '').replace(/\n?```$/, '');
          return (
            <pre
              key={bIdx}
              className="font-mono text-xs p-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] overflow-x-auto whitespace-pre-wrap"
            >
              {inner}
            </pre>
          );
        }

        const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
          return (
            <h4 key={bIdx} className="font-semibold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] pt-1">
              {renderInline(headingMatch[2], `h-${bIdx}`)}
            </h4>
          );
        }

        const lines = trimmed.split('\n');
        const isBulletList = lines.every((l) => /^\s*[-*•]\s+/.test(l));
        if (isBulletList) {
          return (
            <ul key={bIdx} className="list-disc pl-5 space-y-1">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInline(line.replace(/^\s*[-*•]\s+/, ''), `ul-${bIdx}-${lIdx}`)}</li>
              ))}
            </ul>
          );
        }

        const isOrderedList = lines.every((l) => /^\s*\d+\.\s+/.test(l));
        if (isOrderedList) {
          return (
            <ol key={bIdx} className="list-decimal pl-5 space-y-1">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInline(line.replace(/^\s*\d+\.\s+/, ''), `ol-${bIdx}-${lIdx}`)}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={bIdx}>
            {lines.map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {renderInline(line, `p-${bIdx}-${lIdx}`)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
