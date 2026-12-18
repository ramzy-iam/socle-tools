import { api } from './api/api'
import type { Translator } from './i18n/messages'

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

/** Opens the same report as an email to the support address, for someone without a GitHub account
 * (FEED-05). The subject and body carry the version, the system and the optional error code only. */
export async function openEmailReport(t: Translator['t'], error?: string): Promise<void> {
  const [version, system] = await Promise.all([api.app_version(), api.system_info()])
  const body = error
    ? t('report-email-body-error', { version, system, error })
    : t('report-email-body', { version, system })
  await api.open_email_report(t('report-email-subject', { version }), body)
}

/** Opens the prefilled report in the browser. The version and system come from Rust, never from
 * the user agent; the optional error code is the only extra. */
export async function openReport(error?: string): Promise<void> {
  const [version, system] = await Promise.all([api.app_version(), api.system_info()])
  await api.open_external(reportUrl({ version, system, error }))
}
