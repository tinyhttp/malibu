import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Request, Response } from '@tinyhttp/app'
import { App } from '@tinyhttp/app'
import { cookieParser } from '@tinyhttp/cookie-parser'
import session from 'express-session'
import { json, urlencoded } from 'milliparsec'
import type { CSRFOptions, CSRFRequest } from '../src/index.ts'
import { csrf } from '../src/index.ts'

type ParserOptions = 'urlencoded' | 'json' | ''
type MiddlewareOptions = 'cookie' | 'signedCookie' | 'session'

interface initAppOptions {
  middleware?: MiddlewareOptions
  parser?: ParserOptions
  options?: CSRFOptions
}

const secret = randomBytes(32).toString('base64')

export function initApp({ parser, options = {}, middleware = 'cookie' }: initAppOptions) {
  const app = new App<Request & CSRFRequest, Response>()
  const csrfProtection = csrf(parseOptions(options, middleware))

  if (parser === 'urlencoded') {
    app.use(urlencoded())
  } else if (parser === 'json') {
    app.use(json())
  }

  if (middleware === 'cookie') {
    app.use(cookieParser())
  } else if (middleware === 'signedCookie') {
    app.use(cookieParser(secret))
  } else if (middleware === 'session') {
    // @ts-expect-error testing purposes
    app.use(session({ secret, resave: false, saveUninitialized: false, name: 'session' }))
  }

  app.get('/', csrfProtection, (req, res) => {
    res.status(200).json({ token: req.csrfToken() })
  })

  app.post('/', csrfProtection, (_, res) => {
    res.status(200).json({ message: 'hello' })
  })

  const server = app.listen()
  const fetch = makeFetch(server)

  return { fetch, app, server }
}

function parseOptions(options: CSRFOptions, middleware: MiddlewareOptions) {
  if (Object.keys(options).length === 0 && middleware === 'signedCookie') {
    return { cookie: { signed: true } }
  }
  return options
}

export function makeFetch(server: Server) {
  const listening = server.listening ? Promise.resolve() : once(server, 'listening')
  return async (path: string, init?: RequestInit) => {
    await listening
    const { port } = server.address() as AddressInfo
    return fetch(`http://127.0.0.1:${port}${path}`, init)
  }
}
