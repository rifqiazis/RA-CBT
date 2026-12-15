import React from 'react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T, index: number) => React.ReactNode;
  hideOnMobileCard?: boolean;
}

export interface DataTableProps<T> {
  caption: string;
  columns: Array<DataTableColumn<T>>;
  rows: T[];
  rowKey: (row: T, index: number) => string;
  emptyState?: React.ReactNode;
  mobileCardTitle?: (row: T, index: number) => React.ReactNode;
}

/**
 * Accessible responsive DataTable:
 * - Semantic `<table>` with sticky `<thead>` inside a keyboard-scrollable `role="region"` wrapper on tablet/desktop.
 * - Compact stacked cards on mobile (< 768px) so 320px/375px/390px screens never suffer page-level horizontal overflow.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  emptyState,
  mobileCardTitle,
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <div>
      {/* Mobile compact cards (< md) */}
      <div className="space-y-3 md:hidden">
        {rows.map((row, idx) => (
          <article
            key={rowKey(row, idx)}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            {mobileCardTitle ? (
              <div className="mb-3 border-b border-slate-100 pb-2.5">
                {mobileCardTitle(row, idx)}
              </div>
            ) : null}
            <dl className="space-y-2 text-xs">
              {columns
                .filter((col) => !col.hideOnMobileCard)
                .map((col) => (
                  <div
                    key={col.key}
                    className="flex flex-wrap items-start justify-between gap-2"
                  >
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {col.header}
                    </dt>
                    <dd className="min-w-0 text-right font-medium text-slate-800">
                      {col.render(row, idx)}
                    </dd>
                  </div>
                ))}
            </dl>
          </article>
        ))}
      </div>

      {/* Tablet & Desktop semantic scrollable table (>= md) */}
      <div
        tabIndex={0}
        role="region"
        aria-label={caption}
        className="hidden max-w-full overflow-x-auto rounded-2xl border border-slate-200/90 bg-white md:block"
      >
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => (
              <tr
                key={rowKey(row, idx)}
                className="transition hover:bg-slate-50/80"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3.5 align-middle text-slate-700 ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                    }`}
                  >
                    {col.render(row, idx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
