export function smoothChartLine(values: number[], x: (index: number) => number, y: (value: number) => number) {
  if (!values.length) return '';
  let path = `M${x(0)} ${y(values[0])}`;
  for (let index = 1; index < values.length; index++) {
    const left = x(index - 1);
    const right = x(index);
    const before = y(values[index - 1]);
    const after = y(values[index]);
    const middle = (left + right) / 2;
    path += before === after ? ` H${right}` : ` C${middle} ${before} ${middle} ${after} ${right} ${after}`;
  }
  return path;
}
