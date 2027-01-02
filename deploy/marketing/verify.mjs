// Offline contract checks only. No HTTP client or live account credentials.
import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { signed } from '../../src/marketing/worker.js'

const source = readFileSync(new URL('./workflows.json', import.meta.url), 'utf8')
const workflows = JSON.parse(source)
const actions = ['facebook', 'instagram', 'monitor', 'analytics']
const secret = randomBytes(32).toString('hex')
const now = Date.now()
const execution = '12345'
const post = 'a'.repeat(24)
const job = 'b'.repeat(24)
function expression(value, data) {
  assert.ok(value.startsWith('={{ ') && value.endsWith(' }}'))
  return runInNewContext(value.slice(4, -3), {
    $execution: { id: execution },
    $now: { toMillis: () => now },
    $json: data
  }, { timeout: 500, contextCodeGeneration: { strings: false, wasm: false } })
}

test('Four inactive workflows and no embedded HMAC keys, tokens or pinned data', () => {
  assert.equal(workflows.length, actions.length)
  assert.doesNotMatch(source, /hmacSecret|Bearer |access_token|N8N_ENCRYPTION_KEY|\$env/)
  for (const flow of workflows) {
    assert.equal(flow.active, false)
    assert.deepEqual(flow.pinData, {})
    assert.equal(flow.settings.saveDataErrorExecution, 'none')
    assert.equal(flow.settings.saveDataSuccessExecution, 'none')
    for (const [i, node] of flow.nodes.slice(0, -1).entries()) {
      assert.equal(flow.connections[node.name].main[0][0].node, flow.nodes[i + 1].name)
    }
  }
})
for (const [i, action] of actions.entries()) {
  test(action + ' matches the backend signing contract and executes only an authorized job', () => {
    const {nodes, connections} = workflows[i]
    const isPublisher = i < 2
    assert.equal(nodes.length, isPublisher ? 8 : 4)
    assert.equal(nodes[0].type, 'n8n-nodes-base.scheduleTrigger')
    const interval = nodes[0].parameters.rule.interval[0]
    assert.equal(interval.field, isPublisher ? 'seconds' : 'hours')
    assert.equal(interval[interval.field + 'Interval'], [15,15,6,12][i])
    const grant = { authorized: true, platform: action, revision: 2, post, job }
    const response = { success: true, data: grant }
    function checkRequest(offset, input, expected) {
      const [prepare, sign, request] = nodes.slice(offset)
      const assignment = prepare.parameters.assignments.assignments[0]
      assert.equal(assignment.name, 'message')
      const message = expression(assignment.value, input)
      assert.equal(message, expected)
      const params = sign.parameters
      assert.equal(sign.type, 'n8n-nodes-base.crypto')
      assert.equal(sign.typeVersion, 2)
      assert.equal(sign.credentials.crypto.id, 'MaboxWorkerKey01')
      assert.equal(params.action, 'hmac')
      const signature = createHmac(params.type, secret).update(expression(params.value, {message})).digest(params.encoding)
      const headers = Object.fromEntries(request.parameters.headerParameters.parameters.map(h =>
        [h.name, expression(h.value, {message, [params.dataPropertyName]: signature})]))
      assert.equal(request.parameters.url, 'https://maboxfrench.in/api/v1/marketing/worker')
      assert.equal(request.parameters.method, 'POST')
      assert.equal(request.retryOnFail, false)
      assert.equal(request.parameters.options.redirect.redirect.followRedirects, false)
      assert.ok(signed(headers['x-marketing-message'], headers['x-marketing-signature'], secret))
      assert.ok(!signed(message + '0', signature, secret))
    }
    checkRequest(1, {}, [action,now,execution].join(':'))
    if (isPublisher) {
      const gate = nodes[4]
      assert.equal(gate.type, 'n8n-nodes-base.if')
      assert.deepEqual(connections[gate.name].main[1], [])
      const predicate = gate.parameters.conditions.conditions[0].leftValue
      assert.equal(expression(predicate, response), true)
      for (const invalid of [{authorized:false}, {authorized:'true'}, {platform:actions[1-i]}, {revision:0}, {post:'fake'}, {job:'invalid'}]) {
        assert.equal(expression(predicate, {success:true,data:{...grant,...invalid}}), false)
      }
      assert.equal(expression(predicate, {...response,success:false}), false)
      checkRequest(5, response, ['execute',now,execution,post,job].join(':'))
    }
  })
}
