export function formatSize(n: number) {
  const i = Math.min(4, Math.floor(Math.log(Math.max(n, 1)) / Math.log(1024)))
  return (n / 1024 ** i).toFixed(i ? 1 : 0) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][i]
}
