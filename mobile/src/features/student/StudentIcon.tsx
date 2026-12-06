import { View } from 'react-native';

export type StudentIconName = 'home' | 'projects' | 'groups' | 'profile' | 'calendar' | 'arrow'
  | 'code' | 'strategy' | 'database' | 'design' | 'message' | 'coordination';
type Line = [number, number, number, number];
const paths: Record<StudentIconName, Line[]> = {
  home: [[3, 11, 12, 3], [12, 3, 21, 11], [6, 10, 6, 21], [6, 21, 18, 21], [18, 21, 18, 10], [10, 21, 10, 15], [10, 15, 14, 15], [14, 15, 14, 21]],
  projects: [[3, 7, 10, 7], [10, 7, 12, 10], [12, 10, 21, 10], [21, 10, 21, 20], [21, 20, 3, 20], [3, 20, 3, 7], [7, 7, 7, 4], [7, 4, 18, 4], [18, 4, 18, 7]],
  groups: [[3, 21, 4, 16], [4, 16, 9, 14], [9, 14, 14, 16], [14, 16, 15, 21], [16, 14, 20, 16], [20, 16, 21, 21]],
  profile: [[4, 21, 5, 17], [5, 17, 9, 14], [9, 14, 15, 14], [15, 14, 19, 17], [19, 17, 20, 21]],
  calendar: [[3, 6, 21, 6], [21, 6, 21, 21], [21, 21, 3, 21], [3, 21, 3, 6], [3, 11, 21, 11], [7, 3, 7, 8], [17, 3, 17, 8]],
  code: [[8, 6, 3, 12], [3, 12, 8, 18], [16, 6, 21, 12], [21, 12, 16, 18], [14, 4, 10, 20]],
  strategy: [[3, 19, 3, 5], [3, 19, 21, 19], [6, 15, 11, 10], [11, 10, 14, 13], [14, 13, 20, 6], [15, 6, 20, 6], [20, 6, 20, 11]],
  database: [[4, 5, 20, 5], [4, 5, 4, 19], [20, 5, 20, 19], [4, 19, 20, 19], [4, 10, 20, 10], [4, 15, 20, 15]],
  design: [[4, 16, 15, 5], [15, 5, 19, 9], [19, 9, 8, 20], [8, 20, 3, 21], [3, 21, 4, 16], [13, 7, 17, 11]],
  message: [[3, 5, 21, 5], [21, 5, 21, 16], [21, 16, 10, 16], [10, 16, 5, 21], [5, 21, 5, 16], [5, 16, 3, 16], [3, 16, 3, 5], [7, 10, 17, 10]],
  coordination: [[9, 3, 15, 3], [9, 8, 15, 8], [9, 3, 9, 8], [15, 3, 15, 8], [12, 8, 12, 13], [5, 13, 19, 13], [5, 13, 5, 19], [19, 13, 19, 19], [2, 19, 8, 19], [16, 19, 22, 19]],
  arrow: [[9, 5, 16, 12], [16, 12, 9, 19]],
};

// Small outline icons built from native views, with no additional dependency.
export function StudentIcon({ name, color, size = 24 }: { name: StudentIconName; color: string; size?: number }) {
  const scale = size / 24;
  const circles = name === 'profile' ? [[12, 7, 4]] : name === 'groups' ? [[9, 7, 3.5], [18, 8, 2.5]] : [];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      {paths[name].map(([x1, y1, x2, y2], i) => {
        const length = Math.hypot(x2 - x1, y2 - y1) * scale;
        return <View key={i} style={{ position: 'absolute', backgroundColor: color, height: 1.6 * scale, borderRadius: scale, width: length, left: (x1 + x2) / 2 * scale - length / 2, top: (y1 + y2) / 2 * scale - 0.8 * scale, transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }] }} />;
      })}
      {circles.map(([x, y, r], i) => <View key={`circle-${i}`} style={{ position: 'absolute', left: (x - r) * scale, top: (y - r) * scale, width: r * 2 * scale, height: r * 2 * scale, borderRadius: r * scale, borderWidth: 1.6 * scale, borderColor: color }} />)}
    </View>
  );
}
