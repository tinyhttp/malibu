import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { describe, it } from 'node:test'
import { App, type Request } from '@tinyhttp/app'
import { cookieParser } from '@tinyhttp/cookie-parser'
import type { CSRFRequest } from '../src/index.ts'
import { csrf } from '../src/index.ts'
import { Tokens } from '../src/token.ts'
import { initApp, makeFetch } from './helper.ts'

describe('Tokens.verify() with malformed input', () => {
  const tokens = new Tokens({ saltLength: 8, secretLength: 18 })
  const secret = tokens.secret()

  for (const token of [undefined, null, 1, true, {}, { indexOf: 1 }, [1, 2], ['a', {}], 'nodash']) {
    it(`rejects ${JSON.stringify(token)}`, () => {
      assert.equal(tokens.verify(secret, token), false)
    })
  }

  it('accepts a valid token', () => {
    assert.equal(tokens.verify(secret, tokens.create(secret)), true)
  })
})

describe('non-string tokens in the request', () => {
  for (const _csrf of [1, {}, [{}], true]) {
    it(`responds 403 to a json body with _csrf=${JSON.stringify(_csrf)}`, async (t) => {
      const { fetch, server } = initApp({ middleware: 'cookie', parser: 'json' })
      t.after(() => server.close())

      const request = await fetch('/')
      const response = await fetch('/', {
        method: 'post',
        body: JSON.stringify({ _csrf }),
        headers: { cookie: request.headers.get('set-cookie') ?? '', 'content-type': 'application/json' }
      })

      assert.equal(response.status, 403)
      assert.equal(await response.text(), 'invalid csrf token')
    })
  }

  it('does not throw out of a bare node:http handler', async (t) => {
    const csrfProtection = csrf()
    const server = createServer((req, res) => {
      const r = req as CSRFRequest
      r.cookies = {}
      r.body = { _csrf: 1 as never }
      csrfProtection(r, res, () => res.end('ok'))
    }).listen()
    t.after(() => server.close())

    const response = await makeFetch(server)('/', { method: 'post' })
    assert.equal(response.status, 403)
  })
})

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
