window.__ModuleLoader__.load({
  id: 'dsh-project-check',
  factory(require) {
    const { createElement } = require('react')
    const commandName = 'project-check'
    const inputKind = 'project-check-input'

    const definition = {
      kind: inputKind,
      target: 'chat',
      match(event) {
        if (event.type !== 'command/run' || event.data.name !== commandName) return null
        return { id: String(event.data.commandId), role: 'start' }
      },
      start(_context, { event }) {
        const args = (event.data.args ?? '').trim()
        return { seq: event.seq, text: args ? `/project-check ${args}` : '/project-check' }
      },
      update: context => context.state,
      buildViewNode({ key, id, start, state }) {
        if (state === undefined) return null
        // A visible input row opens the chat in a fresh session. DSH still renders the native result.
        return {
          key,
          id,
          kind: inputKind,
          target: 'chat',
          anchorSeq: state.seq - 0.1,
          location: start?.location ?? { kind: 'unresolved' },
          visibility: 'visible',
          data: { text: state.text },
        }
      },
    }

    function ProjectCheckInput({ node }) {
      return createElement('div', {
        role: 'group',
        'aria-label': '项目体检指令',
        style: { textAlign: 'right', paddingBlock: '0.5rem' },
      }, createElement('code', { style: { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } }, node.data.text))
    }

    return {
      inject: ['uiConversation', 'slots', 'commandUi', 'remote', 'remote.commands', 'sessions'],
      apply(ctx) {
        ctx.uiConversation.events.register(definition)
        ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
          name: 'conversation.chat.node',
          key: inputKind,
        }, ProjectCheckInput))
        // Selecting the bare command submits it. Arguments still use DSH's native command input.
        ctx.commandUi.decorate({
          name: commandName,
          available: () => true,
          ui: {
            kind: 'action',
            async run({ sessionId }) {
              try {
                const result = await ctx.remote.commands.execute(sessionId, `/${commandName}`, [])
                if (!result.ok) throw new Error(result.error.message)
                if (result.value === undefined) throw new Error('当前会话找不到项目体检指令。')
              } catch (error) {
                ctx.logger.warn('项目体检指令未能提交', error)
                const scope = ctx.sessions.scope(sessionId)
                scope?.get('conversation')?.input.for(scope).notify('error', String(error))
              }
            },
          },
        })
      },
    }
  },
})
