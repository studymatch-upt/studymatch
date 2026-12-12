const circle = Math.PI * 2;

function point(angle: number, radius: number) {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

export function matchingOrbit(studentCount: number) {
  const count = Math.max(0, Math.floor(studentCount));
  return Array.from({ length: count }, (_, index) => {
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    const radius = 36 + 62 * Math.sqrt((index + 0.5) / count);
    return { start: point(angle, radius), end: point(angle, radius * 0.63) };
  });
}

export function matchingCluster(memberCount: number) {
  return Array.from({ length: memberCount }, (_, index) =>
    point(circle * index / memberCount - Math.PI / 2, memberCount > 1 ? 15 : 0));
}
