// Answers for every service the app calls: the API, Cognito, Statsig and Creem.
// It remembers enrolling, saved courses, finished lessons, feedback and billing
// within one open() call. Anything it has no answer for is reported as a problem.
import { COURSES, DOMAINS } from '../../../../app/src/data/catalog.ts'

export const HOSTS = { api: 'http://api.test', auth: 'auth.test', pay: 'https://pay.test' }
export const CLIENT = 'verify-client'
export const MEMBER = { id: '11111111-1111-4111-8111-111111111111', name: 'Ada Example', email: 'ada@example.com' }

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (claims) => {
  const now = Math.floor(Date.now() / 1000)
  return `${b64({ alg: 'RS256' })}.${b64({ sub: MEMBER.id, iat: now, auth_time: now, exp: now + 86400, ...claims })}.c2ln`
}
const access = jwt({ token_use: 'access', client_id: CLIENT, username: MEMBER.id })
const id = jwt({ token_use: 'id', aud: CLIENT, 'cognito:username': MEMBER.id, email: MEMBER.email, email_verified: true, name: MEMBER.name })

/** The cookies Amplify keeps a session in. */
export const sessionCookies = (url) => {
  const user = `CognitoIdentityServiceProvider.${CLIENT}.${MEMBER.id}`
  const values = { [`${user}.idToken`]: id, [`${user}.accessToken`]: access, [`${user}.refreshToken`]: 'r', [`${user}.clockDrift`]: '0' }
  values[`CognitoIdentityServiceProvider.${CLIENT}.LastAuthUser`] = MEMBER.id
  return Object.entries(values).map(([name, value]) => ({ name, value, url }))
}

const trailer = { url: 'https://media.test/trailer.mp4', seconds: 95, posterUrl: null }
const courses = COURSES.map((c) => ({ ...c, trailer: c.domain === 'dist' ? trailer : null }))
const lessonsOf = (c) => Array.from({ length: c.lessonCount }, (_, i) => ({ code: `l${i + 1}`, title: `Lesson ${i + 1} of this course`, steps: ['watch', 'read'], minutes: 10 + i }))
const STAGES = [
  { kind: 'learn', steps: ['watch', 'read'], content: { watch: { minutes: 6 }, read: { minutes: 8 } } },
  { kind: 'interactive', steps: ['build'], content: { title: 'Lose a write', component: 'placeholder' } },
  { kind: 'questions', steps: ['bet'], content: { questions: [] } },
  { kind: 'review', steps: [], content: { takeaways: ['A quorum needs an overlap'] } },
]
const active = { status: 'active', entitled: true, cancelAtPeriodEnd: false, currentPeriodStart: '2026-12-10T00:00:00Z', currentPeriodEnd: '2027-01-10T00:00:00Z', nextChargeAt: '2027-01-10T00:00:00Z', canceledAt: null, memberSince: '2026-11-10T00:00:00Z' }

function detail(c, enrollment) {
  const lessons = lessonsOf(c)
  return {
    ...c, overview: '', assumes: '', enrollment,
    modules: [['The problem', lessons.slice(0, 3)], ['In production', lessons.slice(3)]].map(([title, l]) => ({ title, lessonCount: l.length, lessons: l })),
    outcomes: [{ statement: 'Pick a quorum size for a given load', lesson: 'l1' }, { statement: 'Spot a split brain from the logs', lesson: 'l2' }],
    requirements: [{ title: 'You have run a service with a database', detail: 'Any language, any database.' }],
    breakItDetails: c.breakIts.map((name) => ({ name, description: 'The write was acknowledged, then it was gone.', par: null })),
    prerequisites: c.id === 'replication-consensus' ? [{ id: 'estimation', optional: false }] : [],
    followUps: c.id === 'replication-consensus' ? ['distributed-transactions'] : [],
  }
}

