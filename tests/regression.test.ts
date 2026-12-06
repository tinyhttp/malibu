import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App, type Request } from '@tinyhttp/app'
import { cookieParser } from '@tinyhttp/cookie-parser'
import type { CSRFRequest } from '../src/index.ts'
import { csrf } from '../src/index.ts'
import { initApp, makeFetch } from './helper.ts'

describe('options', () => {
  it('tolerates explicitly undefined options', async (t) => {
    const { fetch, server } = initApp({
      middleware: 'cookie',
      options: { cookie: undefined, ignoreMethod: undefined, saltLength: undefined, value: undefined }
    })
    t.after(() => server.close())

    const response = await fetch('/')
    const body = await response.json()

    assert.equal(response.status, 200)
    assert.equal(body.token.split('-')[0].length, 8)
  })

  it('does not mutate the cookie options passed in', () => {
    const cookie = { signed: false }
    csrf({ cookie })
    assert.deepEqual(cookie, { signed: false })
  })
})

describe('signed cookie with multiple secrets', () => {
  it('signs with the first secret', async (t) => {
    const app = new App<Request & CSRFRequest, never>()
    app.use(cookieParser(['first', 'second']))
    const csrfProtection = csrf({ cookie: { signed: true } })
    app.get('/', csrfProtection, (req, res) => void res.json({ token: req.csrfToken() }))
    app.post('/', csrfProtection, (_, res) => void res.json({ message: 'hello' }))
    const server = app.listen()
    t.after(() => server.close())
    const fetch = makeFetch(server)

    const request = await fetch('/')
    assert.equal(request.status, 200)
    const { token } = await request.json()

    const response = await fetch('/', {
      method: 'post',
      headers: { cookie: request.headers.get('set-cookie') ?? '', 'x-csrf-token': token }
    })
    assert.equal(response.status, 200)
  })
})
