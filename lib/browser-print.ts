const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#039;',
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

export function browserPrint(title: string, lines: string[], paper: 58 | 80 = 80) {
  const popup = window.open('', '_blank', 'width=440,height=720');
  if (!popup) return false;
  const content = lines.map(escapeHtml).join('\n');
  const bodyWidth = paper === 58 ? 45 : 69;
  const fontSize = 7;
  const columns = paper === 58 ? 30 : 46;
  const height = Math.max(30, Math.ceil((lines.reduce((n, line) => n + Math.max(1, Math.ceil(Array.from(line).length / columns)), 0) + 4) * 3.75 + 6));
  popup.document.write(`<html><head><title>${escapeHtml(title)}</title>
    <style>
      @page { size: ${paper}mm ${height}mm; margin: 0; }
      html, body { margin: 0; padding: 0; background: white; }
      body { width: ${paper}mm; box-sizing: border-box; padding: 2mm 1mm; font-family: Consolas, "Courier New", monospace; font-size: ${fontSize}pt; line-height: 3.75mm; }
      pre { font: inherit; width: ${bodyWidth}mm; max-width: 100%; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; word-break: normal; }
    </style>
    </head><body><pre>${content}</pre>
    <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500)}</script>
    </body></html>`);
  popup.document.close();
  return true;
}