/** What the services know, from open()'s options. `enrolled` is { courseId: lessons done }, `saved` null for an API without saving. */
export function createState({ enrolled = {}, saved = [], subscribed = false, gates = {}, fail = [] }) {
  const done = new Map(Object.entries(enrolled).map(([course, n]) => [course, new Set(Array.from({ length: n }, (_, i) => `l${i + 1}`))]))
  return { done, saved, feedback: {}, subscription: subscribed ? { ...active } : null, gates, fail, calls: [], problems: [] }
}

/** The API's [status, body] for a call, or undefined when it has no such endpoint here. */
function api(state, method, path, body, member) {
  const enrollment = (course) => {
    const codes = member && state.done.get(course)
    if (!codes) return undefined
    const progress = Math.floor((codes.size * 100) / courses.find((c) => c.id === course).lessonCount)
    return { courseId: course, enrolledAt: '2026-12-20T00:00:00Z', lessonsDone: codes.size, progress, completedLessons: [...codes], feedback: state.feedback[course] }
  }
  const call = `${method} ${path}`
  if (call === 'GET /v1/catalog') return [200, { domains: DOMAINS, courses, ...(member && state.done.size && { enrollments: [...state.done.keys()].map(enrollment) }), ...(member && state.saved && { saved: state.saved }) }]

  const [, course, rest] = path.match(/^\/v1\/courses\/([^/]+)(.*)$/) ?? []
  const c = courses.find((c) => c.id === course)
  if (course && !c) return [404, { error: 'course not found' }]
  if (c && method === 'GET' && !rest) return [200, detail(c, enrollment(course))]
  if (!member) return [401, { error: 'unauthorized' }]
  if (c && state.saved && rest === '/saved') {
    if (method === 'PUT' && state.done.has(course)) return [409, { error: 'course already started' }]
    if (method === 'DELETE') state.saved = state.saved.filter((s) => s !== course)
    else if (!state.saved.includes(course)) state.saved = [course, ...state.saved]
    return [204]
  }
  const paid = c?.isFree || state.subscription?.entitled
  if (c && !paid) return [402, { error: 'subscription required' }]
  if (c && method === 'PUT' && rest === '/enrollment') {
    if (!state.done.has(course)) state.done.set(course, new Set())
    state.saved &&= state.saved.filter((s) => s !== course)
    return [200, enrollment(course)]
  }
  if (c && method === 'PUT' && rest === '/feedback') return (state.feedback[course] = body), [200, enrollment(course)]
  const [, code, completion] = rest?.match(/^\/lessons\/([^/]+)(\/completion)?$/) ?? []
  if (code) {
    const all = lessonsOf(c), i = all.findIndex((l) => l.code === code), link = (l) => (l ? { code: l.code, title: l.title } : null)
    if (i < 0 || !state.done.has(course)) return [404, { error: 'lesson not found' }]
    if (completion) return state.done.get(course)[method === 'PUT' ? 'add' : 'delete'](code), [200, enrollment(course)]
    return [200, { course: { id: course, title: c.title }, code, title: all[i].title, minutes: all[i].minutes, stages: STAGES, prev: link(all[i - 1]), next: link(all[i + 1]), done: state.done.get(course).has(code) }]
  }

  const billing = () => [200, { subscription: state.subscription }]
  switch (call) {
    case 'GET /v1/billing/subscription': return billing()
    case 'GET /v1/billing/payments': return [200, { payments: state.subscription ? [{ id: 'p1', date: active.currentPeriodStart, amount: 2400, currency: 'USD', status: 'paid', periodStart: active.currentPeriodStart, periodEnd: active.currentPeriodEnd }] : [] }]
    case 'POST /v1/billing/checkout': return [200, { checkoutUrl: `${HOSTS.pay}/checkout` }]
    case 'POST /v1/billing/portal': return [200, { url: `${HOSTS.pay}/portal` }]
    case 'POST /v1/billing/sync': return (state.subscription = { ...active }), billing()
    case 'POST /v1/billing/cancel': return Object.assign(state.subscription, { status: 'scheduled_cancel', cancelAtPeriodEnd: true, nextChargeAt: null }), billing()
    case 'POST /v1/billing/resume': return (state.subscription = { ...active }), billing()
  }
}

