import {
  confirmUserAttribute,
  sendUserAttributeVerificationCode,
  updatePassword,
  updateUserAttributes,
} from 'aws-amplify/auth'
import { authMessage, errorName, renewUser } from './auth'

// What a member with a password can change about themselves in Cognito. Someone
// who signs in with Google can't: they have no password here, and their name
// and email are written over from Google each time they sign in.

export async function changeName(name: string) {
  await updateUserAttributes({ userAttributes: { name } })
  await renewUser({ name })
}

/**
 * Asks for a new email address. Cognito emails it a code and answers 'code';
 * 'done' means the pool took the address without one. Asking again sends a new
 * code. Until it is confirmed, whether the old address stays is the pool's
 * setting, so the member is read again either way.
 */
export async function changeEmail(email: string): Promise<'code' | 'done'> {
  const { email: result } = await updateUserAttributes({ userAttributes: { email } })
  const done = result?.nextStep.updateAttributeStep === 'DONE'
  await renewUser(done ? { email } : {})
  return done ? 'done' : 'code'
}

/** Sends a code to the address already on the account, left unconfirmed by an earlier change. */
export const sendEmailCode = async () => {
  await sendUserAttributeVerificationCode({ userAttributeKey: 'email' })
}

export async function confirmEmail(email: string, code: string) {
  await confirmUserAttribute({ userAttributeKey: 'email', confirmationCode: code })
  await renewUser({ email, emailUnconfirmed: false })
}

export const changePassword = (oldPassword: string, newPassword: string) => updatePassword({ oldPassword, newPassword })

// Errors that mean something else here than on the log in page.
const MESSAGES: Record<string, string> = {
  AliasExistsException: 'There’s already an account for that email.',
  PasswordHistoryPolicyViolationException: 'You’ve used that password before. Choose another.',
  UserUnAuthenticatedException: 'Your session has ended. Log in again to change this.',
  NotAuthorizedException: 'Your session has ended. Log in again to change this.',
}

/** Cognito answers a wrong current password and a revoked session with the same error; only its message tells them apart. */
export const isWrongPassword = (error: unknown) =>
  errorName(error) === 'NotAuthorizedException' && error instanceof Error && /incorrect/i.test(error.message)

export const profileMessage = (error: unknown) => MESSAGES[errorName(error)] ?? authMessage(error)
