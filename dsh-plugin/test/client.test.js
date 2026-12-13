import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

test('one bare selection runs the native command and its input opens the chat', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  const source = await readFile(new URL(`../${manifest.exports['./client']}`, import.meta.url), 'utf8')
  let plugin
  runInNewContext(source, {
    window: {
      __ModuleLoader__: {
        load({ id, factory }) {
          assert.equal(id, manifest.name)
          plugin = factory(name => {
            assert.equal(name, 'react')
            return { createElement: (tag, props, child) => ({ tag, props, child }) }
          })
        },
      },
    },
  })

  let projection
  let decoration
  let render
  const calls = []
  plugin.apply({
    uiConversation: { events: { register(definition) { projection = definition } } },
    slots: {
      inject(slot, register) {
        assert.equal(slot, 'conversation.chat.node')
        register()
      },
      register(options, renderer) {
        assert.equal(options.key, 'project-check-input')
        render = renderer
      },
    },
    commandUi: { decorate(command) { decoration = command } },
    remote: { commands: { execute(...args) { calls.push(args); return { ok: true, value: {} } } } },
  })

  assert.equal(decoration.name, 'project-check')
  assert.equal(decoration.ui.kind, 'action')
  await decoration.ui.run({ sessionId: 'new-session' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], 'new-session')
  assert.equal(calls[0][1], '/project-check')
  assert.equal(calls[0][2].length, 0)

  const event = { type: 'command/run', seq: 4, data: { name: 'project-check', commandId: 'command-1', args: ' --json ' } }
  assert.equal(projection.match({ ...event, data: { ...event.data, name: 'goal' } }), null)
  assert.equal(projection.match(event).id, 'command-1')
  const start = { event, location: { kind: 'session' } }
  const node = projection.buildViewNode({
    key: 'project-check-input:command-1', id: 'command-1', start, state: projection.start(undefined, start),
  })
  assert.equal(node.kind, 'project-check-input')
  assert.equal(node.visibility, 'visible')
  assert.ok(node.anchorSeq < event.seq)
  assert.equal(render({ node }).child.child, '/project-check --json')
})
