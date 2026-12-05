const overlap = (a, aSpan, b, bSpan) => a < b + bSpan && b < a + aSpan;
const spanValid = (n) => Number.isInteger(n) && n >= 1 && n <= 100;

export function mapTable(table) {
  const cells = [];
  const errors = [];
  let firstRow = 0;
  for (const group of table.groups) {
    const grid = group.rows.map(() => []);
    group.rows.forEach((row, r) => {
      let column = 0;
      for (const cell of row) {
        while (grid[r][column]) column++;
        const rowSpan = cell.rowSpan ?? 1;
        const colSpan = cell.colSpan ?? 1;
        if (!spanValid(rowSpan) || !spanValid(colSpan) || r + rowSpan > grid.length) {
          errors.push(`${cell.id} 跨度超出行组或许可范围`);
          continue;
        }
        const placed = { ...cell, row: firstRow + r, column, rowSpan, colSpan, group: group.id };
        cells.push(placed);
        for (let y = r; y < r + rowSpan; y++) {
          for (let x = column; x < column + colSpan; x++) {
            if (grid[y][x]) errors.push(`${cell.id} 与 ${grid[y][x]} 占格重叠`);
            grid[y][x] = cell.id;
          }
        }
        column += colSpan;
      }
    });
    firstRow += group.rows.length;
  }
  const byId = new Map(cells.map((cell) => [cell.id, cell]));
  const headings = cells.filter((cell) => cell.scope);
  const mappings = new Map();
  for (const cell of cells) {
    if (cell.scope) continue;
    let ids = cell.headers;
    if (ids) {
      if (new Set(ids).size !== ids.length || ids.some((id) => !byId.get(id)?.scope)) {
        errors.push(`${cell.id} 的显式表头未知或重复`);
      }
    } else {
      const rowHeaders = headings.filter((h) => h.group === cell.group && h.column < cell.column &&
        (h.scope === 'rowgroup' ||
         (h.scope === 'row' && overlap(h.row, h.rowSpan, cell.row, cell.rowSpan))));
      const colHeaders = headings.filter((h) => h.scope === 'col' && h.row < cell.row &&
        overlap(h.column, h.colSpan, cell.column, cell.colSpan));
      ids = [...rowHeaders, ...colHeaders].map(({ id }) => id);
    }
    if (!ids.length) errors.push(`${cell.id} 缺少可读表头`);
    mappings.set(cell.id, {
      ...cell,
      headers: [...ids],
      labels: ids.map((id) => byId.get(id)?.text ?? id),
    });
  }
  return { cells: byId, mappings, errors };
}
