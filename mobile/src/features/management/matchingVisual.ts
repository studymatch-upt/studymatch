const circle = Math.PI * 2;

function point(angle: number, radius: number) {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

export function matchingOrbit(studentCount: number) {
  const count = Math.min(studentCount, 36);
  return Array.from({ length: count }, (_, index) => {
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    const start = point(angle, 38 + 62 * Math.sqrt((index + 0.5) / count));
    const pocket = point((index % 5) * circle / 5, 65);
    const offset = point(angle, 7 + index % 3 * 4);
    return { start, end: { x: pocket.x + offset.x, y: pocket.y + offset.y } };
  });
}

export function matchingCluster(memberCount: number) {
  return Array.from({ length: memberCount }, (_, index) =>
    point(circle * index / memberCount - Math.PI / 2, memberCount > 1 ? 13 : 0));
}
