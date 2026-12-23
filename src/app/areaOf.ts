const TAB_NAMES: Record<string, string> = {
  '': 'Today',
  plan: 'Plan',
  food: 'Food',
  progress: 'Progress',
  me: 'Goals',
};

/** "Food", "Plan"… for the error message (tab of the first path segment). */
export function areaOf(pathname: string): string {
  return TAB_NAMES[pathname.split('/')[1] ?? ''] ?? 'this screen';
}
