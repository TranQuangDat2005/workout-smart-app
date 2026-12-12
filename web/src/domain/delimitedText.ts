export function normalizeCsvLabel(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu,'')
    .toLowerCase().replace(/đ/gu,'d').replace(/[_\s]+/gu,' ').trim();
}

export function readCsvRecords(text: string, columns: ReadonlyArray<readonly string[]>, headerError: string) {
  const lines = text.replace(/^\uFEFF/u,'').split(/\r\n?|\n/u)
    .map((line,index)=>({line,number:index+1})).filter(({line})=>line.trim());
  if (!lines.length) throw new Error('Tệp CSV đang trống.');
  const [header,...records] = lines;
  if (records.length > 500) throw new Error('Tệp CSV chỉ được có tối đa 500 dòng bài tập.');
  const format = [',',';'].map(delimiter=>{
    const fields = parseDelimitedLine(header.line,delimiter).map(normalizeCsvLabel);
    const indexes = columns.map(aliases=>fields.findIndex(field=>aliases.includes(field)));
    return {delimiter, fields, indexes};
  }).find(({fields,indexes})=>fields.length===columns.length && indexes.every(index=>index>=0));
  if (!format) throw new Error(headerError);
  parseDelimitedLine(header.line,format.delimiter,true);
  if (!records.length) throw new Error('Tệp CSV chưa có dòng bài tập.');
  return {records, values(line: string) {
    const cells = parseDelimitedLine(line,format.delimiter,true);
    if (cells.length!==columns.length) throw new Error(`Dòng phải có đúng ${columns.length} cột.`);
    return format.indexes.map(index=>cells[index]);
  }};
}

export function parseDelimitedLine(line: string, delimiter: string, strict = false): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  let closed = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        if (strict && !quoted && (closed || current.trim())) throw new Error('Dấu ngoặc kép sai vị trí.');
        quoted = !quoted;
        closed = !quoted;
      }
    } else if (character === delimiter && !quoted) {
      cells.push(current.trim());
      current = '';
      closed = false;
    } else {
      if (strict && closed && character.trim()) throw new Error('Có ký tự sau dấu ngoặc kép đóng.');
      current += character;
    }
  }
  if (strict && quoted) throw new Error('Thiếu dấu ngoặc kép đóng.');
  cells.push(current.trim());
  return cells;
}