const tokens = { AccessToken: access, IdToken: id, RefreshToken: 'r', ExpiresIn: 86400, TokenType: 'Bearer' }
const COGNITO = {
  InitiateAuth: { ChallengeName: 'PASSWORD_VERIFIER', Session: 's', ChallengeParameters: { SRP_B: 'ab'.repeat(384), SALT: 'cd'.repeat(16), SECRET_BLOCK: 'c2VjcmV0', USER_ID_FOR_SRP: MEMBER.id, USERNAME: MEMBER.id } },
  RespondToAuthChallenge: { AuthenticationResult: tokens, ChallengeParameters: {} },
  SignUp: { UserConfirmed: false, UserSub: MEMBER.id, CodeDeliveryDetails: { DeliveryMedium: 'EMAIL', Destination: 'a***', AttributeName: 'email' } },
  ConfirmSignUp: {}, ResendConfirmationCode: {}, ForgotPassword: {}, ConfirmForgotPassword: {}, GlobalSignOut: {}, RevokeToken: {}, UpdateUserAttributes: {}, ChangePassword: {},
}

/** Answers one request the app sent to another origin. Nothing but the web font leaves the machine. */
export async function answer(state, route) {
  const request = route.request(), url = new URL(request.url()), method = request.method(), headers = request.headers()
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*', 'access-control-allow-headers': 'authorization, content-type, accept, cache-control, x-amz-target, x-amz-user-agent, x-statsig-stable-id, statsig-api-key, statsig-client-time, statsig-sdk-type, statsig-sdk-version' }
  const json = (status, body) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) })
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.host)) return route.continue()
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })

  if (url.origin === HOSTS.api) {
    const call = `${method} ${url.pathname}`
    state.calls.push(call)
    if (state.fail.some((f) => call.startsWith(f))) return json(500, { error: 'made to fail' })
    const reply = api(state, method, url.pathname, request.postDataJSON(), !!headers.authorization)
    if (reply) return json(...reply)
  }
  if (url.host.startsWith('cognito-idp.')) {
    const reply = COGNITO[headers['x-amz-target']?.split('.')[1]]
    if (reply) return json(200, reply)
  }
  if (url.host === HOSTS.auth) {
    if (url.pathname === '/oauth2/token') return json(200, { access_token: access, id_token: id, refresh_token: 'r', token_type: 'Bearer', expires_in: 86400 })
    const to = new URL(url.searchParams.get('redirect_uri') ?? url.searchParams.get('logout_uri'))
    if (url.pathname !== '/logout') to.search = new URLSearchParams({ code: 'c', state: url.searchParams.get('state') ?? '' })
    return route.fulfill({ status: 302, headers: { location: to.href } })
  }
  if (url.origin === HOSTS.pay) return route.fulfill({ contentType: 'text/html', body: '<h1>Creem stand-in</h1>' })
  if (url.host === 'media.test') return route.fulfill({ status: 404 })
  if (headers['statsig-api-key'] || url.searchParams.has('k')) {
    if (!url.pathname.endsWith('/initialize')) return json(202, { success: true })
    const gate = (name, value) => [name, { name, value, rule_id: 'verify', id_type: 'userID', secondary_exposures: [] }]
    return json(200, { feature_gates: Object.fromEntries(Object.entries(state.gates).map((g) => gate(...g))), dynamic_configs: {}, layer_configs: {}, has_updates: true, time: Date.now(), hash_used: 'none' })
  }
  state.problems.push(`no answer for ${method} ${url.origin}${url.pathname}`)
  return route.abort()
}
