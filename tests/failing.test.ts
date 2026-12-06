import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App, type Request } from '@tinyhttp/app'
import { cookieParser } from '@tinyhttp/cookie-parser'
import { urlencoded } from 'milliparsec'
import type { CSRFRequest } from '../src/index.ts'
import { csrf } from '../src/index.ts'
import { makeFetch } from './helper.ts'

describe('failing - these should return error', () => {
  it('without a cookie parser', async (t) => {
    const app = new App<Request & CSRFRequest, never>()
    const csrfProtection = csrf({ cookie: { signed: false } })
    app.use('/', urlencoded(), csrfProtection, (req, res) => {
      res.status(200).json({ token: req.csrfToken() })
    })
    const server = app.listen()
    t.after(() => {
      server.close()
    })

    const fetch = makeFetch(server)

    const response = await fetch('/')
    const body = await response.text()

    assert.equal(response.status, 500)
    assert.equal(body, 'misconfigured csrf')
  })

  it('signed but without a secret', async (t) => {
    const app = new App<Request & CSRFRequest, never>()
    app.use(cookieParser())
    const csrfProtection = csrf({ cookie: { signed: true } })
    app.use('/', urlencoded(), csrfProtection, (req, res) => {
      res.status(200).json({ token: req.csrfToken() })
    })
    const server = app.listen()
    t.after(() => {
      server.close()
    })

    const fetch = makeFetch(server)

    const response = await fetch('/')
    const body = await response.text()

    assert.equal(response.status, 500)
    assert.equal(body, 'misconfigured csrf')
  })

  it('signed cookie without cookie parser', async (t) => {
    const app = new App<Request & CSRFRequest, never>()
    const csrfProtection = csrf({ cookie: { signed: true } })
    app.use('/', urlencoded(), csrfProtection, (req, res) => {
      res.status(200).json({ token: req.csrfToken() })
    })
    const server = app.listen()
    t.after(() => {
      server.close()
    })

    const fetch = makeFetch(server)

    const response = await fetch('/')
    const body = await response.text()

    assert.equal(response.status, 500)
    assert.equal(body, 'misconfigured csrf')
  })

  it('session without the session middleware', async (t) => {
    const app = new App<Request & CSRFRequest, never>()
    const csrfProtection = csrf({ middleware: 'session' })
    app.use('/', urlencoded(), csrfProtection, (req, res) => {
      res.status(200).json({ token: req.csrfToken() })
    })
    const server = app.listen()
    t.after(() => {
      server.close()
    })

    const fetch = makeFetch(server)

    const response = await fetch('/')
    const body = await response.text()

    assert.equal(response.status, 500)
    assert.equal(body, 'misconfigured csrf')
  })
})
