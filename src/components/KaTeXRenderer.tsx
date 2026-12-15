'use client';

import React, { useMemo } from 'react';
import katex from 'katex';

interface KaTeXRendererProps {
  content: string;
  className?: string;
}

export const KaTeXRenderer: React.FC<KaTeXRendererProps> = ({
  content,
  className = '',
}) => {
  const renderedHTML = useMemo(() => {
    if (!content) return '';

    let text = content;

    // 1. Code blocks ```lang\n...```
    text = text.replace(/```([a-z]*)\n([\s\S]*?)```/g, (_match, _lang, code) => {
      const escaped = String(code)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return `<pre class="my-3 max-w-full overflow-x-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-emerald-300 shadow-inner sm:text-sm"><code>${escaped}</code></pre>`;
    });

    // 2. Display / block math $$ ... $$ or \[ ... \]
    text = text.replace(/(\$\$|\\\[)([\s\S]*?)(\$\$|\\\])/g, (_match, _open, math) => {
      try {
        return katex.renderToString(String(math).trim(), {
          displayMode: true,
          throwOnError: false,
        });
      } catch {
        return `<span class="font-mono text-rose-500">[Formula Error: ${math}]</span>`;
      }
    });

    // 3. Inline math $ ... $
    text = text.replace(/\$([^$\n]+?)\$/g, (_match, math) => {
      try {
        return katex.renderToString(String(math).trim(), {
          displayMode: false,
          throwOnError: false,
        });
      } catch {
        return `<span class="font-mono text-rose-500">[Formula Error: ${math}]</span>`;
      }
    });

    // 4. Line breaks
    text = text.replace(/\n/g, '<br />');

    return text;
  }, [content]);

  return (
    <div
      className={`katex-content leading-relaxed ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHTML }}
    />
  );
};
