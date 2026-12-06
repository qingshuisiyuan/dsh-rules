/**
 * Rules plugin — browser half.
 *
 * Registers a single "Rules" page in DSH Settings (settings.section slot). All
 * rules live in one Markdown document: each rule starts with a `## title` line
 * followed by its Markdown body. One Save writes the whole document at once.
 * Persistence uses the built-in settings Remote namespace of this plugin's
 * loader row (`rules`), so no private Host RPC is needed.
 */
window.__ModuleLoader__.load({
  id: '@local/rules',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useRef } = React
    const NS = 'rulesUi'
    const NAMESPACE = 'rules'

    const UI = {
      en: {
        nav: 'Rules',
        title: 'Rules',
        desc: 'Edit all your rules in one Markdown document. The assistant follows the enabled ones in every chat.',
        format: 'Format: each rule begins with a ## heading, followed by its Markdown content. Separate rules with a blank line. Existing rules keep their enabled state and id when the heading stays the same.',
        preview: 'Markdown preview',
        source: 'Markdown source',
        save: 'Save all',
        count: ' {n} rules',
        empty: 'No rules yet. Start with “## My rule” and write its content below.',
        loading: 'Loading rules…',
        retry: 'Retry',
        saveFailed: 'Could not save rules. Please retry.',
        refresh: 'Refresh',
        saved: 'Saved',
        hint: 'Enabled rules are added to the assistant’s instructions for every session and subagent.',
        unsaved: 'Unsaved changes will be lost. Refresh anyway?',
      },
      zh: {
        nav: '规则',
        title: '规则',
        desc: '在一个页面里用 Markdown 编辑全部规则。已启用的规则会在每次聊天中被助手遵循。',
        format: '格式：每条规则以 ## 标题开头，下面写 Markdown 内容，用空行分隔。标题不变时，已有规则的启用状态和 id 会保留。',
        preview: 'Markdown 预览',
        source: 'Markdown 源码',
        save: '保存全部',
        count: '共 {n} 条规则',
        empty: '还没有规则。先写一行“## 我的规则”，再在下面写规则内容。',
        loading: '正在加载规则…',
        retry: '重试',
        saveFailed: '保存失败，请重试。',
        refresh: '刷新',
        saved: '已保存',
        hint: '已启用的规则会加入每个会话和子代理的助手指令中。',
        unsaved: '未保存的修改将会丢失。确定刷新？',
      },
      'zh-TW': {
        nav: '規則', title: '規則',
        desc: '在一個頁面裡用 Markdown 編輯全部規則。已啟用的規則會在每次聊天中被助理遵循。',
        format: '格式：每條規則以 ## 標題開頭，下面寫 Markdown 內容，用空行分隔。標題不變時，已有規則的啟用狀態與 id 會保留。',
        preview: 'Markdown 預覽', source: 'Markdown 原始碼', save: '儲存全部',
        count: '共 {n} 條規則', empty: '還沒有規則。先寫一行「## 我的規則」，再在下面寫規則內容。',
        loading: '正在載入規則…', retry: '重試', saveFailed: '儲存失敗，請重試。',
        refresh: '重新整理', saved: '已儲存',
        hint: '已啟用的規則會加入每個工作階段與子代理的助理指令中。',
        unsaved: '未儲存的修改將會遺失。確定重新整理？',
      },
      ja: {
        nav: 'ルール', title: 'ルール',
        desc: '1 ページの Markdown ですべてのルールを編集します。有効なルールはすべてのチャットで遵守されます。',
        format: '形式：各ルールは 「## 見出し」 で始まり、その下に Markdown 本文を書きます。空行で区切ります。見出しが同じなら既存ルールの有効状態と id は保持されます。',
        preview: 'Markdown プレビュー', source: 'Markdown ソース', save: 'すべて保存',
        count: '{n} 件のルール', empty: 'ルールはまだありません。「## マイルール」 と書いて本文を追加してください。',
        loading: '読み込み中…', retry: '再試行', saveFailed: '保存できませんでした。再試行してください。',
        refresh: '更新', saved: '保存しました',
        hint: '有効なルールはすべてのセッションとサブエージェントの指示に追加されます。',
        unsaved: '未保存の変更は失われます。更新しますか？',
      },
    }

    // ---------------------------------------------------------------- markdown
    // A small self-contained Markdown renderer. It emits plain React elements,
    // so text is never interpreted as HTML and no Harness UI package is needed.
    function inline(text, prefix) {
      const nodes = []
      const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g
      let last = 0
      let match
      let n = 0
      while ((match = pattern.exec(text)) !== null) {
        if (match.index > last) nodes.push(text.slice(last, match.index))
        const token = match[0]
        const key = prefix + '-i' + (n++)
        if (token.startsWith('**')) nodes.push(h('strong', { key }, token.slice(2, -2)))
        else if (token.startsWith('`')) nodes.push(h('code', { key }, token.slice(1, -1)))
        else if (token.startsWith('[')) {
          const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
          const href = link[2]
          if (/^(https?:|mailto:)/i.test(href)) {
            nodes.push(h('a', { key, href, target: '_blank', rel: 'noopener noreferrer' }, link[1]))
          } else {
            nodes.push(h('span', { key }, link[1] + ' (' + href + ')'))
          }
        } else nodes.push(h('em', { key }, token.slice(1, -1)))
        last = match.index + token.length
      }
      if (last < text.length) nodes.push(text.slice(last))
      return nodes
    }

    function Markdown({ text }) {
      const lines = String(text || '').split(/\r?\n/)
      const blocks = []
      let i = 0
      let key = 0
      const heading = /^(#{1,6})\s+(.*)$/
      const bullet = /^[-*]\s+(.*)$/
      const numbered = /^\d+\.\s+(.*)$/
      const quote = /^>\s?(.*)$/
      while (i < lines.length) {
        const line = lines[i]
        if (/^```/.test(line.trim())) {
          const lang = line.trim().slice(3).trim()
          const code = []
          i += 1
          while (i < lines.length && !/^```/.test(lines[i].trim())) code.push(lines[i++])
          if (i < lines.length) i += 1
          blocks.push(h('pre', { key: key++ }, h('code', { 'data-lang': lang }, code.join('\n'))))
          continue
        }
        const hm = heading.exec(line)
        if (hm) {
          blocks.push(h('h' + hm[1].length, { key: key++ }, inline(hm[2], 'h' + key)))
          i += 1
          continue
        }
        const bm = bullet.exec(line)
        if (bm) {
          const items = []
          while (i < lines.length) {
            const m = bullet.exec(lines[i])
            if (!m) break
            items.push(h('li', { key: items.length }, inline(m[1], 'ul' + items.length)))
            i += 1
          }
          blocks.push(h('ul', { key: key++ }, items))
          continue
        }
        const nm = numbered.exec(line)
        if (nm) {
          const items = []
          while (i < lines.length) {
            const m = numbered.exec(lines[i])
            if (!m) break
            items.push(h('li', { key: items.length }, inline(m[1], 'ol' + items.length)))
            i += 1
          }
          blocks.push(h('ol', { key: key++ }, items))
          continue
        }
        const qm = quote.exec(line)
        if (qm) {
          const quoted = []
          while (i < lines.length) {
            const m = quote.exec(lines[i])
            if (!m) break
            quoted.push(m[1])
            i += 1
          }
          blocks.push(h('blockquote', { key: key++ }, inline(quoted.join(' '), 'q')))
          continue
        }
        if (line.trim() === '') { i += 1; continue }
        const para = [line.trim()]
        i += 1
        while (i < lines.length && lines[i].trim() !== ''
          && !heading.test(lines[i]) && !bullet.test(lines[i]) && !numbered.test(lines[i])
          && !quote.test(lines[i]) && !/^```/.test(lines[i].trim())) {
          para.push(lines[i].trim())
          i += 1
        }
        blocks.push(h('p', { key: key++ }, inline(para.join(' '), 'p')))
      }
      return h('div', { className: 'rls-md' }, blocks.length ? blocks : h('p', null, '—'))
    }

    // ------------------------------------------------------------ rule codec
    function serializeRules(rules) {
      if (!Array.isArray(rules) || rules.length === 0) return ''
      return rules.map(rule => {
        const title = typeof rule.title === 'string' && rule.title.trim() ? rule.title.trim() : 'Rule'
        const content = typeof rule.content === 'string' ? rule.content.trim() : ''
        return '## ' + title + '\n\n' + content
      }).join('\n\n')
    }

    function parseRules(text, previous) {
      const lines = String(text || '').split(/\r?\n/)
      const sections = []
      let current = null
      for (const line of lines) {
        const match = /^##\s+(.+?)\s*$/.exec(line)
        if (match) {
          if (current) sections.push(current)
          current = { title: match[1], lines: [] }
        } else if (current) {
          current.lines.push(line)
        }
      }
      if (current) sections.push(current)
      const old = Array.isArray(previous) ? previous : []
      return sections.map(section => {
        const prior = old.find(rule => rule && rule.title === section.title)
        return {
          id: (prior && prior.id) || 'rule-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
          title: section.title,
          content: section.lines.join('\n').trim(),
          enabled: prior ? prior.enabled !== false : true,
        }
      })
    }

    // ------------------------------------------------------------------- styles
    const CSS = `
.rls-root{color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.55;display:flex;flex-direction:column;gap:14px;max-width:100%}
.rls-head{display:flex;align-items:flex-start;gap:12px;justify-content:space-between}
.rls-title-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.rls-title{font-size:16px;font-weight:600;margin:0}
.rls-count{font-size:11px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:1px 8px;white-space:nowrap}
.rls-desc{margin:6px 0 0;color:var(--dsw-alias-label-secondary)}
.rls-actions{display:flex;gap:8px;align-items:center;flex:none}
.rls-note{margin:0;padding:8px 10px;border-radius:6px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}
.rls-btn{font:inherit;font-size:12px;line-height:20px;padding:4px 12px;border-radius:6px;cursor:pointer;white-space:nowrap;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.rls-btn:hover{border-color:var(--dsw-alias-brand-primary)}
.rls-btn:disabled{opacity:.5;cursor:default}
.rls-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);font-weight:600}
.rls-hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.rls-card{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);border-radius:10px;overflow:hidden}
.rls-saved{font-size:12px;color:var(--dsw-alias-state-success-primary)}
.rls-status{padding:24px;text-align:center;color:var(--dsw-alias-label-secondary)}
.rls-md{overflow-wrap:anywhere}
.rls-md>*:first-child{margin-top:0}
.rls-md>*:last-child{margin-bottom:0}
.rls-md h1,.rls-md h2,.rls-md h3,.rls-md h4,.rls-md h5,.rls-md h6{line-height:1.35;margin:14px 0 6px;font-weight:600}
.rls-md h1{font-size:1.3em}.rls-md h2{font-size:1.15em}.rls-md h3{font-size:1.05em}
.rls-md p{margin:6px 0}
.rls-md ul,.rls-md ol{margin:6px 0;padding-inline-start:22px}
.rls-md li{margin:2px 0}
.rls-md code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.92em;padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-2)}
.rls-md pre{margin:8px 0;padding:10px 12px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);overflow:auto}
.rls-md pre code{padding:0;background:transparent}
.rls-md blockquote{margin:8px 0;padding:2px 10px;border-inline-start:3px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}
.rls-md a{color:var(--dsw-alias-brand-primary)}
.rls-editor{padding:12px 14px}
.rls-tabs{display:flex;gap:4px;margin-bottom:8px}
.rls-tab{font:inherit;font-size:12px;padding:3px 10px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.rls-tab.active{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary)}
.rls-textarea{font:inherit;font-size:13px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:10px 12px;width:100%;box-sizing:border-box;min-height:45vh;resize:vertical;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;line-height:1.6;tab-size:2}
.rls-textarea:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
.rls-preview{min-height:45vh;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);overflow:auto}
.rls-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px}
.rls-footer-actions{display:flex;gap:8px}
.rls-error{color:var(--dsw-alias-state-error-primary);font-size:12px;margin:6px 0}
`

    // ---------------------------------------------------------------- component
    function RulesSection() {
      const [draft, setDraft] = useState('')
      const [rules, setRules] = useState([])
      const [status, setStatus] = useState('loading')
      const [error, setError] = useState('')
      const [tab, setTab] = useState('source')
      const [busy, setBusy] = useState(false)
      const [saved, setSaved] = useState(false)
      const mounted = useRef(true)
      const revisionRef = useRef(undefined)
      const writeTail = useRef(Promise.resolve())

      useEffect(() => {
        mounted.current = true
        return () => { mounted.current = false }
      }, [])

      useEffect(() => {
        if (!saved) return
        const timer = window.setTimeout(() => { if (mounted.current) setSaved(false) }, 2000)
        return () => window.clearTimeout(timer)
      }, [saved])

      const tr = useCallback((key, params) => {
        const locale = ctxRef && ctxRef.get('locale')
        try {
          const value = locale && locale.bind(NS) ? locale.bind(NS)(key, params) : undefined
          if (typeof value === 'string' && value.length > 0 && value !== key) return value
        } catch (_) { /* fall through */ }
        const id = (() => { try { return locale && locale.getLocale && locale.getLocale().id } catch (_) { return undefined } })()
        const dict = (id && UI[id]) || UI.en
        let text = dict[key] || UI.en[key] || key
        if (params) text = text.replace(/\{(\w+)\}/g, (m, name) => name in params ? String(params[name]) : m)
        return text
      }, [])

      const load = useCallback(async (force) => {
        if (!force && draft !== serializeRules(rules)) {
          if (!window.confirm(tr('unsaved'))) return
        }
        setStatus('loading')
        setError('')
        try {
          const remote = ctxRef && ctxRef.get('remote')
          if (!remote || !remote.settings) throw new Error('settings remote unavailable')
          const response = await remote.settings.describe()
          if (!response.ok) throw new Error(response.error && response.error.message)
          const namespaces = (response.value && response.value.namespaces) || []
          const view = namespaces.find(item => item && item.ns === NAMESPACE)
          let parsed = []
          try {
            const raw = view && view.value && view.value.rulesJson
            parsed = JSON.parse(typeof raw === 'string' ? raw : '[]')
          } catch (_) { parsed = [] }
          if (!mounted.current) return
          const next = Array.isArray(parsed) ? parsed : []
          setRules(next)
          setDraft(serializeRules(next))
          revisionRef.current = view ? view.revision : undefined
          setSaved(false)
          setStatus('ready')
        } catch (e) {
          if (!mounted.current) return
          setError(e instanceof Error ? e.message : String(e))
          setStatus('error')
        }
      }, [draft, rules, tr])

      useEffect(() => { void load(true) }, [])

      const persist = useCallback(() => {
        const next = parseRules(draft, rules)
        setError('')
        setSaved(false)
        const task = writeTail.current.catch(() => {}).then(async () => {
          setBusy(true)
          try {
            const remote = ctxRef && ctxRef.get('remote')
            if (!remote || !remote.settings) throw new Error('settings remote unavailable')
            const response = await remote.settings.mutate(
              NAMESPACE,
              [{ op: 'set', path: ['rulesJson'], value: JSON.stringify(next) }],
              revisionRef.current,
            )
            if (!response.ok) throw new Error(response.error && response.error.message)
            const nextRevision = response.value && typeof response.value.revision === 'number'
              ? response.value.revision
              : revisionRef.current
            revisionRef.current = nextRevision
            if (mounted.current) {
              setRules(next)
              setDraft(serializeRules(next))
              setSaved(true)
            }
            return true
          } catch (e) {
            if (mounted.current) setError(tr('saveFailed') + (e instanceof Error ? ' (' + e.message + ')' : ''))
            return false
          } finally {
            if (mounted.current) setBusy(false)
          }
        })
        writeTail.current = task.catch(() => {})
        return task
      }, [draft, rules, tr])

      const dirty = draft !== serializeRules(rules)

      return h('div', { className: 'rls-root' },
        h('style', null, CSS),
        h('div', { className: 'rls-head' },
          h('div', null,
            h('div', { className: 'rls-title-row' },
              h('h2', { className: 'rls-title' }, tr('title')),
              status === 'ready' ? h('span', { className: 'rls-count' }, tr('count', { n: rules.length })) : null,
            ),
            h('p', { className: 'rls-desc' }, tr('desc')),
          ),
          h('div', { className: 'rls-actions' },
            saved ? h('span', { className: 'rls-saved' }, tr('saved')) : null,
            h('button', {
              type: 'button', className: 'rls-btn', disabled: busy || status === 'loading',
              onClick: () => void load(false),
            }, tr('refresh')),
            h('button', {
              type: 'button', className: 'rls-btn rls-primary', disabled: busy || status !== 'ready' || !dirty,
              onClick: () => void persist(),
            }, tr('save')),
          ),
        ),
        h('div', { className: 'rls-note' }, tr('format')),
        h('p', { className: 'rls-hint' }, tr('hint')),
        error ? h('div', { className: 'rls-error', role: 'alert', style: { display: 'flex', alignItems: 'center', gap: 8 } },
          error, h('button', { type: 'button', className: 'rls-btn', onClick: () => void load(true) }, tr('retry')),
        ) : null,
        h('div', { className: 'rls-card' },
          status === 'loading'
            ? h('div', { className: 'rls-status' }, tr('loading'))
            : h('div', { className: 'rls-editor' },
              h('div', { className: 'rls-tabs' },
                h('button', { type: 'button', className: 'rls-tab' + (tab === 'source' ? ' active' : ''), onClick: () => setTab('source') }, tr('source')),
                h('button', { type: 'button', className: 'rls-tab' + (tab === 'preview' ? ' active' : ''), onClick: () => setTab('preview') }, tr('preview')),
              ),
              tab === 'source'
                ? h('textarea', {
                  className: 'rls-textarea', value: draft, spellCheck: false,
                  placeholder: '',
                  onChange: (e) => setDraft(e.target.value),
                })
                : h('div', { className: 'rls-preview' },
                  draft.trim()
                    ? h(Markdown, { text: draft })
                    : h('div', { className: 'rls-status' }, tr('empty')),
                ),
              h('div', { className: 'rls-footer' },
                h('span', { className: 'rls-hint' }, dirty ? '●' : ''),
                h('div', { className: 'rls-footer-actions' },
                  h('button', {
                    type: 'button', className: 'rls-btn rls-primary', disabled: busy || !dirty,
                    onClick: () => void persist(),
                  }, tr('save')),
                ),
              ),
            ),
        ),
      )
    }

    let ctxRef
    return {
      inject: ['slots', 'locale', 'remote', 'remote.settings'],
      apply(ctx) {
        ctxRef = ctx
        ctx.effect(() => ctx.locale.register(NS, UI), NS + ': dictionaries')
        const t = (key, params) => {
          try {
            const value = ctx.locale.bind(NS)(key, params)
            return typeof value === 'string' && value ? value : (UI.en[key] || key)
          } catch (_) { return UI.en[key] || key }
        }
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'rules',
          order: 42,
          locale: NS,
          label: () => t('nav'),
          inject: () => ({ t }),
        }, () => h(RulesSection)))
      },
    }
  },
})
