/**
 * Where the connection page may send its result.
 *
 * Agility opens the connection page in a popup with
 * `?redirect_uri=<Content Manager>/oauth-return/<id>`, and the page finishes by
 * navigating there with the token in the URL fragment. The token is the
 * user's access, so the target must be that Content Manager page and nothing
 * else: an exact origin from the list below, and that path.
 *
 * Checked before the flow starts and again when it returns.
 */

/** The origins the Agility Content Manager is served from. */
const CONTENT_MANAGER_ORIGINS = [
	"https://app.agilitycms.com",
	"https://app-uat.agilitycms.com",
	"https://app-qa.publishwithagility.com"
]

/** A Content Manager running on the developer's own machine. Never allowed in a production build. */
const LOCAL_ORIGIN = /^(http:\/\/localhost(:\d+)?|https:\/\/app-local\.publishwithagility\.com)$/

const RETURN_PATH = /^\/oauth-return\/[A-Za-z0-9_-]{1,64}$/

/** Extra exact origins, comma separated, for a deployment that needs them. */
const extraOrigins = (): string[] =>
	(process.env.NEXT_PUBLIC_OAUTH_REDIRECT_ORIGINS ?? "")
		.split(",")
		.map((origin) => origin.trim())
		.filter(Boolean)

/**
 * The redirect URI if the connection page may return to it, otherwise null.
 * Query string and fragment are dropped: the caller adds its own fragment.
 */
export function allowedRedirectUri(value: unknown): string | null {
	if (typeof value !== "string" || !value) return null

	let url: URL
	try {
		url = new URL(value)
	} catch {
		return null
	}

	if (url.username || url.password) return null
	if (!RETURN_PATH.test(url.pathname)) return null

	const allowed =
		CONTENT_MANAGER_ORIGINS.includes(url.origin) ||
		extraOrigins().includes(url.origin) ||
		(process.env.NODE_ENV !== "production" && LOCAL_ORIGIN.test(url.origin))

	return allowed ? `${url.origin}${url.pathname}` : null
}

/** What an OAuth `state` made by newState() looks like. */
export const STATE_PATTERN = /^[A-Za-z0-9_-]{32,64}$/

/** A random, single-use `state`. Browser only. */
export function newState(): string {
	const bytes = new Uint8Array(24)
	window.crypto.getRandomValues(bytes)
	let binary = ""
	bytes.forEach((byte) => (binary += String.fromCharCode(byte)))
	return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

const storageKey = (state: string) => `agility-oauth:${state}`

/** Remember, in this browser tab only, where the flow that owns `state` returns to. */
export function rememberRedirect(state: string, redirectUri: string): void {
	window.sessionStorage.setItem(storageKey(state), redirectUri)
}

/**
 * The redirect URI the flow that owns `state` was started with, checked again.
 * Null when this browser tab did not start that flow. Each state works once.
 */
export function takeRedirect(state: string | null): string | null {
	if (!state || !STATE_PATTERN.test(state)) return null
	const key = storageKey(state)
	const stored = window.sessionStorage.getItem(key)
	window.sessionStorage.removeItem(key)
	return allowedRedirectUri(stored)
}
