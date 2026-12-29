// The line on the page as one path: along each row of steps, round each bend, to the Finish dot, then to where he stands.
export function layPath(steps, end, bend, home) {
  const tops = [...new Set(steps.map((s) => Math.round(s.top)))];
  const left = Math.min(...steps.map((s) => s.left)) - bend, right = Math.max(...steps.map((s) => s.right)) + bend;
  let road = `M${steps[0].left} ${tops[0]}`;
  tops.forEach((y, row) => {
    const goesRight = row % 2 === 0, x = goesRight ? right : left, inward = goesRight ? -bend : bend, below = tops[row + 1] ?? end.top;
    road += `L${x + inward} ${y}Q${x} ${y} ${x} ${y + bend}L${x} ${below - bend}Q${x} ${below} ${x + inward} ${below}`;
  });
  road += `L${end.right} ${end.top}`;
  return { road, whole: `${road}Q${end.right} ${home.y} ${home.x} ${home.y}` };
}
