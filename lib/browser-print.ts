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
  const bodyWidth = paper === 58 ? 52 : 74;
  const fontSize = paper === 58 ? 9.5 : 10.5;
  popup.document.write(`<html><head><title>${escapeHtml(title)}</title>
    <style>
      @page { size: ${paper}mm auto; margin: 0; }
      html, body { margin: 0; padding: 0; background: white; }
      body { width: ${paper}mm; box-sizing: border-box; padding: 3mm; font-family: Consolas, "Courier New", monospace; font-size: ${fontSize}px; line-height: 1.25; }
      pre { width: ${bodyWidth}mm; max-width: 100%; margin: 0; white-space: pre-wrap; overflow-wrap: break-word; word-break: normal; }
    </style>
    </head><body><pre>${content}</pre>
    <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500)}</script>
    </body></html>`);
  popup.document.close();
  return true;
}
