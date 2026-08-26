'use client';

import React, { useMemo } from 'react';
import katex from 'katex';

interface KaTeXRendererProps {
  content: string;
  className?: string;
}

export const KaTeXRenderer: React.FC<KaTeXRendererProps> = ({ content, className = '' }) => {
  const renderedHTML = useMemo(() => {
    if (!content) return '';

    let text = content;

    // 1. Handle Code Blocks ```text\n...```
    text = text.replace(/```([a-z]*)\n([\s\S]*?)```/g, (match, lang, code) => {
      const escaped = code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return `<pre class="my-3 p-3 bg-slate-900 text-emerald-400 font-mono text-sm rounded-xl overflow-x-auto shadow-inner"><code>${escaped}</code></pre>`;
    });

    // 2. Handle Display/Block Math: $$ ... $$ or \[ ... \]
    text = text.replace(/(\$\$|\\\[)([\s\S]*?)(\$\$|\\\])/g, (match, open, math) => {
      try {
        return katex.renderToString(math.trim(), {
          displayMode: true,
          throwOnError: false,
        });
      } catch (err) {
        return `<span class="text-rose-500 font-mono">[Formula Error: ${math}]</span>`;
      }
    });

    // 3. Handle Inline Math: $ ... $ or \( ... \) (careful with literal currency)
    // Match $...$ where it doesn't have spaces right after opening or before closing
    text = text.replace(/\$([^\$\n]+?)\$/g, (match, math) => {
      try {
        return katex.renderToString(math.trim(), {
          displayMode: false,
          throwOnError: false,
        });
      } catch (err) {
        return `<span class="text-rose-500 font-mono">[Formula Error: ${math}]</span>`;
      }
    });

    // 4. Handle simple line breaks
    text = text.replace(/\n/g, '<br />');

    return text;
  }, [content]);

  return (
    <div
      className={`katex-content leading-relaxed select-none ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHTML }}
    />
  );
};
