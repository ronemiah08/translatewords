export interface ExportStudyRow {
  term: string;
  translation: string;
  meta?: string;
  example?: string;
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(val: string): string {
  const safe = (val || '').replace(/"/g, '""');
  return `"${safe}"`;
}

export function downloadStudySheetCsv(title: string, rows: ExportStudyRow[]): void {
  const header = ['Word / Phrase', 'Translation / Meaning', 'Category / POS', 'Example'];
  const lines = [
    header.map(escapeCsvCell).join(','),
    ...rows.map((r) =>
      [r.term, r.translation, r.meta || '', r.example || ''].map(escapeCsvCell).join(',')
    ),
  ];
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(`${slug}-study-sheet.csv`, `\uFEFF${lines.join('\n')}`, 'text/csv;charset=utf-8');
}

export function downloadStudySheetMarkdown(title: string, rows: ExportStudyRow[]): void {
  const dateStr = new Date().toLocaleDateString();
  const lines: string[] = [
    `# ${title} — Aurora3D Study Sheet`,
    `Exported on ${dateStr} · Total items: ${rows.length}`,
    '',
    '| # | Word / Phrase | Meaning / Translation | Type | Example |',
    '| :-: | :--- | :--- | :--- | :--- |',
  ];
  rows.forEach((r, idx) => {
    const clean = (s?: string) => (s || '—').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    lines.push(
      `| ${idx + 1} | **${clean(r.term)}** | ${clean(r.translation)} | ${clean(r.meta)} | ${clean(r.example)} |`
    );
  });
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(`${slug}-study-sheet.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
}
