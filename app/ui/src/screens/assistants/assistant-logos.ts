import antigravity from '@/assets/brand/assistants/antigravity.svg'
import claude from '@/assets/brand/assistants/claude.svg'
import claudeCode from '@/assets/brand/assistants/claude-code.svg'
import codexDark from '@/assets/brand/assistants/codex-dark.svg'
import codexLight from '@/assets/brand/assistants/codex-light.svg'
import opencodeDark from '@/assets/brand/assistants/opencode-dark.svg'
import opencodeLight from '@/assets/brand/assistants/opencode-light.svg'

interface AssistantLogo {
  light: string
  dark: string
}

// Products without an entry here (VS Code, Cursor) keep the neutral app icon.
export const ASSISTANT_LOGOS: Record<string, AssistantLogo> = {
  'claude-desktop': { light: claude, dark: claude },
  'claude-code': { light: claudeCode, dark: claudeCode },
  codex: { light: codexLight, dark: codexDark },
  antigravity: { light: antigravity, dark: antigravity },
  opencode: { light: opencodeLight, dark: opencodeDark },
}
