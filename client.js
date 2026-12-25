window.__ModuleLoader__.load({
  id: 'dsh-siyuan-mcp',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Row id doubles as the settings namespace. */
    const NAMESPACE = 'siyuan'
    /** Bundle-level configuration is keyed by the bundle package name. */
    const BUNDLE_KEY = 'dsh-siyuan-mcp'
    /** Endpoint handled by the host settings route. */
    const METHOD = 'dsh-siyuan-mcp/settings'
    const DEFAULT_ALLOWLIST = '192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12'

    const text = {
      serverTitle: '思源服务器',
      schemeLabel: '协议',
      hostLabel: 'IP / 主机名',
      hostPlaceholder: '172.20.58.35',
      portLabel: '端口',
      portPlaceholder: '6806',
      allowlistTitle: 'HTTP 白名单',
      allowlistHint: '逗号或换行分隔的 IP、CIDR 网段或主机名。HTTP 只允许回环地址和白名单中的主机；HTTPS 不受此限制。',
      keyTitle: '思源 API Token',
      keyHint: 'Token 只保存在 DSH 凭据库，不写入插件配置。在思源「设置 - 鉴权」中获取；已保存的值不回显，留空保持不变。',
      keyPlaceholder: 'Token',
      savedTokenPlaceholder: '已配置，留空保持不变',
      tokenSaved: '已配置 Token（仅存于凭据库）',
      tokenMissing: '尚未配置 Token',
      tokenLoading: '读取 Token 状态中…',
      agentsTitle: '插件使用约定（AGENTS.md）',
      agentsHint: '填写后作为系统提示注入，可直接影响笔记的生成风格（分节结构、排版格式、命名习惯），也能约束模型使用思源工具的行为；留空不生效。',
      guideTitle: '内置思源笔记',
      guideHint: '注入系统提示的思源使用规范。精简版只保留影响文档结构与排版的规则；完整版含工具用法。开关关闭时两者都不注入。',
      guideBrief: '精简版',
      guideFull: '完整版',
      agentsPlaceholder: '例如：\n- 笔记按「准备工作 / Step N / 常见问题 / 参考」四段组织，正文顶层用 ## 分节\n- 代码块必须标注语言，命令挂在列表项下\n- 新建文档统一放在「其他」笔记本下',
      forbidTitle: '完全禁止删除',
      forbidOn: '已开启：所有删除类操作直接拒绝',
      forbidOff: '已关闭：删除前会拦截一次，需要你在对话里确认',
      save: '保存',
      saving: '保存中…',
      test: '测试连接',
      testing: '测试中…',
      saved: '已保存',
      tested: '连接成功',
      refused: '保存被拒绝，请刷新后重试',
      badPort: '端口需要 1–65535 之间的整数',
      unavailable: '此配置当前不可写',
      tokenUnavailable: '当前环境不能修改凭据',
      loading: '读取中…',
      summaryHard: '删除保护：完全禁止',
      summaryAsk: '删除保护：需确认',
    }

    const styles = {
      page: { display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '560px' },
      block: { display: 'flex', flexDirection: 'column', gap: '6px' },
      title: { fontSize: '13px', fontWeight: 600, color: 'inherit', margin: 0 },
      hint: { fontSize: '12px', opacity: 0.7, lineHeight: 1.5, margin: 0 },
      rowInline: { display: 'flex', alignItems: 'center', gap: '10px' },
      fieldRow: { display: 'flex', alignItems: 'flex-end', gap: '10px' },
      field: { display: 'flex', flexDirection: 'column', gap: '4px' },
      label: { fontSize: '12px', opacity: 0.8 },
      input: {
        font: 'inherit', fontSize: '13px', color: 'inherit', background: 'transparent',
        border: '1px solid rgba(127, 127, 127, 0.4)', borderRadius: '7px',
        padding: '6px 9px', outline: 'none', width: '100%', boxSizing: 'border-box',
      },
      button: {
        font: 'inherit', fontSize: '12px', color: 'inherit', background: 'transparent',
        border: '1px solid rgba(127, 127, 127, 0.4)', borderRadius: '7px',
        padding: '6px 14px', cursor: 'pointer',
      },
      primaryButton: {
        font: 'inherit', fontSize: '12px', color: 'inherit', background: 'rgba(47, 143, 78, 0.14)',
        border: '1px solid #2f8f4e', borderRadius: '7px',
        padding: '6px 14px', cursor: 'pointer',
      },
      pill: (active) => ({
        font: 'inherit', fontSize: '12px', color: 'inherit', cursor: 'pointer',
        padding: '5px 14px', borderRadius: '999px',
        border: `1px solid ${active ? '#2f8f4e' : 'rgba(127, 127, 127, 0.4)'}`,
        background: active ? 'rgba(47, 143, 78, 0.14)' : 'transparent',
      }),
      textarea: {
        font: 'inherit', fontSize: '13px', color: 'inherit', background: 'transparent',
        border: '1px solid rgba(127, 127, 127, 0.4)', borderRadius: '7px',
        padding: '8px 9px', outline: 'none', width: '100%', boxSizing: 'border-box',
        minHeight: '120px', resize: 'vertical', lineHeight: 1.5,
      },
      allowlist: {
        font: 'inherit', fontSize: '13px', color: 'inherit', background: 'transparent',
        border: '1px solid rgba(127, 127, 127, 0.4)', borderRadius: '7px',
        padding: '8px 9px', outline: 'none', width: '100%', boxSizing: 'border-box',
        minHeight: '64px', resize: 'vertical', lineHeight: 1.5,
      },
      note: { fontSize: '12px', opacity: 0.75, minHeight: '16px', margin: 0 },
      alert: { fontSize: '12px', color: '#b6413a', margin: 0, whiteSpace: 'pre-wrap' },
      success: { fontSize: '12px', color: '#2f8f4e', margin: 0, whiteSpace: 'pre-wrap' },
      switch: (on, tone = '#b6413a') => ({
        width: '38px', height: '22px', borderRadius: '11px', border: 'none', padding: '2px',
        cursor: 'pointer', background: on ? tone : 'rgba(127, 127, 127, 0.45)',
        display: 'flex', alignItems: 'center', justifyContent: on ? 'flex-end' : 'flex-start',
      }),
      knob: { width: '18px', height: '18px', borderRadius: '50%', background: '#fff' },
    }

    /** Subscribe to one configuration form's snapshot. */
    function useSnapshot(form) {
      const subscribe = React.useCallback((listener) => form.subscribe(listener), [form])
      const snapshot = React.useCallback(() => form.getSnapshot(), [form])
      return React.useSyncExternalStore(subscribe, snapshot)
    }

    function errorText(error) {
      return String(error?.message ?? error)
    }

    function Summary({ form }) {
      const snapshot = useSnapshot(form)
      return h('span', null, snapshot.value?.forbidDelete === true ? text.summaryHard : text.summaryAsk)
    }

    function Settings({ form, call }) {
      const snapshot = useSnapshot(form)
      const [draft, setDraft] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [feedback, setFeedback] = React.useState(null)
      const [tokenConfigured, setTokenConfigured] = React.useState(false)
      const [tokenWritable, setTokenWritable] = React.useState(true)
      const [tokenLoading, setTokenLoading] = React.useState(true)

      React.useEffect(() => {
        const controller = new AbortController()
        let active = true
        call('read', {}, controller.signal).then((value) => {
          if (!active) return
          setTokenConfigured(value?.tokenConfigured === true)
          setTokenWritable(value?.tokenWritable !== false)
          setTokenLoading(false)
        }).catch((error) => {
          if (!active) return
          setTokenLoading(false)
          setFeedback({ error: true, text: errorText(error) })
        })
        return () => {
          active = false
          controller.abort()
        }
      }, [call])

      if (snapshot.status === 'loading') {
        return h('p', { style: styles.hint }, text.loading)
      }

      const value = snapshot.value ?? {}
      const baseHost = typeof value.host === 'string' ? value.host : ''
      const basePort = value.port === undefined ? '' : String(value.port)
      const baseScheme = value.scheme === 'https' ? 'https' : 'http'
      const baseAllowlist = typeof value.httpAllowlist === 'string' ? value.httpAllowlist : DEFAULT_ALLOWLIST
      const baseAgents = typeof value.agentsMd === 'string' ? value.agentsMd : ''

      const host = draft?.host ?? baseHost
      const port = draft?.port ?? basePort
      const scheme = draft?.scheme ?? baseScheme
      const allowlist = draft?.allowlist ?? baseAllowlist
      const agents = draft?.agents ?? baseAgents
      const token = draft?.token ?? ''
      const forbid = value.forbidDelete === true

      const guideStored = typeof value.guideLevel === 'string' ? value.guideLevel : 'brief'
      const guideLevel = guideStored === 'off' ? 'brief' : guideStored
      const guideEnabled = value.guideEnabled !== false && guideStored !== 'off'

      const configWritable = snapshot.writable === true
      const configDisabled = busy !== '' || !configWritable
      const tokenDisabled = busy !== '' || !tokenWritable || tokenLoading

      const edit = (field, next) => {
        setDraft((current) => ({
          host, port, scheme, allowlist, agents, token: '',
          ...(current ?? {}),
          [field]: next,
        }))
        setFeedback(null)
      }

      const toggle = async (next) => {
        setBusy('switch')
        setFeedback(null)
        try {
          const ok = await form.set('forbidDelete', next)
          if (!ok) setFeedback({ error: true, text: text.refused })
        } catch (error) {
          setFeedback({ error: true, text: errorText(error) })
        } finally {
          setBusy('')
        }
      }

      const setGuide = async (next) => {
        setBusy('guide')
        setFeedback(null)
        try {
          const ok = await form.set('guideLevel', next)
          if (!ok) setFeedback({ error: true, text: text.refused })
        } catch (error) {
          setFeedback({ error: true, text: errorText(error) })
        } finally {
          setBusy('')
        }
      }

      const toggleGuide = async (next) => {
        setBusy('guide')
        setFeedback(null)
        try {
          let ok = await form.set('guideEnabled', next)
          // A legacy 'off' level would keep the guide silent; turn it into the
          // default level when the switch is switched back on.
          if (ok && next && guideStored === 'off') ok = await form.set('guideLevel', 'brief')
          if (!ok) setFeedback({ error: true, text: text.refused })
        } catch (error) {
          setFeedback({ error: true, text: errorText(error) })
        } finally {
          setBusy('')
        }
      }

      const buildSettings = () => {
        const portNumber = Number(port)
        if (port.trim() === '' || !Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
          setFeedback({ error: true, text: text.badPort })
          return undefined
        }
        return { scheme, host: host.trim(), port: portNumber, httpAllowlist: allowlist }
      }

      const save = async () => {
        const settings = buildSettings()
        if (settings === undefined) return
        const dirtyConfig = host !== baseHost || port !== basePort || scheme !== baseScheme
          || allowlist !== baseAllowlist || agents !== baseAgents
        const tokenDraft = token.trim()
        setBusy('save')
        setFeedback(null)
        const controller = new AbortController()
        try {
          if (dirtyConfig) {
            if (!configWritable) throw new Error(text.unavailable)
            await call('validate', { settings }, controller.signal)
            let ok = true
            if (host.trim() !== baseHost) ok = await form.set('host', host.trim())
            if (ok && scheme !== baseScheme) ok = await form.set('scheme', scheme)
            if (ok && port !== basePort) ok = await form.set('port', settings.port)
            if (ok && allowlist !== baseAllowlist) ok = await form.set('httpAllowlist', allowlist)
            if (ok && agents !== baseAgents) ok = await form.set('agentsMd', agents)
            if (!ok) throw new Error(text.refused)
          }
          if (tokenDraft.length > 0) {
            await call('saveToken', { token: tokenDraft }, controller.signal)
            setTokenConfigured(true)
          }
          setDraft((current) => (current === null ? null : { ...current, token: '' }))
          setFeedback({ text: text.saved })
        } catch (error) {
          setFeedback({ error: true, text: errorText(error) })
        } finally {
          setBusy('')
        }
      }

      const testConnection = async () => {
        const settings = buildSettings()
        if (settings === undefined) return
        setBusy('test')
        setFeedback(null)
        const controller = new AbortController()
        try {
          const result = await call('test', {
            settings,
            token: token.trim().length > 0 ? token.trim() : undefined,
          }, controller.signal)
          const version = result?.version ? `思源 ${result.version}` : '思源'
          const notebooks = typeof result?.notebooks === 'number' ? `，${result.notebooks} 个笔记本` : ''
          setFeedback({ text: `${text.tested}：${version}${notebooks}。保存后 MCP 使用该连接。` })
        } catch (error) {
          setFeedback({ error: true, text: errorText(error) })
        } finally {
          setBusy('')
        }
      }

      const dirtyConfig = host !== baseHost || port !== basePort || scheme !== baseScheme
        || allowlist !== baseAllowlist || agents !== baseAgents
      const dirtyToken = token.trim().length > 0
      const dirty = dirtyConfig || dirtyToken
      const saveDisabled = busy !== '' || !dirty || (dirtyConfig && !configWritable)
        || (!configWritable && !dirtyToken)

      return h('div', { style: styles.page },
        h('div', { style: styles.block },
          h('p', { style: styles.title }, text.serverTitle),
          h('div', { style: styles.fieldRow },
            h('div', { style: { ...styles.field, width: '110px' } },
              h('label', { style: styles.label, htmlFor: 'sy-scheme' }, text.schemeLabel),
              h('select', {
                id: 'sy-scheme', style: styles.input, value: scheme, disabled: configDisabled,
                onChange: (event) => edit('scheme', event.target.value),
              }, h('option', { value: 'http' }, 'HTTP'), h('option', { value: 'https' }, 'HTTPS')),
            ),
            h('div', { style: { ...styles.field, flex: '1 1 auto' } },
              h('label', { style: styles.label, htmlFor: 'sy-host' }, text.hostLabel),
              h('input', {
                id: 'sy-host', style: styles.input, value: host, disabled: configDisabled,
                placeholder: text.hostPlaceholder, spellCheck: false,
                onChange: (event) => edit('host', event.target.value),
              }),
            ),
            h('div', { style: { ...styles.field, width: '110px' } },
              h('label', { style: styles.label, htmlFor: 'sy-port' }, text.portLabel),
              h('input', {
                id: 'sy-port', style: styles.input, value: port, disabled: configDisabled, inputMode: 'numeric',
                placeholder: text.portPlaceholder,
                onChange: (event) => edit('port', event.target.value.replace(/[^0-9]/g, '')),
              }),
            ),
          ),
        ),
        h('div', { style: styles.block },
          h('p', { style: styles.title }, text.allowlistTitle),
          h('p', { style: styles.hint }, text.allowlistHint),
          h('textarea', {
            style: styles.allowlist, rows: 3, value: allowlist, disabled: configDisabled,
            spellCheck: false,
            onChange: (event) => edit('allowlist', event.target.value),
          }),
        ),
        h('div', { style: styles.block },
          h('p', { style: styles.title }, text.keyTitle),
          h('p', { style: styles.hint }, text.keyHint),
          h('input', {
            style: styles.input, type: 'password', autoComplete: 'new-password', spellCheck: false,
            placeholder: tokenConfigured ? text.savedTokenPlaceholder : text.keyPlaceholder,
            value: token, disabled: tokenDisabled,
            onChange: (event) => edit('token', event.target.value),
          }),
          h('p', { style: styles.note },
            tokenLoading ? text.tokenLoading : tokenConfigured ? text.tokenSaved : text.tokenMissing),
        ),
        h('div', { style: styles.block },
          h('p', { style: styles.title }, text.agentsTitle),
          h('p', { style: styles.hint }, text.agentsHint),
          h('textarea', {
            style: styles.textarea, rows: 6, value: agents, disabled: configDisabled, spellCheck: false,
            placeholder: text.agentsPlaceholder,
            onChange: (event) => edit('agents', event.target.value),
          }),
        ),
        h('div', { style: styles.block },
          h('div', { style: { ...styles.rowInline, justifyContent: 'space-between' } },
            h('p', { style: styles.title }, text.guideTitle),
            h('button', {
              type: 'button', role: 'switch', 'aria-checked': guideEnabled, 'aria-label': text.guideTitle,
              disabled: configDisabled, style: styles.switch(guideEnabled, '#2f8f4e'),
              onClick: () => { void toggleGuide(!guideEnabled) },
            }, h('span', { style: styles.knob })),
          ),
          h('p', { style: styles.hint }, text.guideHint),
          h('div', { style: { ...styles.rowInline, opacity: guideEnabled ? 1 : 0.45 } },
            [['brief', text.guideBrief], ['full', text.guideFull]].map(([option, label]) =>
              h('button', {
                key: option, type: 'button', disabled: configDisabled || !guideEnabled,
                'aria-pressed': guideLevel === option,
                style: styles.pill(guideEnabled && guideLevel === option),
                onClick: () => { void setGuide(option) },
              }, label)),
          ),
        ),
        h('div', { style: styles.block },
          h('p', { style: styles.title }, text.forbidTitle),
          h('div', { style: styles.rowInline },
            h('button', {
              type: 'button', role: 'switch', 'aria-checked': forbid, 'aria-label': text.forbidTitle,
              disabled: configDisabled, style: styles.switch(forbid), onClick: () => { void toggle(!forbid) },
            }, h('span', { style: styles.knob })),
            h('p', { style: { ...styles.hint, margin: 0 } }, forbid ? text.forbidOn : text.forbidOff),
          ),
        ),
        h('div', { style: styles.rowInline },
          h('button', {
            type: 'button', style: styles.primaryButton, disabled: saveDisabled,
            onClick: () => { void save() },
          }, busy === 'save' ? text.saving : text.save),
          h('button', {
            type: 'button', style: styles.button, disabled: busy !== '' || tokenLoading,
            onClick: () => { void testConnection() },
          }, busy === 'test' ? text.testing : text.test),
          h('p', { style: styles.note },
            !configWritable ? text.unavailable : !tokenWritable ? text.tokenUnavailable : ''),
        ),
        feedback && h('p', {
          role: feedback.error ? 'alert' : 'status',
          style: feedback.error ? styles.alert : styles.success,
        }, feedback.text),
      )
    }

    function RowSettings(props) {
      if (props.view === 'summary') {
        return props.configForm === undefined ? null : h(Summary, { form: props.configForm })
      }
      if (props.configForm === undefined) {
        return h('p', { style: styles.hint }, '配置暂不可用：设置命名空间未暴露')
      }
      return h(Settings, { form: props.configForm, call: props.call })
    }

    const inject = ['slots', 'configForms', 'connection']

    return {
      inject,
      apply(ctx) {
        const call = async (action, payload, signal) => {
          const reply = await ctx.connection.rpc.call('/api', METHOD, { action, ...payload }, signal)
          if (!reply?.ok) {
            const error = new Error(reply?.error?.message ?? '无法读取思源连接设置')
            error.code = reply?.error?.code
            throw error
          }
          return reply.value
        }
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: BUNDLE_KEY,
          inject: () => ({ configForm: ctx.configForms.get(NAMESPACE), call }),
        }, RowSettings))
      },
    }
  },
})
