/**
 * Rules plugin — host half.
 *
 * Rules are stored as a small JSON array in a volatile configuration field, so
 * the browser can save them through the built-in settings Remote without
 * restarting this plugin. Every prompt assembly reads the current value and
 * contributes the enabled rules as one system-prompt section.
 */
import z from '@deepseek-ai/schemastery'

export const inject = ['systemPrompt']

/** Live rule storage. The field is volatile: writes update it in place. */
export const Config = z.object({
  rulesJson: z.string().default('[]').volatile(),
})

const INTRO = 'The following rules were configured by the user for this workspace. Follow them when relevant in your work. '
  + 'They do not override system, developer, or direct user instructions.'

function readRules(config) {
  try {
    const field = config.rulesJson
    const raw = field && typeof field.get === 'function' ? field.get() : field
    const parsed = JSON.parse(typeof raw === 'string' ? raw : '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function renderRules(config) {
  const rules = readRules(config).filter(rule => rule && rule.enabled !== false)
  if (rules.length === 0) return ''
  const sections = []
  for (const rule of rules) {
    const title = typeof rule.title === 'string' && rule.title.trim() ? rule.title.trim() : 'Rule'
    const content = typeof rule.content === 'string' ? rule.content.trim() : ''
    if (content.length === 0) continue
    sections.push(`## ${title}\n\n${content}`)
  }
  if (sections.length === 0) return ''
  return `${INTRO}\n\n${sections.join('\n\n')}`
}

export function apply(ctx, config) {
  const dispose = ctx.systemPrompt.section({
    name: 'user-rules',
    order: 250,
    text: () => renderRules(config),
  })
  ctx.effect(() => dispose, 'rules: system prompt section')

  // A settings write changes the rules mid-session; tell prompt owners to
  // rebuild any assembled prefix they may be caching.
  ctx.on('settings/document-updated', (ns) => {
    if (ns === 'rules') ctx.emit('system-prompt/change')
  }, 'rules: prompt invalidation')
}
