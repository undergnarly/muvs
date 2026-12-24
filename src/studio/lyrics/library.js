export const MAX_TEXT = 80000;
export const MAX_TITLE = 180;
export const fold = value => value.toLowerCase().normalize('NFC').replaceAll('ё','е')
    .replace(/[’‘]/g, "'").replace(/\s+/g,' ').trim();

export function excerpt(text, term = '') {
    const lines = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const found = term && lines.find(x => fold(x).includes(term));
    const line = found || lines.find(x => !/^\[.+\]$/.test(x)) || '';
    const start = found ? Math.max(0, fold(line).indexOf(term) - 22) : 0;
    return (start ? '…' : '') + line.slice(start, start + 150);
}

export function fromFile(name, raw) {
    const ext = name.split('.').pop().toLowerCase();
    if (!['md','txt','lrc','srt'].includes(ext)) throw Error('Нужен TXT, MD, LRC или SRT');
    let text = raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const title = name.replace(/\.[^.]+$/,'').trim();
    if (ext === 'lrc') text = text.replace(/^\[(?:ti|ar|al|au|by|length|offset|re|ve):[^\n]*\]\s*$/gim,'')
        .replace(/^(?:\[\d+:\d{2}(?:[.:]\d+)?\])+\s*/gm,'').trim();
    if (ext === 'srt') text = text.split(/\n[ \t]*\n/).map(block =>
        block.replace(/^(?:\d+\n)?\d{2}:\d{2}:\d{2}[,.]\d{3} --> [^\n]+\n/,'')
    ).join('\n').trim();
    if (!text.trim() || text.includes('\0')) throw Error('Нет читаемого текста');
    if (text.length > MAX_TEXT) throw Error('Больше 80 000 знаков');
    if (!title || title.length > MAX_TITLE) throw Error('Проверь имя файла');
    return {title,text};
}

export const identity = text => text.trim().replace(/\r\n?/g,'\n');
export async function inspectFiles(files, items) {
    const seen = new Set(items.map(item => identity(item.text)));
    const entries = [];
    for (const file of files) {
        try {
            if (file.size > 4 * MAX_TEXT + 3) throw Error('Слишком большой файл');
            const bytes = await file.arrayBuffer();
            let raw;
            try { raw = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
            catch { throw Error('Сохрани файл в UTF-8'); }
            const doc = fromFile(file.name, raw);
            const key = identity(doc.text);
            if (seen.has(key)) throw Error('Повтор текста');
            seen.add(key);
            entries.push({name:file.name,doc});
        } catch (err) {
            entries.push({name:file.name,error:err.message});
        }
    }
    return entries;
}
