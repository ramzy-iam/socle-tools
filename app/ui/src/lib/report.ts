import { api } from './api/api'

/** The repository the app links to for source code and reports (FEED-04). */
export const REPOSITORY_URL = 'https://github.com/ramzy-iam/socle-tools'

/** The download page a Linux install that cannot update itself opens (UPD-07). */
export const RELEASES_URL = `${REPOSITORY_URL}/releases/latest`

/** The URL of a new issue from the bug report template, prefilled with the version, the system
 * and, from an error, its code. It never carries a file name, a path or any file content. */
export function reportUrl(options: { version: string; system: string; error?: string }): string {
  const params: [string, string][] = [
    ['template', 'bug_report.yml'],
    ['version', options.version],
    ['system', options.system],
  ]
  if (options.error) {
    params.push(['error', options.error])
  }
  const query = params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')
  return `${REPOSITORY_URL}/issues/new?${query}`
}

/** Opens the prefilled report in the browser. The version and system come from Rust, never from
 * the user agent; the optional error code is the only extra. */
export async function openReport(error?: string): Promise<void> {
  const [version, system] = await Promise.all([api.app_version(), api.system_info()])
  await api.open_external(reportUrl({ version, system, error }))
}
