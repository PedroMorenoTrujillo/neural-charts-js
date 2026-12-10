export function csvCell(value:string):string {
  // Spreadsheet formulas stay inert while signed numbers keep their original value.
  const safe = /^[\s]*[=+@\-\t\r]/.test(value) && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)
    ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}
